import { useEffect, useMemo, useRef, useState } from "react";
import { useBlocker } from "react-router";
import type { Sequence } from "~/types/sequence";
import { flightDay, loadAnnotators } from "~/services/annotations";
import { draftSequenceIds } from "~/services/draft";
import { openSequence, type OpenInfo } from "~/services/openSequence";

import { API_URL } from "~/config/api";
import { useDropboxStatus } from "~/hooks/useDropboxStatus";
import { usePlaceInUrl } from "~/hooks/usePlaceInUrl";
import { DropboxConnect } from "./dropbox-connect";
import { AnnotatorName } from "./annotator-name";
import { useSequence, type OpenStatus } from "./contexts/useSequence";
import { useAnnotations } from "./contexts/useAnnotations";


// Asked before moving to another sequence, only when moving really loses work.
const NOT_KEPT_QUESTION = "This browser couldn't keep your unsaved changes. Leave this sequence anyway?";


// Puts a sequence on screen, or clears the screen with null. The sequence and
// what we know about it (info) are set in the same update, so the unsaved
// check never compares one spot's boxes with another spot's save.
function useShowSequence() {
  const { setSelectedSequence, setOpenInfo, setActiveFrame, setSelectedFrames } = useSequence();
  const { setActiveAnnotations, setActivePredictions } = useAnnotations();

  return (sequence: Sequence | null, startFrame = 0, info: OpenInfo | null = null) => {
    setSelectedSequence(sequence);
    setOpenInfo(info);

    setActiveFrame(startFrame);
    setSelectedFrames([]);

    const frame = sequence?.frames[startFrame];

    setActiveAnnotations(frame?.annotations ?? []);
    setActivePredictions(frame?.predictions ?? []);
  };
}

// The left panel: Dropbox, the annotator's name, and the list of sequences.
// It also does the opening. The panel stays mounted while hidden, because
// Back and Forward still have to work then.
export function Selector({ hidden }: { hidden: boolean }) {
  const showSequence = useShowSequence();
  const {
    selectedSequence, activeFrame,
    annotator, setOpenInfo, openStatus, setOpenStatus,
    hasUnsaved, draftKept, reopenCount, reopen, draftsVersion,
  } = useSequence();
  const place = usePlaceInUrl();
  // The sequence the link asks for. The link decides which sequence is open.
  const wanted = place.sequenceId;


  const [sequenceList, setSequenceList] = useState<string[]>([]);
  const dropbox = useDropboxStatus();


  // Fetches the list of sequences
  // to-do: add refresh button that uses this
  const fetchSequenceList = async () => {
    try {
      const response = await fetch(`${API_URL}/api/sequences`);

      // The token can be revoked after the status check; let the hook re-check.
      if (response.status === 401) {
        dropbox.refresh();
        return;
      }

      if (!response.ok) {
        throw new Error(`Failed to fetch sequences: ${response.status}`);
      }

      const data = await response.json();

      setSequenceList(data);
    } catch (error) {
      console.error("Error fetching sequences: ", error);
    }
  };



  // Which open the page is working on, and which one is on screen, each as
  // "<sequence id>|<annotator>|<reopen count>". A new name or a Discard makes
  // a new key, so the same sequence loads again.
  const started = useRef<string | null>(null);
  const shown = useRef<string | null>(null);
  // Counts opens, so only the newest one's answer is used.
  const latest = useRef(0);

  // Opens the sequence in the link. This one effect covers a page load, a
  // click in the list, Back and Forward, a name change, and Discard.
  useEffect(() => {
    // Nothing can open. Drop any answer still on its way and clear the screen.
    const standDown = (status: OpenStatus) => {
      latest.current += 1;
      if (started.current !== null || shown.current !== null) {
        showSequence(null);
      }
      started.current = null;
      shown.current = null;
      setOpenStatus(status);
    };

    if (!wanted) {
      return standDown({ kind: "idle" });
    }
    if (!annotator) {
      // Opening loads your own save, so it can't start without a name.
      return standDown({ kind: "need-name", id: wanted });
    }

    const key = `${wanted}|${annotator}|${reopenCount}`;

    if (shown.current === key) {
      // Already on screen. If something else was loading, it isn't wanted now.
      if (started.current !== key) {
        latest.current += 1;
        started.current = key;
        setOpenStatus({ kind: "open" });
      }
      return;
    }

    if (!dropbox.connected && !dropbox.loading) {
      // Dropbox is known to be out, and sequences come from it. Forget this
      // attempt and drop any answer still on its way, so that connecting
      // runs this again and opens the sequence. This has to come before the
      // "already on its way" check below: an open that got a 401 leaves
      // `started` set, and would otherwise never be tried again.
      latest.current += 1;
      started.current = null;
      setOpenStatus(
        // The status check itself failed, most often because the API isn't running.
        dropbox.error ? { kind: "failed", id: wanted, message: `Couldn't open ${wanted}. ${dropbox.error.replace(/\.$/, "")}.` }
        : { kind: "need-dropbox", id: wanted }
      );
      return;
    }

    if (started.current === key) {
      // Already on its way, or it failed. A failed open is tried again by
      // clicking it or reloading, not by this effect running again.
      return;
    }

    // On a page load the Dropbox status check is still on its way here. The
    // open doesn't wait for it, which saves a round trip on every refresh:
    // if Dropbox turns out to be disconnected, the open itself answers 401.
    started.current = key;
    latest.current += 1;
    const mine = latest.current;
    setOpenStatus({ kind: "opening", id: wanted });

    // place.day is read now, so a link's date is used even if the address
    // changes again before the answer arrives.
    openSequence(wanted, annotator, place.day).then((result) => {
      if (mine !== latest.current) {
        return; // a newer open took over
      }

      if (!result.ok) {
        shown.current = null;
        showSequence(null);
        if (result.reason === "not-connected") {
          // The token can be revoked after the status check; let the hook re-check.
          dropbox.refresh();
          setOpenStatus({ kind: "need-dropbox", id: wanted });
        } else {
          setOpenStatus({ kind: "failed", id: wanted, message: result.message });
        }
        return;
      }

      const { sequence, startFrame, info } = result.opened;
      shown.current = key;
      showSequence(sequence, startFrame, { ...info, token: mine });
      setOpenStatus({ kind: "open" });

      if (info.savedAt === null) {
        // No save under this name here. Look up who does have one, so a
        // misspelled name gets noticed. The spot is already on screen; this
        // only fills in a line under the name.
        loadAnnotators(wanted)
          .then((others) => setOpenInfo((now) => (now && now.token === mine ? { ...now, others } : now)))
          .catch((error) => console.error("Error loading annotators: " + wanted, error));
      }
    }).catch((error) => {
      // openSequence reports its own failures, so getting here means a bug.
      // Say so instead of sitting on "Opening..." forever.
      console.error("Error opening sequence: " + wanted, error);
      if (mine !== latest.current) {
        return;
      }
      shown.current = null;
      showSequence(null);
      setOpenStatus({ kind: "failed", id: wanted, message: `Couldn't open ${wanted}. Something went wrong putting it on screen.` });
    });
  }, [wanted, annotator, reopenCount, dropbox.connected, dropbox.loading, dropbox.error]);



  // Keeps the open date in the link. It waits for a pause in flipping, so the
  // arrow keys stay fast, and it only writes while the link and the screen
  // are on the same sequence (they aren't while the next one is loading).
  const openId = selectedSequence?.sequence_id ?? null;
  const openDay = selectedSequence ? flightDay(selectedSequence.frames[activeFrame]) : "";
  const setDay = useRef(place.setDay);
  setDay.current = place.setDay;

  useEffect(() => {
    if (!openId || openId !== wanted || !openDay || openDay === place.day) {
      return;
    }
    const timer = window.setTimeout(() => {
      // The address may have moved on in the last quarter second.
      if (new URLSearchParams(window.location.search).get("sequence") === openId) {
        setDay.current(openId, openDay);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [openId, openDay, wanted, place.day]);



  // A click in the list only changes the link. The effect above does the opening.
  const pickSequence = (sequenceId: string) => {
    if (sequenceId === wanted) {
      // Clicking the open sequence does nothing. Clicking one that didn't
      // open tries it again.
      if (openStatus.kind !== "open" && openStatus.kind !== "opening") {
        reopen();
      }
      return;
    }
    // Unsaved changes normally wait in this browser until you come back, so
    // there is nothing to ask. Ask only when the browser couldn't keep them.
    if (hasUnsaved && !draftKept && !window.confirm(NOT_KEPT_QUESTION)) {
      return;
    }
    place.goToSequence(sequenceId);
  };

  // Back and Forward change the sequence without a click, so the question
  // above never gets asked. Ask it here too, in that same one case. Date
  // changes and list clicks pass straight through.
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) =>
    historyAction === "POP" && hasUnsaved && !draftKept && (
      nextLocation.pathname !== currentLocation.pathname ||
      new URLSearchParams(nextLocation.search).get("sequence") !== new URLSearchParams(currentLocation.search).get("sequence")
    )
  );
  useEffect(() => {
    if (blocker.state !== "blocked") {
      return;
    }
    if (window.confirm(NOT_KEPT_QUESTION)) {
      blocker.proceed();
    } else {
      blocker.reset();
    }
  }, [blocker.state]);



  // Fetches the sequence list on each refresh
  useEffect(() => {
    if (dropbox.connected) {
      fetchSequenceList();
    } else {
      setSequenceList([]);
    }
  }, [dropbox.connected]);



  // Sequences with unsaved changes in this browser get a dot. Read again
  // whenever a draft may have been written or cleared.
  const unsavedIds = useMemo(
    () => (annotator ? draftSequenceIds(annotator) : new Set<string>()),
    [annotator, sequenceList, openId, hasUnsaved, draftKept, draftsVersion]
  );



  return (
    <div className={`${hidden ? "hidden" : "flex"} flex-col items-start gap-x-4 gap-y-2 bg-[#141418] p-4 border-[#282830] border-r border-solid w-50 h-full overflow-y-auto shrink-0 scrollbar-none`}>
      <DropboxConnect {...dropbox} />
      <AnnotatorName />
      <p className="my-2 font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase whitespace-nowrap">
        Sequences/sites
      </p>
      {!dropbox.loading && !dropbox.connected && (
        <p className="text-[#626272] text-[12px]">Connect Dropbox to load sequences.</p>
      )}
      <div className="flex flex-col items-start gap-1 w-full shrink-0">
        {sequenceList.map((seq) => {
          const sequenceId = String(seq);
          const unsaved = sequenceId === openId ? hasUnsaved : unsavedIds.has(sequenceId);
          return (
            <button
              key={sequenceId}
              onClick={() => pickSequence(sequenceId)}
              className="flex justify-between items-center gap-2 px-3 py-2 w-full transition-colors large-select-button shrink-0"
            >
              <p className="font-['Inter:Medium'] font-medium text-[#f1f1f4] text-[13px] whitespace-nowrap">
                {sequenceId}
              </p>
              {unsaved && (
                <span
                  className="inline-block bg-[#f59e0b] rounded-full w-2 h-2 shrink-0"
                  title={
                    sequenceId === openId && !draftKept
                      ? "Unsaved changes here. This browser couldn't keep them, so Save before you leave."
                      : "Unsaved changes here. They are kept in this browser until you Save."
                  }
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
