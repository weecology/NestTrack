import { useEffect, useMemo, useRef, useState } from "react";
import type { Annotation, Prediction } from "~/types/sequence";
import { useCanvas } from "../../hooks/useCanvas";

import { API_URL } from "~/config/api";
import { useAnnotations, useSequence, useTimeline, useViewer } from "./annotate-contexts";
import { useBox } from "~/hooks/useBox";
import { CANVAS_EDIT_THRESHOLD } from "~/config/canvas";


export function Viewer() {
  // Context hooks
  const { selectedSequence, holdControl } = useSequence();
  const { activeFrame } = useTimeline();
  const { viewerMode, focusLocation } = useViewer();
  const { 
    activeAnnotations, selectedAnnotationSet, clickAnnotation,
    activePredictions, selectedPredictionSet, clickPrediction,
    clickLatest
  } = useAnnotations();


  const frame = selectedSequence?.frames ? selectedSequence.frames[activeFrame] : null;



  const [canvasScale, setCanvasScale] = useState<number>(1);
  const [canvasPosition, setCanvasPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const [shouldAnimate, setShouldAnimate] = useState(false);
  const borderWidth = Math.min(Math.max(5 / canvasScale, 3), 5);

  const [moveTransform, setMoveTransform] = useState<{ x: number; y: number } | null>(null);
  const [resizeTransform, setResizeTransform] = useState<{ x: number; y: number } | null>(null);

  


  const { center, translateBox, setImageSize, setContainerSize, containerRef, applyTransform } = useBox({canvasScale, canvasPosition, moveTransform, resizeTransform});
  const boxCallbacks = useRef(new Map<string, () => void>());

  const { 
    reset, zoom, focus: focusCanvas, 
    bind: drag, bindStyle: dragStyle, 
    canvasStyle
  } = useCanvas({canvasScale, setCanvasScale, canvasPosition, setCanvasPosition, setShouldAnimate, boxCallbacks, setMoveTransform, setResizeTransform, applyTransform });


  // Save states for blurring and UI displaying when flipping
  const [imageState, setImageState] = useState<{url: string | null; status: boolean | null;}>({url: null, status: false,});

  const lastImageLoaded = useRef(false);
  const currentUrlRef = useRef<string | null>(null);

  const imageUrl = frame ? `${API_URL}${frame.image.url}` : null;
  currentUrlRef.current = imageUrl;
  const imageStatus = imageState.url === imageUrl ? imageState.status : false;
  const showUI = imageStatus === true || (imageStatus === false && lastImageLoaded.current);


  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      setContainerSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, [selectedSequence?.sequence_id]);

  // Keyboard listener for up and down arrow key zooming
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {

      if (event.key === "ArrowUp") {
        setShouldAnimate(true);
        event.preventDefault();
        zoom(-1);
      }
      if (event.key === "ArrowDown") {
        setShouldAnimate(true);
        event.preventDefault();
        zoom(1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [zoom]);



  // Focuses the canvas to the center based on percentage image coordinates
  useEffect(() => {
    if (!focusLocation) return;

    const coords = center(focusLocation);

    focusCanvas(coords.focusX, coords.focusY);
    setShouldAnimate(true);

  }, [focusLocation, focusCanvas]);



  return (
    <div className="flex flex-col flex-1 justify-start gap-1 w-full h-full min-h-0 main-window">
      {frame && imageUrl && imageStatus !== null ?
        <div className="relative w-full h-full min-h-0 overflow-clip">
          <div className="flex w-full h-full min-h-0 object-center object-contain overflow-clip"
            style={showUI && viewerMode === "edit" ? dragStyle : {}} 
            {...(viewerMode === "edit" ? drag : {})}
          >
            <div 
              className="w-full h-full"
              style={{transition: shouldAnimate ? "transform 0.2s ease-out" : "none", ...canvasStyle}} 
              ref={containerRef} 
              onTransitionEnd={() => setShouldAnimate(false)}>
              <img
                src={imageUrl}
                draggable={false}
                className="w-full h-full object-center object-contain"
                style={{filter: imageStatus ? "none" : "blur(10px)", display: showUI ? "" : "none"}}
                onLoad={(event) => {
                  if (currentUrlRef.current !== imageUrl) return;

                  lastImageLoaded.current = true;

                  setImageState({
                    url: imageUrl,
                    status: true,
                  });

                  setImageSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  });
                }}
                onError={() => {
                  if (currentUrlRef.current !== imageUrl) return;

                  lastImageLoaded.current = false;

                  setImageState({
                    url: imageUrl,
                    status: null,
                  });
                }}
              />
            </div>


            {imageStatus && activePredictions.map((prediction: Prediction) => {
              const { x, y, width, height } = prediction.box_pct;
              const selected = selectedPredictionSet.has(prediction);

              return (
                <div
                  key={prediction.prediction_id}
                  data-box-id={prediction.prediction_id}
                  className="absolute cursor-pointer"
                  style={{
                    ...translateBox(x, y, width, height, selected),
                    transition: shouldAnimate ? "0.2s ease-out" : "none",
                    borderWidth: borderWidth,
                    borderColor: selected ? (borderWidth < 4 ? "rgba(99, 102, 241, 0.8)" : "#6366f1") : (borderWidth < 4 ? "rgba(239, 68, 68, 0.8)" : "#ef4444"),
                  }}
                  title={`${prediction.prediction_id} ${prediction.label} (${(prediction.score * 100).toFixed(1)}%)`}
                  ref={(el) => {
                    if (el) {
                      boxCallbacks.current.set(prediction.prediction_id, () => {
                        if (holdControl.current) clickPrediction(prediction);
                        else clickPrediction(prediction, true);
                        clickLatest.current = prediction;
                      });
                    } 
                    else boxCallbacks.current.delete(prediction.prediction_id);
                  }}
                >
                  {selected && canvasScale > CANVAS_EDIT_THRESHOLD && 
                  <div className="move edit-handle rounded-full cursor-move -top-2 -left-2"/>
                  }
                  {selected && canvasScale > CANVAS_EDIT_THRESHOLD && selectedAnnotationSet.size + selectedPredictionSet.size === 1 && 
                  <div className="resize edit-handle cursor-nwse-resize -bottom-2 -right-2"/>
                  } 
                </div>
              );
            })}


            {imageStatus && activeAnnotations.filter((annotation : Annotation) => annotation.action !== "rejected").map((annotation : Annotation) => {
                const { x, y, width, height } = annotation.box_pct;
                const selected = selectedAnnotationSet.has(annotation);

                return (
                  <div
                  key={annotation.annotation_id}
                  data-box-id={annotation.annotation_id}
                  className="absolute cursor-pointer"
                  style={{
                    ...translateBox(x, y, width, height, selected),
                    transition: shouldAnimate ? "0.2s ease-out" : "none",
                    borderWidth: borderWidth,
                    borderColor: selected ? (borderWidth < 4 ? "rgba(99, 102, 241, 0.8)" : "#6366f1") : (borderWidth < 4 ? "rgba(239, 68, 68, 0.8)" : "#ef4444"),
                  }}
                  title={`${annotation.annotation_id} ${annotation.label} ${annotation.note}`}
                  ref={(el) => {
                    if (el) {
                      boxCallbacks.current.set(annotation.annotation_id, () => {
                        if (holdControl.current) clickAnnotation(annotation);
                        else clickAnnotation(annotation, true);
                        clickLatest.current = annotation;
                      });
                    } 
                    else boxCallbacks.current.delete(annotation.annotation_id);
                  }}
                >
                  {selected && canvasScale > CANVAS_EDIT_THRESHOLD && 
                  <div className="move edit-handle rounded-full cursor-move -top-2 -left-2"/>
                  }
                  {selected && canvasScale > CANVAS_EDIT_THRESHOLD && selectedAnnotationSet.size + selectedPredictionSet.size === 1 && 
                  <div className="resize edit-handle cursor-nwse-resize -bottom-2 -right-2"/>
                  } 
                </div>
                );
              })}
          </div>



          
          {showUI &&
          <div className="right-3 bottom-3 absolute flex flex-col gap-1.5">
            <div className="flex flex-col gap-1.5 bg-[#141418] p-1 border border-[#282830] border-solid rounded-lg">
              <button
                className="flex flex-col justify-center items-center bg-[#1c1c22] hover:bg-[#26262e] border border-[#282830] border-solid rounded-md size-8 transition-colors shrink-0"
                onClick={() => zoom(-1)}
              >
                <p className="font-['Inter:Bold'] font-bold text-[#f1f1f4] text-[20px]">+</p>
              </button>
              <button
                className="flex flex-col justify-center items-center bg-[#1c1c22] hover:bg-[#26262e] border border-[#282830] border-solid rounded-md size-8 transition-colors shrink-0"
                onClick={() => zoom(1)}
              >
                <p className="font-['Inter:Bold'] font-bold text-[#f1f1f4] text-[20px]">-</p>
              </button>
            </div>
            <div className="flex flex-col gap-1.5 bg-[#141418] p-1 border border-[#282830] border-solid rounded-lg">
              <button
                className="flex flex-col justify-center items-center bg-[#1c1c22] hover:bg-[#26262e] border border-[#282830] border-solid rounded-md size-8 transition-colors shrink-0"
                onClick={reset}
              >
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path
                    d="M10 4.5
                    A5.5 5.5 0 1 1 10 15.5
                    A5.5 5.5 0 1 1 10 4.5
                    M10 1.5V7
                    M10 13V18.5
                    M1.5 10H7
                    M13 10H18.5"
                    stroke="#f1f1f4"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          </div>}
        </div>
      :
      <div className="flex justify-center items-center h-full">
        <p className="p-4 text-[#626272] text-[16px]">
          {imageUrl
            ? `Error loading image from: ${frame?.image.url}`
            : "No sequence selected"}
        </p>
      </div>
      }
    </div>
  );
}
