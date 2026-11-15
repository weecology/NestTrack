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

export const SPECIES = ["Eagle", "Egret"];

// Future settings:
// color settings for annotation and prediction boxes and icons
// export formats