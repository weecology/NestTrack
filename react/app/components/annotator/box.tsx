import type { Annotation, Prediction } from "~/types/sequence";
import { useSequence } from "./contexts/useSequence";
import { useAnnotations } from "./contexts/useAnnotations";
import { useViewer } from "./contexts/useViewer";
import { CANVAS_EDIT_THRESHOLD } from "~/config/settings";
import { useCallback } from "react";

interface BoxProps {
  source: Annotation | Prediction;
  boxCallbacks: React.RefObject<Map<string, () => void>>;
  canvasScale: number;
  shouldAnimate: boolean;
  translateBox: (box_pct: {x: number; y: number; width: number; height: number;}, edit: boolean) => {
    left: number;
    top: number;
    width: number;
    height: number;
  }
};


export function Box ( { source, boxCallbacks, translateBox, canvasScale, shouldAnimate} : BoxProps) {
  const { selectedPredictionSet, selectedAnnotationSet, clickBox, clickLatest } = useAnnotations();
  const { viewerMode } = useViewer();
  const { holdControl } = useSequence();

  const borderWidth = Math.min(Math.max(5 / canvasScale, 3), 5);
  const showEdit = canvasScale > CANVAS_EDIT_THRESHOLD && viewerMode === "edit";


  const isAnnotation = source.type === "annotation";
  const selected = isAnnotation
  ? selectedAnnotationSet.has(source.annotation_id)
  : selectedPredictionSet.has(source.prediction_id);


  const id = isAnnotation ? source.annotation_id : source.prediction_id;

  const label = isAnnotation ? `${source.annotation_id} ${source.label} ${source.note}` : 
    `${source.prediction_id} ${source.label} (${(source.score * 100).toFixed(1)}%)`

  const handleRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) {
      boxCallbacks.current.delete(id);
      return;
    }

    boxCallbacks.current.set(id, () => {
      if (holdControl.current) {
        clickBox(source, false);
      } else {
        clickBox(source);
      }

      clickLatest.current = source;
    });
  }, [id, source, boxCallbacks, holdControl, clickBox, clickLatest]);

  return (
    <div
      data-box-id={id}
      className="absolute"
      style={{
        ...translateBox(source.box_pct, selected && isAnnotation),
        transition: shouldAnimate ? "0.2s ease-out" : "none",
        borderWidth: borderWidth,
        borderColor: selected ? (borderWidth < 4 ? "rgba(99, 102, 241, 0.8)" : "#6366f1") : 
          (isAnnotation? (borderWidth < 4 ? "rgba(224, 20, 197, 0.8)" : "#e014c5"): 
          (borderWidth < 4 ? "rgba(239, 68, 68, 0.8)" : "#ef4444")),
        cursor: viewerMode === "edit" ? "pointer" : "",
      }}
      title={label}
      ref={handleRef}
    >
      {selected && showEdit && isAnnotation &&
      <div className="move edit-handle rounded-full cursor-move -top-2 -left-2"/>
      }
      {selected && showEdit && isAnnotation && selectedAnnotationSet.size + selectedPredictionSet.size === 1 && 
      <div className="resize edit-handle cursor-nwse-resize -bottom-2 -right-2"/>
      } 
    </div>
  );


}