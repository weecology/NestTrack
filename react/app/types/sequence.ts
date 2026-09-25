export interface Sequence {
  sequence_id: string;
  site: string;
  season: number;
  crs: string;

  center: {
    lon: number;
    lat: number;
  };

  source: {
    sample_id: number;
    nest_id: number;
    species: string;
    lat: number;
    long: number;
  };

  verdict: {
    nest_present: boolean;
    confidence: string;
    notes: string;
  };

  tracks: Track[];
  frames: Frame[];
}

export interface Track {
  track_id: string;
  species: string;
  is_nest_occupant: boolean;
  note: string;
}

export interface Frame {
  frame_index: number;
  flight_date: string;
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
}

export interface Prediction {
  prediction_id: string;
  model_version: string;
  species: string;
  score: number;
  box_pct: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  box_geo: {
    west: number;
    south: number;
    east: number;
    north: number;
  };
}

export interface Annotation {
  annotation_id: string;
  track_id: string;
  from_prediction: string | null;
  action: string;
  box_pct: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  box_geo: {
    west: number;
    south: number;
    east: number;
    north: number;
  };
}