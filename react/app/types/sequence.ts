export interface Sequence {
  schema_version: string;

  sequence_id: string;
  site: string;
  season: number;

  center: {
    lon: number;
    lat: number;
  };

  source: {
    crop_set: string;
    lab_folder: string;

    sample_id: number;
    nest_id: number;
    species: string;
    lat: number;
    long: number;
  };

  verdict: {
    nest_present: boolean;
    confidence: number;
    notes: string;
  };

  tracks: Track[];
  frames: Frame[];

  session: {
    annotator: string;
    opened_at: Date;
    submitted_at: Date;
    duration_seconds: number;
    pre_labels_shown: boolean;
    note: string;
  };
}

export interface Track {
  track_id: string;
  species: string;
  is_nest_occupant: boolean;
  note: string;
}

export interface Frame {
  frame_index: number;
  flight_date: Date;
  flight_date_short: string | null;
  image: {
    url: string;
    width_px: number;
    height_px: number;
    ground_sample_distance_m: number;
    bounds: {
      west: number;
      south: number;
      east: number;
      north: number;
    };
  };
  predictions: Prediction[];
  annotations: Annotation[];
  // Set once this date's photo has loaded on screen, or when a save or draft
  // already lists it. A save lists every date that was looked at, even with
  // no boxes, which tells "looked, nothing here" apart from "never looked".
  viewed?: boolean;
}

export interface Prediction {
  type: "prediction";
  prediction_id: string;
  model_version: string;
  label: string | null;
  species: string | null;
  score: number;
  action: string;
  box_pct: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface Annotation {
  type: "annotation";
  annotation_id: string;
  track_id: string | null;
  from_prediction: string | null;
  action: string;
  species: string | null;
  label: "bird" | "nest";
  box_pct: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  note: string;
}