import { useEffect, useRef, useState } from "react";
import { boxesText, saveAnnotations, savedFrames, SCHEMA_VERSION } from "~/services/annotations";
import { clearDraft, draftKey, makeDraft, readDraft, setDraftAside, writeDraft } from "~/services/draft";
import { useSequence } from "./contexts/useSequence";
import { useViewer } from "./contexts/useViewer";

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "failed"; reason: string };

// Sends the boxes on screen to the API as a new save, and says whether it
// worked. Until then it keeps them in this browser as a draft, so a refresh,
// a closed tab, or a crash doesn't lose them.
export function SaveButton() {
  const {
    selectedSequence, setSelectedSequence,
    annotator, openInfo, setOpenInfo,
    current, hasUnsaved, draftKept, setDraftKept,
    reopen, noteDraftsChanged,
  } = useSequence();
  const { showPredictions } = useViewer();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  // "Save, then click the next sequence" is the normal rhythm, so a save can
  // still be on its way, or fail, after another sequence is on screen. These
  // two outlive the move: how many saves are on their way, and the last one
  // that failed.
  const [sending, setSending] = useState(0);
  const [failedSave, setFailedSave] = useState<{ id: string; reason: string; kept: boolean } | null>(null);

  // Another tab of this browser changed this sequence's draft.
  const [changedElsewhere, setChangedElsewhere] = useState(false);

  const openId = selectedSequence?.sequence_id ?? null;

  // Which open is on screen right now, for answers that come back later.
  const onScreen = useRef<number | null>(null);
  onScreen.current = openInfo?.token ?? null;

  // A newly opened sequence starts with a clean status line. A failed save
  // is forgotten once its own sequence is open again: its changes are back on
  // screen, as unsaved as before.
  useEffect(() => {
    setStatus({ kind: "idle" });
    setChangedElsewhere(false);
    setFailedSave((failed) => (failed && failed.id === openId ? null : failed));
  }, [openInfo?.token]);

  // Notes that the model's boxes have been on screen during this work. It
  // never goes back to false until another spot is opened (see OpenInfo).
  useEffect(() => {
    if (showPredictions && openInfo && !openInfo.labelsSeen) {
      setOpenInfo((info) => (info && info.token === openInfo.token ? { ...info, labelsSeen: true } : info));
    }
  }, [showPredictions, openInfo?.token, openInfo?.labelsSeen]);

  // Keeps unsaved changes in this browser. Written after every change, and
  // removed once the boxes match Dropbox again, which is also what happens
  // right after a Save.
  // Looking at a new date isn't an unsaved change by itself, but once there
  // is unsaved work, the draft keeps the list of dates looked at up to date.
  const viewedCount = selectedSequence?.frames.filter((frame) => frame.viewed).length ?? 0;
  const lastOpen = useRef<number | null>(null);
  useEffect(() => {
    if (!selectedSequence || !openInfo) {
      return;
    }
    const justOpened = lastOpen.current !== openInfo.token;
    lastOpen.current = openInfo.token;

    if (!hasUnsaved) {
      clearDraft(selectedSequence.sequence_id, openInfo.annotator);
      setDraftKept(true);
    } else if (justOpened && openInfo.restoredFrom) {
      // These changes just came out of the browser's storage, so they are
      // already kept. Writing them again would only change their time.
      setDraftKept(true);
    } else {
      setDraftKept(writeDraft(makeDraft(selectedSequence, savedFrames(selectedSequence), openInfo)));
      setChangedElsewhere(false);
    }
  }, [current, openInfo?.baseline, openInfo?.token, openInfo?.labelsSeen, viewedCount]);

  // Two tabs on one sequence share one draft. When the other tab rewrites or
  // removes it, the browser no longer holds this tab's boxes, so say so. This
  // only flags it: writing the draft back from here would have two tabs
  // overwriting each other forever. The next change in this tab keeps it again.
  const draftKeyHere = selectedSequence && openInfo ? draftKey(selectedSequence.sequence_id, openInfo.annotator) : null;
  useEffect(() => {
    if (!draftKeyHere) return;
    // "storage" only fires for changes made by other tabs. The key is null
    // when all of the site's storage was cleared.
    const noticeOtherTab = (event: StorageEvent) => {
      if (event.key === draftKeyHere || event.key === null) {
        setDraftKept(false);
        setChangedElsewhere(true);
      }
    };
    window.addEventListener("storage", noticeOtherTab);
    return () => window.removeEventListener("storage", noticeOtherTab);
  }, [draftKeyHere]);

  // The browser's "Leave site?" box. A refresh or a closed tab no longer
  // loses unsaved changes, so it only shows when leaving really would cost
  // something: the browser couldn't keep them, or a save hasn't made it to
  // Dropbox (still on its way, or failed).
  const leavingLosesWork = (hasUnsaved && !draftKept) || sending > 0 || status.kind === "failed" || failedSave !== null;
  useEffect(() => {
    if (!leavingLosesWork) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [leavingLosesWork]);

  // While a new name is still loading, the boxes on screen belong to the old
  // one. Saving waits, so they can't go out under the wrong name.
  const nameChanging = openInfo !== null && openInfo.annotator !== annotator;

  const save = async () => {
    if (!selectedSequence || !openInfo || nameChanging || status.kind === "saving") return;
    const sequenceId = selectedSequence.sequence_id;
    const { token, annotator: savedAs } = openInfo;
    const frames = savedFrames(selectedSequence);
    const sent = boxesText(frames);
    const submittedAt = new Date().toISOString();
    const kept = draftKept;

    setStatus({ kind: "saving" });
    setSending((count) => count + 1);
    setFailedSave((failed) => (failed && failed.id === sequenceId ? null : failed));
    try {
      await saveAnnotations(sequenceId, {
        schema_version: SCHEMA_VERSION,
        sequence_id: sequenceId,
        session: {
          annotator: savedAs,
          opened_at: openInfo.openedAt,
          submitted_at: submittedAt,
          // True if the model's boxes were on at any point, not just now.
          pre_labels_shown: openInfo.labelsSeen || showPredictions,
        },
        frames,
      });
    } catch (error) {
      // Remembered whether or not this sequence is still on screen, so a
      // failure that lands after they moved on still gets said.
      const reason = error instanceof Error ? error.message : String(error);
      setFailedSave({ id: sequenceId, reason, kept });
      if (onScreen.current === token) {
        setStatus({ kind: "failed", reason });
      }
      return;
    } finally {
      setSending((count) => count - 1);
    }

    if (onScreen.current === token) {
      // What was sent is now what Dropbox has. Boxes changed while the save
      // was on its way still differ from it, so they stay unsaved.
      setOpenInfo((info) =>
        info && info.token === token
          ? { ...info, baseline: sent, basedOn: submittedAt, savedAt: submittedAt, restoredFrom: null, newerSaveAt: null, draftSetAside: false }
          : info
      );
      setStatus({ kind: "saved", at: new Date() });
      return;
    }

    // They opened another sequence while this save was on its way, so its
    // draft is still in storage. If nothing changed after the click, it can
    // go. If something did, those changes stay as a draft that now sits on
    // top of the save that just landed.
    const draft = readDraft(sequenceId, savedAs);
    if (draft && boxesText(draft.frames) === sent) {
      clearDraft(sequenceId, savedAs);
    } else if (draft) {
      writeDraft({ ...draft, based_on: submittedAt });
    }
    noteDraftsChanged();
  };

  // Back to the last save. The unsaved changes are set aside, not erased
  // (see services/draft.ts), then the sequence loads again from Dropbox.
  const discard = () => {
    if (!selectedSequence || !openInfo) return;
    if (!window.confirm("Throw away the unsaved changes on this spot and go back to your last save?")) return;
    setDraftAside(selectedSequence.sequence_id, openInfo.annotator);
    // Clear the screen first, so nothing can be edited (and kept again) while it loads.
    setSelectedSequence(null);
    setOpenInfo(null);
    reopen();
  };

  // What to say, most urgent first. The word that matters leads, and the
  // tooltip has the full sentence.
  const time = (at: Date) => at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const failedElsewhere = failedSave !== null && failedSave.id !== openId ? failedSave : null;
  const [message, detail] =
    status.kind === "saving" ? ["Saving...", "Sending your boxes to Dropbox."]
    : status.kind === "failed" ? [`Save failed: ${status.reason}`, `Your changes are still on screen${draftKept ? " and kept in this browser" : ""}. Try Save again.`]
    : hasUnsaved && !draftKept && changedElsewhere ? ["NOT KEPT: changed in another tab. Save now.", "This sequence was changed in another tab of this browser, so your changes here are no longer kept. Save before you leave or refresh."]
    : hasUnsaved && !draftKept ? ["NOT KEPT in this browser. Save now.", "This browser couldn't keep your unsaved changes. Save before you leave or refresh."]
    : failedElsewhere ? [`Save failed on ${failedElsewhere.id}: ${failedElsewhere.reason}`, failedElsewhere.kept ? `Its changes are kept in this browser. Open ${failedElsewhere.id} and Save again.` : `This browser couldn't keep its changes.`]
    : hasUnsaved ? ["Unsaved changes, kept in this browser", "They stay in this browser until you Save. They aren't in Dropbox yet."]
    : status.kind === "saved" ? [`Saved ${time(status.at)}`, `Saved to Dropbox at ${time(status.at)}.`]
    : ["", ""];
  const alarming = status.kind === "failed" || (hasUnsaved && !draftKept) || failedElsewhere !== null;

  return (
    <div className="relative flex flex-row items-center gap-2 shrink-0">
      {/* The header row has no room left on a laptop screen, so the status
          hangs just under the buttons, in the gap above the photo. Nothing
          moves when it appears. */}
      {message && (
        <p
          className="absolute top-full right-0 mt-px max-w-[60vw] text-[11px] leading-[14px] whitespace-nowrap truncate"
          style={{ color: alarming ? "#f87171" : "#626272" }}
          title={detail}
        >
          {message}
        </p>
      )}
      {hasUnsaved && status.kind !== "saving" && (
        <button
          className="text-[12px] text-[#8a8a9a] hover:text-[#f1f1f4] underline transition-colors shrink-0"
          onClick={discard}
          title="Throw away unsaved changes and go back to your last save"
        >
          Discard
        </button>
      )}
      <button
        className="flex items-center bg-[#1c1c22] hover:bg-[#26262e] disabled:opacity-50 px-2.5 py-1 border border-[#282830] border-solid rounded-md transition-colors shrink-0"
        style={{ color: "#f1f1f4" }}
        onClick={save}
        disabled={!selectedSequence || nameChanging || status.kind === "saving"}
        title={openInfo ? `Save to Dropbox as ${openInfo.annotator}` : undefined}
      >
        <p className="font-['Inter:Medium'] font-medium text-[12px] whitespace-nowrap">Save</p>
      </button>
    </div>
  );
}
