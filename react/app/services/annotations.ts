import type { Sequence } from "~/types/sequence";
import type { BoxPct, SavedAnnotations, SavedBox, SavedFrame } from "~/types/annotation";
import { API_URL } from "~/config/api";

// Fetches the newest save for a sequence, or null when nobody has saved one.
export async function loadAnnotations(sequenceId: string): Promise<SavedAnnotations | null> {
  const response = await fetch(`${API_URL}/api/sequences/${sequenceId}/annotations`);
  if (response.status === 204) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Failed to load annotations: ${response.status}`);
  }
  return response.json();
}

// Posts one save and returns the name of the file the API wrote. A 400 comes
// back with the API's reason, so the error message says what to fix.
export async function saveAnnotations(sequenceId: string, saved: SavedAnnotations): Promise<string> {
  const response = await fetch(`${API_URL}/api/sequences/${sequenceId}/annotations`, {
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
export function withSavedAnnotations(sequence: Sequence, saved: SavedAnnotations | null): Sequence {
  if (!saved) {
    return sequence;
  }
  const byFrame = new Map(saved.frames.map((frame) => [frame.frame_index, frame.annotations]));
  return {
    ...sequence,
    frames: sequence.frames.map((frame) => {
      const boxes = byFrame.get(frame.frame_index) ?? [];
      const answered = new Set(boxes.map((box) => box.from_prediction));
      return {
        ...frame,
        annotations: boxes.map((box) => ({ ...box, type: "annotation", species: box.species ?? null })),
        predictions: frame.predictions.map((prediction) =>
          answered.has(prediction.prediction_id) ? { ...prediction, action: "reviewed" } : prediction
        ),
      };
    }),
  };
}

// Turns the viewer's boxes into the frames of a save. A box drawn by hand is
// "added" whatever the viewer calls it, and one drawn and then rejected is
// left out, since there's no model box behind it to say no to. Boxes get
// clamped onto the image so a drag past the edge still passes the API's check.
export function savedFrames(sequence: Sequence): SavedFrame[] {
  return sequence.frames
    .filter((frame) => frame.annotations.length > 0)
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
          box_pct: clampToImage(box.box_pct),
          note: box.note ?? "",
        })),
    }));
}

function clampToImage(box: BoxPct): BoxPct {
  const x = Math.min(Math.max(box.x, 0), 100);
  const y = Math.min(Math.max(box.y, 0), 100);
  return {
    x,
    y,
    width: Math.min(box.width, 100 - x),
    height: Math.min(box.height, 100 - y),
  };
}
