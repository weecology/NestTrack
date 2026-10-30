import { useState, useRef, type WheelEvent, type PointerEvent, useCallback } from "react";

interface CanvasOptions {
  minScale?: number;
  maxScale?: number;
  zoomSensitivity?: number;
}

export const useCanvas = (options: CanvasOptions = {}) => {
  // considering using a config settings.ts file for accessibility
  const { minScale = 0.1, maxScale = 6, zoomSensitivity = 0.1 } = options;

  const [scale, setScale] = useState<number>(1);
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  

  const dragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });


  // scroll wheel zoom
  const handleWheel = (e: WheelEvent<HTMLElement>) => {

    const container = e.currentTarget;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    

    const scaleFactor = e.deltaY < 0 ? zoomSensitivity : -1 * zoomSensitivity;
    const newScale = Math.max(minScale, Math.min(maxScale, scale + scaleFactor));

    const containerCenterX = containerRect.width / 2;
    const containerCenterY = containerRect.height / 2;
    const mouseXFromCenter = e.clientX - containerRect.left - containerCenterX;
    const mouseYFromCenter = e.clientY - containerRect.top - containerCenterY;

    // zoom toward pointer math, relative to a centered transform origin
    const ratio = newScale / scale;
    const newX = mouseXFromCenter - (mouseXFromCenter - position.x) * ratio;
    const newY = mouseYFromCenter - (mouseYFromCenter - position.y) * ratio;

    setScale(newScale);
    setPosition({ x: newX, y: newY });
  };

  // start pointer capture
  const handlePointerDown = (e: PointerEvent<HTMLElement>) => {
    
    setIsDragging(true);
    dragStart.current = { x: e.clientX - position.x, y: e.clientY - position.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  // capturing pointer
  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    if (!isDragging) return;
    
    const newX = e.clientX - dragStart.current.x;
    const newY = e.clientY - dragStart.current.y;
    
    setPosition({ x: newX, y: newY });
  };

  // release pointer capture
  const handlePointerUp = (e: PointerEvent<HTMLElement>) => {
    setIsDragging(false);
    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
  };

  // reset to center
  const reset = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  // zoom towards container center (for keyboard and button zoom)
  const zoom = useCallback((direction : number) => {
    const scaleFactor = direction < 0 ? zoomSensitivity : -1 * zoomSensitivity;
    const newScale = Math.max(minScale, Math.min(maxScale, scale + scaleFactor));

    const ratio = newScale / scale;
    const newX = position.x * ratio;
    const newY = position.y * ratio;

    setScale(newScale);
    setPosition({ x: newX, y: newY });
  }, [scale]);
  
  // sets position for focusing on a single annotation
  const focus = useCallback((x: number, y: number) => {
    setPosition({ x, y });
  }, []);

  return {
    scale,
    reset,
    zoom,
    focus,
    bind: {
      onWheel: handleWheel,
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
    },
    bindStyle: {
      cursor: isDragging ? "grabbing" : "grab"
    },
    canvasStyle: {
      transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`
      
    },
  };
};