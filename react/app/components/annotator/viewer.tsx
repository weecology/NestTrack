import { useEffect, useMemo, useRef, useState } from "react";
import type { Annotation, Prediction } from "~/types/sequence";
import { useCanvas } from "../../hooks/useCanvas";

import { API_URL } from "~/config/api";
import { useBox } from "~/hooks/useBox";
import { Box } from "./box";
import { useAnnotations } from "./contexts/useAnnotations";
import { useSequence } from "./contexts/useSequence";
import { useViewer } from "./contexts/useViewer";
import { BOX_EDIT } from "~/config/settings";


export function Viewer() {
  const { selectedSequence, activeFrame, markViewed } = useSequence();
  const { viewerMode, focusLocation, showPredictions } = useViewer();
  const { activeAnnotations, activePredictions } = useAnnotations();
  const { editHandleScaleThreshold, borderMin, borderMax, borderScaleDirection, borderScaleFactor } = BOX_EDIT;

  // Current frame
  const frame = selectedSequence?.frames ? selectedSequence.frames[activeFrame] : null;

  
  // Canvas position and size
  const [canvasScale, setCanvasScale] = useState<number>(1);
  const [canvasPosition, setCanvasPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const container = useRef<HTMLDivElement>(null);


  // Box manipulations
  const [editTransform, setEditTransform] = useState<{ x: number; y: number } | null>(null);
  const [editType, setEditType] = useState<"resize" | "move" | "add" | "select" | null>(null)
  const boxCallbacks = useRef(new Map<string, () => void>());

  // Box properties
  const borderWidth = Math.min(
    Math.max(
      borderScaleDirection === "in" ? borderScaleFactor / canvasScale : borderScaleFactor * canvasScale, borderMin), borderMax);
  const showEdit = canvasScale > editHandleScaleThreshold && viewerMode === "edit";


  // Animation state for focusing and resetting
  const [shouldAnimate, setShouldAnimate] = useState(false);


  // Box transforms and edits
  const box = useBox({
    canvasScale, 
    canvasPosition, 
    editTransform, 
    editType,
    container
  });
  

  // Canvas handler
  const canvas = useCanvas({
    setShouldAnimate,
    canvasScale, setCanvasScale,
    canvasPosition, setCanvasPosition,
    editTransform, setEditTransform,
    editType, setEditType,
    boxCallbacks,
    screenToImagePercent: box.screenToPercent,
    applyTransform: box.applyTransform,
  });


  // Save states for blurring and UI displaying when flipping
  const [imageState, setImageState] = useState<{url: string | null; status: boolean | null;}>({url: null, status: false});

  const lastImageLoaded = useRef(false);
  const currentUrlRef = useRef<string | null>(null);

  const imageUrl = frame ? `${API_URL}${frame.image.url}` : null;
  currentUrlRef.current = imageUrl;
  const imageStatus = imageState.url === imageUrl ? imageState.status : false;
  const showUI = imageStatus === true || (imageStatus === false && lastImageLoaded.current);


  // Focuses the canvas to the center based on percentage image coordinates
  useEffect(() => {
    if (!focusLocation) return;

    const coords = box.center(focusLocation);

    canvas.focus(coords.focusX, coords.focusY);
    setShouldAnimate(true);

  }, [focusLocation, canvas.focus]);


  
  return (
    <div className="flex flex-col flex-1 justify-start gap-1 w-full h-full min-h-32 main-window">
      {frame && imageUrl && imageStatus !== null ?
        <div className="relative w-full h-full min-h-0 overflow-clip">
          <div className="flex w-full h-full min-h-0 object-center object-contain overflow-clip"
            ref={container}
            style={showUI ? canvas.canvasStyle : {}} 
            {...(showUI ? canvas.canvasBind : {})}
          >
            <div 
              className="w-full h-full"
              style={{transition: shouldAnimate ? "transform 0.2s ease-out" : "none", ...canvas.imageTranslate}} 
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

                  box.setImageSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  });

                  // The photo is on screen, so this date counts as looked at.
                  // A photo that fails to load doesn't count.
                  if (selectedSequence) markViewed(selectedSequence.sequence_id, frame.frame_index);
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


            {imageStatus && showPredictions && activePredictions.map((prediction: Prediction) => 
              (<Box 
                key={prediction.prediction_id} 
                source={prediction} 
                boxCallbacks={boxCallbacks} 
                translateBox={box.percentToScreen} 
                shouldAnimate={shouldAnimate} 
                borderWidth={borderWidth}
                showEdit={showEdit}
              />)
            )}


            {imageStatus && activeAnnotations.map((annotation : Annotation) => 
              (<Box 
                key={annotation.annotation_id} 
                source={annotation} 
                boxCallbacks={boxCallbacks} 
                translateBox={box.percentToScreen} 
                shouldAnimate={shouldAnimate} 
                borderWidth={borderWidth}
                showEdit={showEdit}
              />)
            )}


            {(editType === "add" || editType === "select") && editTransform && (
              <div
                className="absolute border-2 border-dashed border-blue-400 bg-blue-400/20 pointer-events-none"
                style={{
                  top: Math.min(
                    canvas.interaction.current!.previewStart!.y,
                    canvas.interaction.current!.previewStart!.y + editTransform.y
                  ),
                  left: Math.min(
                    canvas.interaction.current!.previewStart!.x,
                    canvas.interaction.current!.previewStart!.x + editTransform.x
                  ),
                  width: Math.abs(editTransform.x),
                  height: Math.abs(editTransform.y),
                            }}
              />
            )}
          </div>

          
          {showUI && <CanvasNavigation zoom={canvas.zoom} reset={canvas.reset}/>}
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



// Buttons fixed on bottom right for zoom and reset
function CanvasNavigation({zoom, reset}: {zoom: (direction: number) => void, reset: () => void}){
  return (
    <div className="right-3 bottom-3 absolute flex flex-col gap-1.5">
      <div className="flex flex-col gap-1.5 bg-[#141418] p-1 border border-[#282830] border-solid rounded-lg">
        <button
          className="flex flex-col justify-center items-center size-8 shrink-0 large-select-button"
          onClick={() => zoom(-1)}
        >
          <p className="font-['Inter:Bold'] font-bold text-[#f1f1f4] text-[20px]">+</p>
        </button>
        <button
          className="flex flex-col justify-center items-center size-8 shrink-0 large-select-button"
          onClick={() => zoom(1)}
        >
          <p className="font-['Inter:Bold'] font-bold text-[#f1f1f4] text-[20px]">-</p>
        </button>
      </div>
      <div className="flex flex-col gap-1.5 bg-[#141418] p-1 border border-[#282830] border-solid rounded-lg">
        <button
          className="flex flex-col justify-center items-center size-8 shrink-0 large-select-button"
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
    </div>
  )
}
