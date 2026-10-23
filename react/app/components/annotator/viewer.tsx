import { useEffect, useRef, useState } from "react";
import type { Annotation, Frame, Prediction, Sequence } from "~/types/sequence";
import { useCanvas } from "./useCanvas";
import { padBox } from "~/utils/boxes";

import { API_URL } from "~/config/api";

// The model's boxes are tight and can cut off a wing or a tail, so we grow
// each one by 30% of its size on every side when we draw it.
const MODEL_BOX_PAD = 0.3;

// Box styling follows Label Studio, which the lab uses every day. A model box
// nobody has reviewed yet is a dashed outline with no fill, the "ghost" the
// lab asked for. Once a person accepts it, or draws one, the box is a thin
// solid outline with a light fill, colored by its label rather than by who
// made it. Bird is Label Studio's default label green.
const MODEL_BOX_STYLE = "border-dashed border-[#f59e0b]";
const LABEL_STYLE: Record<Annotation["label"], string> = {
  bird: "border-[#36b37e] bg-[#36b37e]/20",
  nest: "border-[#3b82f6] bg-[#3b82f6]/20",
};

// Outline widths in screen pixels. The boxes sit inside the zoomed layer, so
// we divide by the zoom when drawing them. That keeps a line the same
// thickness on screen however far in or out you are, the way Label Studio
// does it, while the box itself still grows and shrinks with the image.
const MODEL_BOX_STROKE = 2;
const SAVED_BOX_STROKE = 2;

interface ViewerProps {
  frame: Frame | null;
  sequenceId : string;
  placingAnnotation: boolean;
  onPlaceAnnotation: (placeX: number, placeY: number) => void;
}


export function Viewer({frame, sequenceId, placingAnnotation, onPlaceAnnotation} : ViewerProps) {
  // Pan and zoom hook
  const { scale, reset, zoom, bind, bindStyle, canvasStyle } = useCanvas();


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

  // Model boxes a person already said yes or no to. Same as Label Studio, the
  // ghost goes away once it's been reviewed, and the saved box takes its place.
  const reviewed = new Set((frame?.annotations ?? []).map((annotation : Annotation) => annotation.from_prediction));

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
  }, [sequenceId, frame]);



  // Keyboard listener for up and down arrow key zooming
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      if (event.key === "ArrowUp") {
        zoom(-1);
      }
      if (event.key === "ArrowDown") {
        zoom(1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [zoom]);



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
              {imageStatus && frame.predictions && frame.predictions.filter((prediction : Prediction) => !reviewed.has(prediction.prediction_id)).map((prediction : Prediction) => {
                const { x, y, width, height } = padBox(prediction.box_pct, MODEL_BOX_PAD);
                return (
                  <div
                    key={prediction.prediction_id}
                    className={`absolute ${MODEL_BOX_STYLE} cursor-pointer`}
                    style={{
                      borderWidth: MODEL_BOX_STROKE / scale,
                      left: offsetX + (x / 100) * displayedWidth,
                      top: offsetY + (y / 100) * displayedHeight,
                      width: (width / 100) * displayedWidth,
                      height: (height / 100) * displayedHeight,
                    }}
                    title={`${prediction.label} (${(prediction.score * 100).toFixed(1)}%)`}
                  />
                );
              })}
              {imageStatus && frame.annotations && frame.annotations.filter((annotation : Annotation) => annotation.action !== "rejected").map((annotation : Annotation) => {
                const { x, y, width, height } = annotation.box_pct;
                return (
                  <div
                    key={annotation.annotation_id}
                    className={`absolute ${LABEL_STYLE[annotation.label]} cursor-pointer`}
                    style={{
                      borderWidth: SAVED_BOX_STROKE / scale,
                      left: offsetX + (x / 100) * displayedWidth,
                      top: offsetY + (y / 100) * displayedHeight,
                      width: (width / 100) * displayedWidth,
                      height: (height / 100) * displayedHeight,
                    }}
                    title={annotation.note ? `${annotation.label}: ${annotation.note}` : annotation.label}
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
