import type { Frame, Sequence } from "~/types/sequence";
import type { BoxPct, SavedAnnotations, SavedBox, SavedFrame } from "~/types/annotation";
import { API_URL } from "~/config/api";

// The save format this app writes. The API turns away any other version.
export const SCHEMA_VERSION = "0.2.0" as const;

// A request the API turned down, with its HTTP status so callers can tell
// "no such sequence" (404) from "Dropbox isn't connected" (401).
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Reads the API's own reason out of a failed response, when it sent one.
async function failure(response: Response, what: string): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  return new ApiError(response.status, body?.error ?? `${what}: HTTP ${response.status}`);
}

// A frame's flight date as YYYY-MM-DD, or "" when there is no such frame.
// flight_date is midnight UTC, so the day is read in UTC too. This is the
// date in the link and the one a draft remembers.
export function flightDay(frame: Frame | undefined): string {
  if (!frame || Number.isNaN(frame.flight_date.getTime())) {
    return "";
  }
  return frame.flight_date.toISOString().slice(0, 10);
}

// Fetches one sequence and gets it ready for the viewer: every frame has its
// box lists, flight_date is a Date, and frames run oldest to newest.
export async function fetchSequence(sequenceId: string): Promise<Sequence> {
  const response = await fetch(`${API_URL}/api/sequences/${encodeURIComponent(sequenceId)}`);
  if (!response.ok) {
    throw await failure(response, "Failed to fetch sequence");
  }
  const data: Sequence = await response.json();
  const frames = (data.frames || [])
    .map((frame: any) => ({
      annotations: [],
      predictions: [],
      ...frame,
      flight_date: new Date(frame.flight_date),
      // flight_date is a plain date like 2023-02-17, which JS reads as midnight
      // UTC. Formatting it in UTC too keeps it from showing as the day before.
      flight_date_short: new Date(frame.flight_date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
    }))
    .sort((a: Frame, b: Frame) => a.flight_date.getTime() - b.flight_date.getTime());
  return { ...data, frames };
}

// Fetches this annotator's newest save for a sequence, or null when they have
// none. Other people's saves never come back from this.
export async function loadAnnotations(sequenceId: string, annotator: string): Promise<SavedAnnotations | null> {
  const response = await fetch(
    `${API_URL}/api/sequences/${encodeURIComponent(sequenceId)}/annotations?annotator=${encodeURIComponent(annotator)}`
  );
  if (response.status === 204) {
    return null;
  }
  if (!response.ok) {
    throw await failure(response, "Failed to load annotations");
  }
  return response.json();
}

// Fetches the names that have saves on a sequence. Shown when a spot has no
// save under your name, so a misspelled name gets noticed.
export async function loadAnnotators(sequenceId: string): Promise<string[]> {
  const response = await fetch(`${API_URL}/api/sequences/${encodeURIComponent(sequenceId)}/annotators`);
  if (!response.ok) {
    throw await failure(response, "Failed to load annotators");
  }
  return response.json();
}

// Posts one save and returns the name of the file the API wrote. A 400 comes
// back with the API's reason, so the error message says what to fix.
export async function saveAnnotations(sequenceId: string, saved: SavedAnnotations): Promise<string> {
  const response = await fetch(`${API_URL}/api/sequences/${encodeURIComponent(sequenceId)}/annotations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(saved),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? `Save failed: HTTP ${response.status}`);
  }
  const body: { saved: string } = await response.json();
  return body.saved;
}

// Puts a save's boxes onto the sequence's frames, matched by frame_index, so
// the viewer and timeline show them. Rejected boxes come along too, so they
// show under the rejected filter. Model boxes a save already answered get
// marked reviewed, so they don't show up a second time as predictions.
// A draft has the same frames as a save, so it goes through here too. Always
// start from the sequence as the API sent it: this adds reviewed marks and
// never clears them.
export function withSavedAnnotations(sequence: Sequence, saved: { frames: SavedFrame[] } | null): Sequence {
  if (!saved) {
    return sequence;
  }
  const byFrame = new Map(saved.frames.map((frame) => [frame.frame_index, frame.annotations]));
  return {
    ...sequence,
    frames: sequence.frames.map((frame) => {
      const listed = byFrame.get(frame.frame_index);
      const boxes = listed ?? [];
      const answered = new Set(boxes.map((box) => box.from_prediction));
      return {
        ...frame,
        // A date the save lists was looked at, even if it has no boxes.
        viewed: frame.viewed || listed !== undefined,
        annotations: boxes.map((box) => ({ ...box, type: "annotation", species: box.species ?? null })),
        predictions: frame.predictions.map((prediction) =>
          answered.has(prediction.prediction_id) ? { ...prediction, action: "reviewed" } : prediction
        ),
      };
    }),
  };
}

// Turns the viewer's boxes into the frames of a save. Every date that was
// looked at is listed, with an empty list when it has no boxes, so the lab can
// tell "looked, nothing here" from "never looked". A box drawn by hand is
// "added" whatever the viewer calls it, and one drawn and then rejected is
// left out, since there's no model box behind it to say no to. Boxes get
// trimmed to the image so a drag past the edge still passes the API's check,
// and a box with no area left (a click, or one dragged off the photo) is
// dropped, since the API would turn the whole save away for it.
export function savedFrames(sequence: Sequence): SavedFrame[] {
  return sequence.frames
    .filter((frame) => frame.annotations.length > 0 || frame.viewed)
    .map((frame) => ({
      frame_index: frame.frame_index,
      annotations: frame.annotations
        .filter((box) => box.from_prediction !== null || box.action !== "rejected")
        .map((box): SavedBox => ({
          annotation_id: box.annotation_id,
          track_id: box.track_id || null,
          from_prediction: box.from_prediction,
          action: box.from_prediction === null ? "added" : box.action === "rejected" ? "rejected" : "accepted",
          label: box.label,
          species: box.species ?? null,
          box_pct: trimToImage(box.box_pct),
          note: box.note ?? "",
        }))
        .filter((box) => hasArea(box.box_pct)),
    }));
}

// The part of the save that says which boxes there are, as text. Two of these
// being equal means nothing unsaved. Dates with no boxes are left out, so just
// looking at a date doesn't count as an unsaved change. They still go out with
// the next Save.
export function boxesText(frames: SavedFrame[]): string {
  return JSON.stringify(frames.filter((frame) => frame.annotations.length > 0));
}

// The smallest box, in percent of the image, worth keeping. Anything smaller
// is a stray click, not a bird.
export const MIN_BOX_PCT = 0.05;

export function hasArea(box: BoxPct): boolean {
  return box.width >= MIN_BOX_PCT && box.height >= MIN_BOX_PCT;
}

// Cuts a box down to the part that's on the image. A box hanging off an edge
// loses the part that hangs off; it doesn't slide over.
export function trimToImage(box: BoxPct): BoxPct {
  const left = Math.min(Math.max(box.x, 0), 100);
  const top = Math.min(Math.max(box.y, 0), 100);
  const right = Math.min(Math.max(box.x + box.width, 0), 100);
  const bottom = Math.min(Math.max(box.y + box.height, 0), 100);
  return {
    x: left,
    y: top,
    width: Math.max(right - left, 0),
    height: Math.max(bottom - top, 0),
  };
}
