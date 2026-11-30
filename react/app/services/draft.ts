import type { SavedFrame } from "~/types/annotation";
import type { Sequence } from "~/types/sequence";
import { SCHEMA_VERSION, flightDay } from "./annotations";

// Unsaved work, kept in this browser so a refresh, a closed tab, or a crash
// doesn't lose it. A draft is a save that hasn't been sent yet: `frames` is
// exactly what Save would post. There is one per sequence and annotator, in
// localStorage under nesttrack.draft.<sequence_id>.<name>.
//
// Drafts never leave this browser. The lab only gets the work once Save puts
// it in Dropbox.
export interface Draft {
  schema_version: string;
  sequence_id: string;
  annotator: string;
  // When this work was started, so a refresh doesn't restart the save's clock.
  opened_at: string;
  updated_at: string;
  // session.submitted_at of the save this work started from, or null when
  // there was none. If your newest save in Dropbox is a different one, you
  // saved from somewhere else since. Compared with ===, never by which time
  // is later, so two computers with different clocks can't fool it.
  based_on: string | null;
  // Whether the model's boxes were on screen at any point in this work, so a
  // refresh in the middle of a blind check still remembers a peek. Missing in
  // drafts from before this was added, which reads as false.
  pre_labels_shown?: boolean;
  frames: SavedFrame[];
  // The flight date of each frame_index in `frames`. Re-importing a sequence
  // with a new date in the middle renumbers its frames. This is how we notice.
  flight_days: Record<string, string>;
}

const DRAFTS = "nesttrack.draft.";
const SET_ASIDE = "nesttrack.aside.";

// Sequence ids and names can't contain a dot, so the pieces can't run together.
function keyFor(prefix: string, sequenceId: string, annotator: string): string {
  return `${prefix}${sequenceId}.${annotator}`;
}

// Where one draft lives in localStorage. Exported for the "storage" listener
// that notices another tab changing it.
export function draftKey(sequenceId: string, annotator: string): string {
  return keyFor(DRAFTS, sequenceId, annotator);
}

// Builds the draft for the boxes on screen. `frames` is savedFrames(sequence).
export function makeDraft(
  sequence: Sequence,
  frames: SavedFrame[],
  session: { annotator: string; openedAt: string; basedOn: string | null; labelsSeen: boolean }
): Draft {
  const flight_days: Record<string, string> = {};
  for (const saved of frames) {
    const frame = sequence.frames.find((candidate) => candidate.frame_index === saved.frame_index);
    flight_days[saved.frame_index] = flightDay(frame);
  }
  return {
    schema_version: SCHEMA_VERSION,
    sequence_id: sequence.sequence_id,
    annotator: session.annotator,
    opened_at: session.openedAt,
    updated_at: new Date().toISOString(),
    based_on: session.basedOn,
    pre_labels_shown: session.labelsSeen,
    frames,
    flight_days,
  };
}

// The draft for this sequence and annotator, or null when there is none.
// An entry we can't read counts as none, and is set aside rather than lost.
export function readDraft(sequenceId: string, annotator: string): Draft | null {
  let text: string | null;
  try {
    text = window.localStorage.getItem(keyFor(DRAFTS, sequenceId, annotator));
  } catch {
    return null;
  }
  if (text === null) {
    return null;
  }
  try {
    const draft = JSON.parse(text);
    const readable =
      draft !== null &&
      typeof draft === "object" &&
      draft.sequence_id === sequenceId &&
      Array.isArray(draft.frames) &&
      draft.flight_days !== null &&
      typeof draft.flight_days === "object" &&
      typeof draft.opened_at === "string";
    if (readable) {
      return draft;
    }
  } catch {
    // Not JSON. Falls through to being set aside.
  }
  setDraftAside(sequenceId, annotator);
  return null;
}

// Keeps a draft in this browser. False means the browser refused (storage is
// blocked or full), so the work is not protected and the app has to say so.
export function writeDraft(draft: Draft): boolean {
  try {
    window.localStorage.setItem(keyFor(DRAFTS, draft.sequence_id, draft.annotator), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

// Removes a draft. Only for when Dropbox has the same boxes: right after a
// Save, or when the boxes on screen match the last save again.
export function clearDraft(sequenceId: string, annotator: string): void {
  try {
    window.localStorage.removeItem(keyFor(DRAFTS, sequenceId, annotator));
  } catch {
    // Blocked storage has nothing to remove.
  }
}

// Moves a draft out of the way without throwing it out. Used by Discard, for
// a draft that no longer fits its sequence, and for one we can't read. There
// is one spare per sequence and annotator, under nesttrack.aside.<id>.<name>,
// and each new one replaces the last. The README says how to put one back.
export function setDraftAside(sequenceId: string, annotator: string): void {
  const key = keyFor(DRAFTS, sequenceId, annotator);
  let text: string | null;
  try {
    text = window.localStorage.getItem(key);
  } catch {
    return; // Can't read it, so leave it be rather than risk losing it.
  }
  if (text === null) return; // Nothing to move.
  try {
    window.localStorage.setItem(keyFor(SET_ASIDE, sequenceId, annotator), text);
  } catch {
    // No room for the spare, so keep the draft where it is instead of dropping it.
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Blocked storage has nothing to remove.
  }
}

// Copies a draft to another name, for someone fixing a typo in their own
// name. The copy under the old name stays. False when there was nothing to
// copy, or the new name already has unsaved work here that this would bury.
export function copyDraft(sequenceId: string, from: string, to: string): boolean {
  const draft = readDraft(sequenceId, from);
  if (!draft || readDraft(sequenceId, to)) {
    return false;
  }
  return writeDraft({ ...draft, annotator: to });
}

// The sequences that have unsaved work under this name, for the dots in the
// sequence list.
export function draftSequenceIds(annotator: string): Set<string> {
  const ids = new Set<string>();
  const ending = `.${annotator}`;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(DRAFTS) && key.endsWith(ending)) {
        ids.add(key.slice(DRAFTS.length, key.length - ending.length));
      }
    }
  } catch {
    // Blocked storage has no drafts.
  }
  return ids;
}

// Whether a draft can still be laid onto this sequence, fresh from the API.
// It fits when every date it has boxes on is still there under the same
// frame_index, and every model box it answers is still on that date. Boxes
// that pass can't land on the wrong photo.
export function draftFits(draft: Draft, sequence: Sequence): boolean {
  if (draft.schema_version !== SCHEMA_VERSION) {
    return false;
  }
  const frames = new Map(sequence.frames.map((frame) => [frame.frame_index, frame]));
  return draft.frames.every((saved) => {
    const frame = frames.get(saved.frame_index);
    if (!frame || !Array.isArray(saved.annotations) || flightDay(frame) !== draft.flight_days[saved.frame_index]) {
      return false;
    }
    const modelBoxes = new Set(frame.predictions.map((prediction) => prediction.prediction_id));
    return saved.annotations.every((box) => box.from_prediction === null || modelBoxes.has(box.from_prediction));
  });
}
