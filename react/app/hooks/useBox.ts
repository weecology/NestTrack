
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Annotation, Prediction } from "~/types/sequence";
import {
  boxPctToScreen,
  clampBox,
  getViewportGeometry,
  imageToScreen,
  screenToImage,
  screenDeltaToImage,
  transformBox,
  type Dimensions,
  type Point,
  type ViewportGeometry,
} from "~/services/canvasGeometry"

interface useBoxProps {
  canvasScale: number;
  canvasPosition: Point;
  editTransform: Point | null;
  editType: "resize" | "move" | "add" | "select" | null;
  container: React.RefObject<HTMLDivElement | null>;
}

export const useBox = ({canvasScale, canvasPosition, editTransform, editType, container}: useBoxProps) => {
  // Image and container dimension tracking
  const [imageSize, setImageSize] = useState<Dimensions>({width: 0, height: 0});
  const [containerSize, setContainerSize] = useState<Dimensions>({width: 0, height: 0});


  // Shared geometry for all coordinate calculations
  const geometry = useMemo(() => getViewportGeometry({
    imageSize,
    containerSize,
    canvasScale,
    canvasPosition,
  }),
    [imageSize, containerSize, canvasScale, canvasPosition]
  );


  // Observe container dimensions
  useEffect(() => {
    const element = container.current;
    if (!element) return;

    const updateSize = () => {
      const rect = element.getBoundingClientRect();

      setContainerSize({
        width: rect.width,
        height: rect.height,
      });
    };

    const observer = new ResizeObserver(updateSize);

    observer.observe(element);
    updateSize();

    return () => observer.disconnect();
  }, []);


  // Convert a percentage-based box to screen coordinates
  const percentToScreen = useCallback((box: {x: number; y: number; width: number; height: number;}, edit: boolean) => {
    let transformed = box;

    if (
      edit &&
      editTransform &&
      (editType === "move" || editType === "resize")
    ) {
      const delta = screenDeltaToImage(editTransform, geometry);

      transformed = transformBox(box, delta, editType);
    }

    return boxPctToScreen(transformed, geometry);
  },
    [geometry, editTransform, editType]
  );


  // Calculate canvas translation required to center an image location
  const center = useCallback((coords: Point) => {
    const position = imageToScreen(coords, {
      ...geometry,
      offsetX: (containerSize.width - geometry.width) / 2,
      offsetY: (containerSize.height - geometry.height) / 2,
    });

    return {
      focusX: containerSize.width / 2 - position.x,
      focusY: containerSize.height / 2 - position.y,
    };
  },
    [geometry, containerSize, canvasScale]
  );


  // Convert screen coordinates into percentage image coordinates
  const screenToPercent = useCallback((x: number, y: number): Point | null => {
    if (!container.current || !geometry.width || !geometry.height) {
      return null;
    }

    const rect = container.current.getBoundingClientRect();

    return screenToImage(
      {
        x: x - rect.left,
        y: y - rect.top,
      },
      geometry
    );
  },
    [container, geometry]
  );


  // Apply the current edit transformation and return a new box
  const applyTransform = useCallback((box: Prediction | Annotation, transform: Point, type: "move" | "resize") => {
    const delta = screenDeltaToImage(transform, geometry);

    return {
      ...box,
      box_pct: clampBox(
        transformBox(box.box_pct, delta, type)
      ),
    };
  },
    [geometry]
  );


  return {
    center,
    percentToScreen,
    setImageSize,
    applyTransform,
    screenToPercent,
    geometry,
  };
};
