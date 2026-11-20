export const CANVAS_ZOOM = {
  minScale: 0.1, 
  maxScale: 6, 
  zoomSensitivity: 0.1
} as const;

export const BOX_EDIT = {
  editHandleScaleThreshold: 1.3,
  borderMin: 2,
  borderMax: 4,
  borderScaleDirection: "in",
  borderScaleFactor: 4
}

// The species labels from the lab's Label Studio project.
export const SPECIES = [
  "Great Egret",
  "Great Blue Heron",
  "Wood Stork",
  "Snowy Egret",
  "Anhinga",
  "Unidentified White",
  "White Ibis",
  "Roseate Spoonbill",
];

// Future settings:
// color settings for annotation and prediction boxes and icons
// export formats