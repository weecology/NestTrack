
import { useRef, useCallback, useEffect, type WheelEvent, type PointerEvent } from "react";

import { useAnnotations } from "~/components/annotator/contexts/useAnnotations";
import { useSequence } from "~/components/annotator/contexts/useSequence";
import { useViewer } from "~/components/annotator/contexts/useViewer";

import { CANVAS_ZOOM } from "~/config/settings";
import { newAnnId } from "~/services/annIds";

import { clampBox, intersects } from "~/services/canvasGeometry";

import type { Annotation, Prediction } from "~/types/sequence";
import { flushSync } from "react-dom";

interface Point {
  x: number;
  y: number;
}

type EditType = "select" | "add" | "move" | "resize" | null;

interface Interaction {
  type: "pan" | "select" | "add" | "move" | "resize";
  start: Point;
  previewStart?: Point;
  origin?: Point;
  boxId?: string;
}

interface CanvasProps {
  boxCallbacks?: React.RefObject<Map<string, () => void>>;

  applyTransform: (
    box: Prediction | Annotation,
    transform: Point,
    type: "move" | "resize"
  ) => Prediction | Annotation;

  // Called when a move or resize is completed.
  onTransformComplete?: (
    annotations: Annotation[],
    predictions: Prediction[]
  ) => void;

  setShouldAnimate: React.Dispatch<React.SetStateAction<boolean>>;

  canvasScale: number;
  setCanvasScale: React.Dispatch<React.SetStateAction<number>>;

  canvasPosition: Point;
  setCanvasPosition: React.Dispatch<React.SetStateAction<Point>>;

  editTransform: Point | null;
  setEditTransform: React.Dispatch<React.SetStateAction<Point | null>>;

  editType: EditType;
  setEditType: React.Dispatch<React.SetStateAction<EditType>>;

  screenToImagePercent: (
    x: number,
    y: number
  ) => Point | null;
}

export const useCanvas = ({
  boxCallbacks,
  applyTransform,
  onTransformComplete,
  setShouldAnimate,
  canvasScale,
  setCanvasScale,
  canvasPosition,
  setCanvasPosition,
  setEditTransform,
  setEditType,
  screenToImagePercent,
}: CanvasProps) => {

  const { addAnnotations, updateAnnotations, activeFrame, selectedSequence } = useSequence();

  const { viewerMode, setViewerMode } = useViewer();

  const { selectedAnnotations, selectedPredictions, setSelectedAnnotations, setSelectedPredictions, activeAnnotations, activePredictions } = useAnnotations();

  const { minScale, maxScale, zoomSensitivity } = CANVAS_ZOOM;


  // --------------------------------------------------
  // Interaction state
  // --------------------------------------------------

  const interaction = useRef<Interaction | null>(null);

  // Latest pointer position waiting for the next animation frame.
  const pendingPointer = useRef<Point | null>(null);

  const frameRef = useRef<number | null>(null);


  // --------------------------------------------------
  // Pointer update scheduling
  // --------------------------------------------------

  const scheduleUpdate = useCallback(() => {
    if (frameRef.current !== null) return;

    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;

      const current = interaction.current;
      const pointer = pendingPointer.current;

      pendingPointer.current = null;

      if (!current || !pointer) return;

      const dx = pointer.x - current.start.x;
      const dy = pointer.y - current.start.y;

      if (current.type === "pan") {
        setCanvasPosition({
          x: current.origin!.x + dx,
          y: current.origin!.y + dy,
        });
      } else if (
        current.type === "add" ||
        current.type === "move" ||
        current.type === "resize" ||
        current.type === "select"
      ) {
        setEditTransform({ x: dx, y: dy });
      }
    });
  }, [setCanvasPosition, setEditTransform]);


  const cancelPendingUpdate = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    pendingPointer.current = null;
  }, []);


  // --------------------------------------------------
  // Interaction cleanup
  // --------------------------------------------------

  const endInteraction = useCallback(() => {
    cancelPendingUpdate();

    interaction.current = null;

    setEditTransform(null);
    setEditType(null);
  }, [cancelPendingUpdate, setEditTransform, setEditType]);


  useEffect(() => {
    return () => {
      cancelPendingUpdate();
      interaction.current = null;
    };
  }, [cancelPendingUpdate]);


  // --------------------------------------------------
  // Zoom
  // --------------------------------------------------

  const zoomAt = useCallback(
    (newScale: number, focalPoint: Point) => {
      const clampedScale = Math.max(
        minScale,
        Math.min(maxScale, newScale)
      );

      const ratio = clampedScale / canvasScale;

      const newX = focalPoint.x - (focalPoint.x - canvasPosition.x) * ratio;

      const newY = focalPoint.y - (focalPoint.y - canvasPosition.y) * ratio;

      setCanvasScale(clampedScale);

      setCanvasPosition({x: newX, y: newY});
    },
    [canvasScale, canvasPosition, minScale, maxScale, setCanvasScale, setCanvasPosition]
  );


  const handleWheel = useCallback(
    (e: WheelEvent<HTMLElement>) => {
      setShouldAnimate(false);

      const rect = e.currentTarget.getBoundingClientRect();

      const focalPoint = {
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2,
      };

      const direction = e.deltaY < 0 ? 1 : -1;

      zoomAt(
        canvasScale + direction * zoomSensitivity,
        focalPoint
      );
    },
    [canvasScale, zoomSensitivity, zoomAt, setShouldAnimate]
  );


  const zoom = useCallback(
    (direction: number) => {
      setShouldAnimate(false);

      const directionMultiplier = direction < 0 ? 1 : -1;

      zoomAt(
        canvasScale + directionMultiplier * zoomSensitivity,
        { x: 0, y: 0 }
      );
    },
    [canvasScale, zoomSensitivity, zoomAt, setShouldAnimate]
  );


  // --------------------------------------------------
  // Pointer down
  // --------------------------------------------------

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      setShouldAnimate(false);

      const target = e.target as Element;

      let currentInteraction: Interaction;

      if (viewerMode === "add") {
        const rect = e.currentTarget.getBoundingClientRect();
        currentInteraction = {
          type: "add",
          start: { x: e.clientX, y: e.clientY },
          previewStart: {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          },
        };

        setEditType("add");
        setEditTransform({ x: 0, y: 0 });
      } 
      else if (viewerMode === "select") {
        const rect = e.currentTarget.getBoundingClientRect();
        currentInteraction = {
          type: "select",
          start: { x: e.clientX, y: e.clientY },
          previewStart: {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          },
        };

        setEditType("select");
        setEditTransform({ x: 0, y: 0 });
      } 
      else if (target.closest(".resize")) {
        currentInteraction = {
          type: "resize",
          start: { x: e.clientX, y: e.clientY },
        };

        setEditType("resize");
        setEditTransform({ x: 0, y: 0 });
      } 
      else if (target.closest(".move")) {
        currentInteraction = {
          type: "move",
          start: { x: e.clientX, y: e.clientY },
        };

        setEditType("move");
        setEditTransform({ x: 0, y: 0 });
      } 
      else {
        currentInteraction = {
          type: "pan",
          start: { x: e.clientX, y: e.clientY },
          origin: { ...canvasPosition },
        };

        setEditType(null);
      }

      interaction.current = currentInteraction;

      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [
      viewerMode,
      canvasPosition,
      setShouldAnimate,
      setEditType,
      setEditTransform,
    ]
  );


  // --------------------------------------------------
  // Pointer move
  // --------------------------------------------------

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (!interaction.current) return;

      pendingPointer.current = {
        x: e.clientX,
        y: e.clientY,
      };

      scheduleUpdate();
    },
    [scheduleUpdate]
  );


  // --------------------------------------------------
  // Annotation creation
  // --------------------------------------------------

  const createAnnotation = useCallback(
    (start: Point, end: Point) => {
      if (!selectedSequence) return;

      const startCoords = screenToImagePercent(start.x, start.y);
      const endCoords = screenToImagePercent(end.x, end.y);

      if (!startCoords || !endCoords) return;

      const box = clampBox({
        x: Math.min(startCoords.x, endCoords.x),
        y: Math.min(startCoords.y, endCoords.y),
        width: Math.abs(endCoords.x - startCoords.x),
        height: Math.abs(endCoords.y - startCoords.y),
      });

      // Ignore accidental clicks or extremely small boxes.
      if (box.width < 0.05 || box.height < 0.05) return;

      const annotation: Annotation = {
        type: "annotation",
        annotation_id: newAnnId(selectedSequence, activeFrame),
        track_id: null,
        species: null,
        from_prediction: null,
        action: "accepted",
        label: "bird",
        box_pct: box,
        note: "",
      };

      addAnnotations(new Map([[activeFrame, [annotation]]]));
      setSelectedAnnotations([annotation]);
    },
    [
      selectedSequence,
      activeFrame,
      screenToImagePercent,
      addAnnotations,
    ]
  );

  const commitTransform = useCallback(
    (delta: Point, type: "move" | "resize") => {
      const updated = selectedAnnotations.map(
        ann => applyTransform(ann, delta, type) as Annotation
      );

      const updatesById = new Map(
        updated.map(ann => [
          ann.annotation_id,
          ann.box_pct
        ])
      );

      flushSync(() => {
        updateAnnotations(
          new Map([[activeFrame, selectedAnnotations]]),
          (ann: Annotation) => ({
            box_pct: updatesById.get(ann.annotation_id)!
          })
        );

        setSelectedAnnotations(updated);
      });

    },
    [
      selectedAnnotations,
      applyTransform,
      updateAnnotations,
      activeFrame
    ]
  );

  const commitSelect = useCallback(
    (start: Point, delta: Point) => {
      if (!selectedSequence) return;

      const startCoords = screenToImagePercent(start.x, start.y);
      const endCoords = screenToImagePercent(
        start.x + delta.x,
        start.y + delta.y
      );

      if (!startCoords || !endCoords) return;

      // Normalize the selection rectangle.
      const selectionBox = clampBox({
        x: Math.min(startCoords.x, endCoords.x),
        y: Math.min(startCoords.y, endCoords.y),
        width: Math.abs(endCoords.x - startCoords.x),
        height: Math.abs(endCoords.y - startCoords.y),
      });

      // Inclusive intersection: boxes touching an edge are selected.

      const frame = selectedSequence.frames[activeFrame];

      const annotations = activeAnnotations.filter(
        ann => intersects(ann.box_pct, selectionBox)
      );

      const predictions = activePredictions.filter(
        pred => intersects(pred.box_pct, selectionBox)
      );

      setSelectedAnnotations(annotations);
      setSelectedPredictions(predictions);

      if (annotations.length + predictions.length > 0) setViewerMode("edit");
    },
    [
      selectedSequence,
      activeFrame,
      screenToImagePercent,
    ]
  );

  // --------------------------------------------------
  // Pointer up
  // --------------------------------------------------

  const handlePointerUp = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const current = interaction.current;

      if (!current) return;

      // Calculate the final delta directly from pointerup.
      // Do not rely on the last scheduled React state update.
      const delta = {
        x: e.clientX - current.start.x,
        y: e.clientY - current.start.y,
      };

      switch (current.type) {
        case "pan": {
          setCanvasPosition({
            x: current.origin!.x + delta.x,
            y: current.origin!.y + delta.y,
          });

          
          const target = document.elementFromPoint(e.clientX, e.clientY);
          const box = target?.closest("[data-box-id]");
          const id = box?.getAttribute("data-box-id");

          if (id && boxCallbacks) {
            boxCallbacks.current.get(id)?.();
          }

          break;
        }

        case "select": {
          commitSelect(current.start, delta);
          break;
        }

        case "add": {
          createAnnotation(
            current.start,
            {
              x: current.start.x + delta.x,
              y: current.start.y + delta.y,
            }
          );

          break;
        }

        case "move":
        case "resize": {
          commitTransform(delta, current.type);
          break;
        }
      }

      endInteraction();

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    },
    [
      setCanvasPosition,
      boxCallbacks,
      createAnnotation,
      selectedAnnotations,
      selectedPredictions,
      applyTransform,
      onTransformComplete,
      endInteraction,
    ]
  );


  // --------------------------------------------------
  // Pointer cancellation
  // --------------------------------------------------

  const handlePointerCancel = useCallback(() => {
    endInteraction();
  }, [endInteraction]);


  // --------------------------------------------------
  // Camera controls
  // --------------------------------------------------

  const reset = useCallback(() => {
    setShouldAnimate(true);

    setCanvasScale(1);
    setCanvasPosition({ x: 0, y: 0 });
  }, [setShouldAnimate, setCanvasScale, setCanvasPosition]);


  const focus = useCallback(
    (x: number, y: number) => {
      setCanvasPosition({ x, y });
    },
    [setCanvasPosition]
  );


  // --------------------------------------------------
  // Returned bindings
  // --------------------------------------------------

  return {
    reset,
    zoom,
    focus,
    interaction,

    canvasBind: {
      onWheel: handleWheel,
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancel,
      onLostPointerCapture: handlePointerCancel,
    },

    canvasStyle: {
      cursor:
        viewerMode === "add" || viewerMode === "select" ? "crosshair"
          : interaction.current?.type === "move" ? "move"
          : interaction.current?.type === "resize" ? "nwse-resize"
          : interaction.current?.type === "pan" ? "grabbing"
          : "grab"
    },

    imageTranslate: {
      transform: `translate(${canvasPosition.x}px, ${canvasPosition.y}px) scale(${canvasScale})`,
    },
  };
};
