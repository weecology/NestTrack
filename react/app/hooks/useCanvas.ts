import { useState, useRef, type WheelEvent, type PointerEvent, useCallback } from "react";
import { useAnnotations } from "~/components/annotator/annotate-contexts";
import { CANVAS_ZOOM } from "~/config/canvas";
import type { Annotation, Prediction } from "~/types/sequence";

interface CanvasProps {
  canvasScale : number;
  setCanvasScale : React.Dispatch<React.SetStateAction<number>>;

  canvasPosition : { x: number; y: number };
  setCanvasPosition : React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;

  boxCallbacks?: React.RefObject<Map<string, () => void>>;
  setShouldAnimate: React.Dispatch<React.SetStateAction<boolean>>;
  setMoveTransform: React.Dispatch<React.SetStateAction<{ x: number, y: number } | null>>
  setResizeTransform: React.Dispatch<React.SetStateAction<{ x: number, y: number } | null>>
  applyTransform: (box : Prediction | Annotation) => {x: number; y: number; width: number; height: number;}
}

export const useCanvas = (canvasProps: CanvasProps) => {

  const { selectedAnnotations, selectedPredictions } = useAnnotations();

  const { minScale, maxScale, zoomSensitivity } = CANVAS_ZOOM;

  const { 
    canvasScale, setCanvasScale, 
    canvasPosition, setCanvasPosition,

    boxCallbacks, 

    setShouldAnimate, 

    setMoveTransform, setResizeTransform, 
    applyTransform, 
  } = canvasProps;


  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isMoving, setIsMoving] = useState<boolean>(false);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  

  const dragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const editStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });


  // scroll wheel zoom
  const handleWheel = (e: WheelEvent<HTMLElement>) => {
    setShouldAnimate(false);
    const container = e.currentTarget;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    

    const scaleFactor = e.deltaY < 0 ? zoomSensitivity : -1 * zoomSensitivity;
    const newScale = Math.max(minScale, Math.min(maxScale, canvasScale + scaleFactor));

    const containerCenterX = containerRect.width / 2;
    const containerCenterY = containerRect.height / 2;
    const mouseXFromCenter = e.clientX - containerRect.left - containerCenterX;
    const mouseYFromCenter = e.clientY - containerRect.top - containerCenterY;

    const ratio = newScale / canvasScale;
    const newX = mouseXFromCenter - (mouseXFromCenter - canvasPosition.x) * ratio;
    const newY = mouseYFromCenter - (mouseYFromCenter - canvasPosition.y) * ratio;

    setCanvasScale(newScale);
    setCanvasPosition({ x: newX, y: newY });
  };


  // start pointer capture
  const handlePointerDown = (e: PointerEvent<HTMLElement>) => {
    setShouldAnimate(false);

    const target = document.elementFromPoint(e.clientX, e.clientY);

    if (target?.closest(".resize")) setIsResizing(true);
    else if (target?.closest(".move")) setIsMoving(true);
    else setIsDragging(true);


    dragStart.current = { x: e.clientX - canvasPosition.x, y: e.clientY - canvasPosition.y };
    editStart.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };


  // capturing pointer
  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    if (!isDragging && !isMoving && !isResizing) return;

    
    if (isDragging){
      const newX = e.clientX - dragStart.current.x;
      const newY = e.clientY - dragStart.current.y;
      setCanvasPosition({ x: newX, y: newY });
      return;
    }

    const newX = e.clientX - editStart.current.x;
    const newY = e.clientY - editStart.current.y;
    if (isMoving) setMoveTransform({ x: newX, y: newY });
    else if (isResizing) setResizeTransform({ x: newX, y: newY });
  };


  // release pointer capture
  const handlePointerUp = (e: PointerEvent<HTMLElement>) => {
    if (!isDragging && !isMoving && !isResizing) return;

    if (isMoving || isResizing){
      for (const pred of selectedPredictions){
        pred.box_pct = applyTransform(pred);
      }
      for (const ann of selectedAnnotations){
        ann.box_pct = applyTransform(ann);
      }
      setMoveTransform(null);
      setResizeTransform(null);
    }

    if (!isMoving && !isResizing){
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const box = target?.closest("[data-box-id]");
      const boxId = (box as HTMLElement | null)?.dataset.boxId;

      if (boxId && boxCallbacks) {
        boxCallbacks.current.get(boxId)?.();
      }
    }

    setIsDragging(false);
    setIsMoving(false);
    setIsResizing(false);

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };


  // reset to center
  const reset = () => {
    setShouldAnimate(true);
    setCanvasScale(1);
    setCanvasPosition({ x: 0, y: 0 });
  };

  // zoom towards container center (for keyboard and button zoom)
  const zoom = (direction : number) => {
    const scaleFactor = direction < 0 ? zoomSensitivity : -1 * zoomSensitivity;
    const newScale = Math.max(minScale, Math.min(maxScale, canvasScale + scaleFactor));

    const ratio = newScale / canvasScale;
    const newX = canvasPosition.x * ratio;
    const newY = canvasPosition.y * ratio;

    setCanvasScale(newScale);
    setCanvasPosition({ x: newX, y: newY });
  }
  
  // sets position for focusing on a single annotation
  const focus = useCallback((x: number, y: number) => {
    setCanvasPosition({ x, y });
  }, []);

  return {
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
      transform: `translate(${canvasPosition.x}px, ${canvasPosition.y}px) scale(${canvasScale})`,
    },
  };
};