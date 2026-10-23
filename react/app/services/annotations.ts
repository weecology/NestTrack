import type { Sequence } from "~/types/sequence";
import type { SavedAnnotations } from "~/types/annotation";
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
// the viewer and timeline show them. Rejected boxes come along too. The viewer
// doesn't draw them, but it uses them to know which model boxes are done.
export function withSavedAnnotations(sequence: Sequence, saved: SavedAnnotations | null): Sequence {
  if (!saved) {
    return sequence;
  }
  const byFrame = new Map(saved.frames.map((frame) => [frame.frame_index, frame.annotations]));
  return {
    ...sequence,
    frames: sequence.frames.map((frame) => ({
      ...frame,
      annotations: byFrame.get(frame.frame_index) ?? [],
    })),
  };
}
