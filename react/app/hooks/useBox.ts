import { useRef, useState } from "react";
import type { Annotation, focusCoords, Prediction } from "~/types/sequence";

interface boxProps {
  canvasScale : number;
  canvasPosition : { x: number; y: number };
  moveTransform : { x: number; y: number } | null;
  resizeTransform : { x: number; y: number } | null;
}

export const useBox = ({canvasScale, canvasPosition, moveTransform, resizeTransform}: boxProps) => {
  // Scaling for predictions and annotations
  // to-do: make annotation display independent of canvas scale (make annotations not a child of the canvas)
  const [imageSize, setImageSize] = useState({width: 0, height: 0});
  const [containerSize, setContainerSize] = useState({width: 0, height: 0});
  const containerRef = useRef<HTMLDivElement>(null);

  const imgScale = imageSize.width > 0 && imageSize.height > 0 ? Math.min(containerSize.width / imageSize.width, containerSize.height / imageSize.height) : 0;

  const displayedWidth = imageSize.width * imgScale * canvasScale;
  const displayedHeight = imageSize.height * imgScale * canvasScale;

  const offsetX = (containerSize.width - displayedWidth) / 2 + canvasPosition.x;
  const offsetY = (containerSize.height - displayedHeight) / 2 + canvasPosition.y;


  const translateBox = (x: number, y: number, width: number, height: number, selected : boolean) => {
    return {
      left: offsetX + (x / 100) * displayedWidth + (moveTransform && selected ? moveTransform.x : 0),
      top: offsetY + (y / 100) * displayedHeight + (moveTransform && selected ? moveTransform.y : 0),
      width: (width / 100) * displayedWidth + (resizeTransform && selected ? resizeTransform.x : 0),
      height: (height / 100) * displayedHeight + (resizeTransform && selected ? resizeTransform.y : 0),

    }
  }

  const center = (focus: focusCoords) => {
    const displayedWidth = imageSize.width * imgScale;
    const displayedHeight = imageSize.height * imgScale;
    const offsetX = (containerSize.width - displayedWidth) / 2;
    const offsetY = (containerSize.height - displayedHeight) / 2;
    const canvasX = offsetX + (focus.x / 100) * displayedWidth;
    const canvasY = offsetY + (focus.y / 100) * displayedHeight;

    const focusX = (containerSize.width / 2 - canvasX) * canvasScale;
    const focusY = (containerSize.height / 2 - canvasY) * canvasScale;
    return {
      focusX, focusY
    }
  }

  const applyTransform = (box: Prediction | Annotation) => {
    const { x, y, width, height } = box.box_pct

    const left = offsetX + (x / 100) * displayedWidth + (moveTransform ? moveTransform.x : 0);
    const top = offsetY + (y / 100) * displayedHeight + (moveTransform  ? moveTransform.y : 0);
    const newWidth = (width / 100) * displayedWidth + (resizeTransform  ? resizeTransform.x : 0);
    const newHeight = (height / 100) * displayedHeight + (resizeTransform ? resizeTransform.y : 0);

    return {
      x: ((left - offsetX) / displayedWidth) * 100,
      y: ((top - offsetY) / displayedHeight) * 100,
      width: (newWidth / displayedWidth) * 100,
      height: (newHeight / displayedHeight) * 100
    }
  }

  return {
    center,
    translateBox,
    setImageSize,
    setContainerSize,
    containerRef,
    applyTransform
  }
}