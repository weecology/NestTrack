// What one save holds. The API checks this shape on POST and writes it as-is
// to Dropbox at <sequence_id>/annotations/<timestamp>_<name>.json. See "Saved
// annotations" in the README.

export type Label = "bird" | "nest";

// accepted: a model box the annotator said yes to (box_pct may have moved)
// rejected: a model box the annotator said no to
// added: a box the annotator drew, so from_prediction is null
export type Action = "accepted" | "rejected" | "added";

export interface BoxPct {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SavedBox {
  annotation_id: string;
  // The same track_id on other dates means the same bird or nest.
  track_id: string | null;
  // The model box this came from, or null when drawn by hand.
  from_prediction: string | null;
  action: Action;
  label: Label;
  // One of SPECIES in config/settings.ts, or null when not set.
  species?: string | null;
  box_pct: BoxPct;
  note: string;
}

export interface SavedFrame {
  frame_index: number;
  annotations: SavedBox[];
}

export interface SavedAnnotations {
  schema_version: "0.2.0";
  sequence_id: string;
  session: {
    // Who made the save, cleaned to one spelling (services/annotator.ts). The
    // app always sends it. Saves from before names were added don't have one.
    annotator?: string;
    // Both ISO 8601 in UTC. The lab's export records time per photo, so
    // these let us compare.
    opened_at: string;
    submitted_at: string;
    // Whether the model's boxes were on screen. Blind validation runs with
    // them off.
    pre_labels_shown: boolean;
  };
  // Frames with nothing saved can be left out. An empty list means the
  // annotator looked and there was nothing to mark.
  frames: SavedFrame[];
}
