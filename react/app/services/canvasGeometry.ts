
export interface Point {
  x: number;
  y: number;
}

export interface Dimensions {
  width: number;
  height: number;
}

export interface BoxPct {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Viewport {
  imageSize: Dimensions;
  containerSize: Dimensions;
  canvasScale: number;
  canvasPosition: Point;
}

export interface ViewportGeometry {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

// Calculate image scale relative to its container.
export const getImageScale = (
  imageSize: Dimensions,
  containerSize: Dimensions
): number => {
  if (
    imageSize.width <= 0 ||
    imageSize.height <= 0 ||
    containerSize.width <= 0 ||
    containerSize.height <= 0
  ) {
    return 0;
  }

  return Math.min(
    containerSize.width / imageSize.width,
    containerSize.height / imageSize.height
  );
};

// Calculate the image's displayed dimensions and position.
export const getViewportGeometry = ({
  imageSize,
  containerSize,
  canvasScale,
  canvasPosition,
}: Viewport): ViewportGeometry => {
  const imgScale = getImageScale(imageSize, containerSize);

  const width = imageSize.width * imgScale * canvasScale;
  const height = imageSize.height * imgScale * canvasScale;

  return {
    width,
    height,
    offsetX: (containerSize.width - width) / 2 + canvasPosition.x,
    offsetY: (containerSize.height - height) / 2 + canvasPosition.y,
  };
};

// Convert percentage image coordinates to screen coordinates.
export const imageToScreen = (
  coords: Point,
  geometry: ViewportGeometry
): Point => ({
  x: geometry.offsetX + (coords.x / 100) * geometry.width,
  y: geometry.offsetY + (coords.y / 100) * geometry.height,
});

// Convert screen coordinates to percentage image coordinates.
export const screenToImage = (
  coords: Point,
  geometry: ViewportGeometry
): Point | null => {
  if (!geometry.width || !geometry.height) return null;

  return {
    x: ((coords.x - geometry.offsetX) / geometry.width) * 100,
    y: ((coords.y - geometry.offsetY) / geometry.height) * 100,
  };
};

// Convert a percentage-based box into screen coordinates.
export const boxPctToScreen = (
  box: BoxPct,
  geometry: ViewportGeometry
) => {
  const position = imageToScreen(box, geometry);

  return {
    left: position.x,
    top: position.y,
    width: (box.width / 100) * geometry.width,
    height: (box.height / 100) * geometry.height,
  };
};

// Convert screen-space movement into percentage-space movement.
export const screenDeltaToImage = (
  delta: Point,
  geometry: ViewportGeometry
): Point => ({
  x: (delta.x / geometry.width) * 100,
  y: (delta.y / geometry.height) * 100,
});

// Apply a move or resize transformation to a percentage-based box.
export const transformBox = (
  box: BoxPct,
  delta: Point,
  type: "move" | "resize"
): BoxPct => {
  if (type === "move") {
    return {
      ...box,
      x: box.x + delta.x,
      y: box.y + delta.y,
    };
  }

  return {
    ...box,
    width: Math.max(0, box.width + delta.x),
    height: Math.max(0, box.height + delta.y),
  };
};

// Keep a box entirely within image boundaries.
export const clampBox = (box: BoxPct): BoxPct => {
  const width = Math.max(0, Math.min(box.width, 100));
  const height = Math.max(0, Math.min(box.height, 100));

  return {
    x: Math.max(0, Math.min(box.x, 100 - width)),
    y: Math.max(0, Math.min(box.y, 100 - height)),
    width,
    height,
  };
};

export const intersects = (box: BoxPct, selectionBox: BoxPct) =>
  box.x <= selectionBox.x + selectionBox.width &&
  box.x + box.width >= selectionBox.x &&
  box.y <= selectionBox.y + selectionBox.height &&
  box.y + box.height >= selectionBox.y;
