import type { SavedAnnotations } from "~/types/annotation";
import type { Sequence } from "~/types/sequence";
import { ApiError, boxesText, fetchSequence, flightDay, loadAnnotations, savedFrames, withSavedAnnotations } from "./annotations";
import { clearDraft, draftFits, readDraft, setDraftAside } from "./draft";

// What the app keeps about the spot on screen, besides its boxes.
export interface OpenInfo {
  // Goes up with every open, so the rest of the app can tell a freshly opened
  // spot from an edit to the one already on screen.
  token: number;
  // The name this spot was opened under. Saves and the draft use this one,
  // so one person's boxes can't land under another's name while a name
  // change is still loading.
  annotator: string;
  // What Dropbox has for this annotator, as the text of a save's frames. The
  // boxes on screen are unsaved when they differ from it.
  baseline: string;
  // session.opened_at for the next save.
  openedAt: string;
  // session.submitted_at of the save this work started from, or null.
  basedOn: string | null;
  // Whether the model's boxes were on screen at any point in this work. Once
  // true it stays true, so peeking at them and turning them back off before
  // a save still records session.pre_labels_shown as true.
  labelsSeen: boolean;

  // The rest is for telling the annotator what was loaded.
  // When the save on screen was made, or null when they have none here.
  savedAt: string | null;
  // When the unsaved work that was put back was last changed, or null.
  restoredFrom: string | null;
  // Set when that unsaved work started from an older save than their newest
  // one: when the newer save was made. Discard opens it.
  newerSaveAt: string | null;
  // Unsaved work was found but no longer fits this sequence, so it was set aside.
  draftSetAside: boolean;
  // The link asked for a date this sequence doesn't have.
  missingDay: string | null;
  // Who has saves here, looked up only when this annotator has none. Null
  // until the answer is in.
  others: string[] | null;
}

export interface Opened {
  // What goes on screen: the sequence with the annotator's newest save, or
  // their unsaved work, laid over it.
  sequence: Sequence;
  // The date to start on, as a position in sequence.frames.
  startFrame: number;
  info: Omit<OpenInfo, "token">;
}

export type OpenResult =
  | { ok: true; opened: Opened }
  | { ok: false; reason: "not-found" | "not-connected" | "failed"; message: string };

// Loads everything needed to put a sequence on screen for one annotator:
// the sequence, their newest save, and any unsaved work this browser kept.
// Nothing is shown here; the caller decides whether the answer still matters.
//
// If the save can't be loaded, the sequence doesn't open. Opening without it
// would look like a spot nobody had touched, and the next Save would bury
// the earlier one.
export async function openSequence(
  sequenceId: string,
  annotator: string,
  wantedDay: string | null
): Promise<OpenResult> {
  let fresh: Sequence;
  let saved: SavedAnnotations | null;
  try {
    // Both only need the id and the name, so they go out together.
    [fresh, saved] = await Promise.all([fetchSequence(sequenceId), loadAnnotations(sequenceId, annotator)]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { ok: false, reason: "not-found", message: `Couldn't find ${sequenceId}.` };
    }
    if (error instanceof ApiError && error.status === 401) {
      return { ok: false, reason: "not-connected", message: "Dropbox isn't connected." };
    }
    const why = error instanceof ApiError ? error.message : "Can't reach the server.";
    return { ok: false, reason: "failed", message: `Couldn't open ${sequenceId}. ${why}` };
  }

  let fromDropbox: Sequence;
  let baseline: string;
  try {
    fromDropbox = withSavedAnnotations(fresh, saved);
    baseline = boxesText(savedFrames(fromDropbox));
  } catch {
    // The file isn't shaped like a save. That takes a hand-made or damaged
    // file, since the API checks every save it writes.
    return { ok: false, reason: "failed", message: `Couldn't open ${sequenceId}. Your newest save there couldn't be read.` };
  }
  const savedAt = saved?.session?.submitted_at ?? null;

  let sequence = fromDropbox;
  let openedAt = new Date().toISOString();
  let basedOn = savedAt;
  let labelsSeen = false;
  let restoredFrom: string | null = null;
  let draftSetAside = false;

  const draft = readDraft(sequenceId, annotator);
  if (draft) {
    // Unsaved work replaces the save's boxes. The two are never mixed.
    let restored: Sequence | null = null;
    let restoredText = "";
    try {
      if (draftFits(draft, fresh)) {
        restored = withSavedAnnotations(fresh, draft);
        restoredText = boxesText(savedFrames(restored));
      }
    } catch {
      // Its insides aren't shaped like a save's frames (a hand-edited entry).
      // Same answer as one that no longer fits.
      restored = null;
    }

    if (!restored) {
      setDraftAside(sequenceId, annotator);
      draftSetAside = true;
    } else if (restoredText === baseline) {
      // Dropbox already has these boxes (the page closed right after a Save),
      // so nothing here is unsaved.
      clearDraft(sequenceId, annotator);
    } else {
      sequence = restored;
      openedAt = draft.opened_at;
      basedOn = draft.based_on ?? null;
      labelsSeen = draft.pre_labels_shown === true;
      restoredFrom = draft.updated_at ?? draft.opened_at;
    }
  }

  const found = wantedDay ? sequence.frames.findIndex((frame) => flightDay(frame) === wantedDay) : 0;

  return {
    ok: true,
    opened: {
      sequence,
      startFrame: Math.max(found, 0),
      info: {
        annotator,
        baseline,
        openedAt,
        basedOn,
        labelsSeen,
        savedAt,
        restoredFrom,
        // The unsaved work started from a different save than the newest one.
        newerSaveAt: restoredFrom !== null && basedOn !== savedAt ? savedAt : null,
        draftSetAside,
        missingDay: found < 0 ? wantedDay : null,
        others: null,
      },
    },
  };
}
