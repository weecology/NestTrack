import { useEffect, useRef, useState } from "react";
import type { Annotation, Prediction } from "~/types/sequence";
import { useCanvas } from "../../hooks/useCanvas";

import { API_URL } from "~/config/api";
import { useAnnotations, useSequence, useTimeline, useViewer } from "./annotate-contexts";


export function Viewer() {
  // Context hooks
  const { selectedSequence } = useSequence();
  const { activeFrame } = useTimeline();
  const { focusLocation : focus } = useViewer();
  const { activeAnnotations, activePredictions } = useAnnotations();

  const frame = selectedSequence?.frames ? selectedSequence.frames[activeFrame] : null;


  // Pan and zoom hook
  const { scale: canvasScale, reset, zoom, focus: focusCanvas, bind, bindStyle, canvasStyle } = useCanvas();


  // Save states for blurring and UI displaying when flipping
  const [imageState, setImageState] = useState<{url: string | null; status: boolean | null;}>({url: null, status: false,});

  const lastImageLoaded = useRef(false);
  const currentUrlRef = useRef<string | null>(null);

  const imageUrl = frame ? `${API_URL}${frame.image.url}` : null;
  currentUrlRef.current = imageUrl;
  const imageStatus = imageState.url === imageUrl ? imageState.status : false;
  const showUI = imageStatus === true || (imageStatus === false && lastImageLoaded.current);



  // Scaling for predictions and annotations
  // to-do: make annotation display independent of canvas scale (make annotations not a child of the canvas)
  const [imageSize, setImageSize] = useState({width: 0, height: 0});
  const [containerSize, setContainerSize] = useState({width: 0, height: 0});
  const containerRef = useRef<HTMLDivElement>(null);

  const imgScale = imageSize.width > 0 && imageSize.height > 0 ? Math.min(containerSize.width / imageSize.width, containerSize.height / imageSize.height) : 0;

  const displayedWidth = imageSize.width * imgScale;
  const displayedHeight = imageSize.height * imgScale;

  const offsetX = (containerSize.width - displayedWidth) / 2;
  const offsetY = (containerSize.height - displayedHeight) / 2;

  const borderWidth = 3 / canvasScale;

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
  }, [selectedSequence]);



  // Keyboard listener for up and down arrow key zooming
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {

      if (event.key === "ArrowUp") {
        event.preventDefault();
        zoom(-1);
      }
      if (event.key === "ArrowDown") {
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
    if (!focus) return;

    const canvasX = offsetX + (focus.x / 100) * displayedWidth;
    const canvasY = offsetY + (focus.y / 100) * displayedHeight;

    const focusX = (containerSize.width / 2 - canvasX) * canvasScale;
    const focusY = (containerSize.height / 2 - canvasY) * canvasScale;

    focusCanvas(focusX, focusY);

  }, [focus, focusCanvas]);




  return (
    <div className="flex flex-col flex-1 justify-start gap-1 w-full h-full min-h-0 main-window">
      {frame && imageUrl && imageStatus !== null ?
        <div className="relative w-full h-full min-h-0">
          <div className="flex w-full h-full min-h-0 object-center object-contain overflow-clip touch-none" style={showUI ? bindStyle : {}} {...bind}>
            <div style={canvasStyle} className="w-full h-full" ref={containerRef}>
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
              {imageStatus && activePredictions.map((prediction : Prediction) => {
                const { x, y, width, height } = prediction.box_pct;
                return (
                  <div
                    key={prediction.prediction_id}
                    className="absolute border border-[#ef4444] cursor-pointer"
                    style={{
                      cursor: "pointer",
                      borderWidth: borderWidth,
                      left: offsetX + (x / 100) * displayedWidth,
                      top: offsetY + (y / 100) * displayedHeight,
                      width: (width / 100) * displayedWidth,
                      height: (height / 100) * displayedHeight,
                      opacity: borderWidth < 2.5 ? "0.8" : "1",
                    }}
                    title={`${prediction.prediction_id} ${prediction.label} (${(prediction.score * 100).toFixed(1)}%)`}
                  />
                );
              })}
              {/* Rejected boxes stay in the save but aren't drawn, since the annotator said no to them. */}
              {imageStatus && activeAnnotations.filter((annotation : Annotation) => annotation.action !== "rejected").map((annotation : Annotation) => {
                const { x, y, width, height } = annotation.box_pct;
                return (
                  <div
                    key={annotation.annotation_id}
                    className="absolute border border-[#e014c5] cursor-pointer"
                    style={{
                      borderWidth: borderWidth,
                      left: offsetX + (x / 100) * displayedWidth,
                      top: offsetY + (y / 100) * displayedHeight,
                      width: (width / 100) * displayedWidth,
                      height: (height / 100) * displayedHeight,
                      opacity: borderWidth < 2.5 ? "0.8" : "1",
                    }}
                    title={`${annotation.annotation_id} ${annotation.note}`}
                  />
                );
              })}
            </div>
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
