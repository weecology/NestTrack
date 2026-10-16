import { useEffect, useRef, useState } from "react";
import type { Annotation, Frame, Prediction, Sequence } from "~/types/sequence";
import { useCanvas } from "./useCanvas";

import { API_URL } from "~/config/api";

interface ViewerProps {
  frame: Frame | null;
  sequenceId : string;
  placingAnnotation: boolean;
  onPlaceAnnotation: (placeX: number, placeY: number) => void;
}


export function Viewer({frame, sequenceId, placingAnnotation, onPlaceAnnotation} : ViewerProps) {
  const [imageState, setImageState] = useState<{
  url: string | null;
  status: boolean | null;
  }>({
    url: null,
    status: false,
  });

  const lastImageLoaded = useRef(false);
  const currentUrlRef = useRef<string | null>(null);

  const imageUrl = frame ? `${API_URL}${frame.image.url}` : null;

  // Track the URL being rendered, so stale events can't update the state.
  currentUrlRef.current = imageUrl;

  // A new URL immediately gets a loading status, without an effect.
  const imageStatus =
    imageState.url === imageUrl ? imageState.status : false;

  const showUI =
    imageStatus === true ||
    (imageStatus === false && lastImageLoaded.current);


  const [imageSize, setImageSize] = useState({width: 0, height: 0});

  const [containerSize, setContainerSize] = useState({width: 0, height: 0});
  const containerRef = useRef<HTMLDivElement>(null);


  // Pan and Zoom Hook
  const { reset, zoom, bind, bindStyle, canvasStyle } = useCanvas();

  const scale =
  imageSize.width > 0 && imageSize.height > 0
    ? Math.min(
        containerSize.width / imageSize.width,
        containerSize.height / imageSize.height
      )
    : 0;

  const displayedWidth = imageSize.width * scale;
  const displayedHeight = imageSize.height * scale;

  const offsetX = (containerSize.width - displayedWidth) / 2;
  const offsetY = (containerSize.height - displayedHeight) / 2;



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
  

  return (
    <div className="flex flex-col flex-1 justify-start gap-1 bg-[#141418] border border-[#282830] border-solid rounded-lg w-full h-full min-h-0">
      {frame && imageUrl && imageStatus !== null ?
        <div className="relative w-full h-full min-h-0">
          <div className="flex w-full h-full min-h-0 object-center object-contain overflow-clip touch-none select-none" style={showUI ? bindStyle : {}} {...bind}>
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
              {imageStatus && frame.predictions && frame.predictions.map((prediction : Prediction) => {
                const { x, y, width, height } = prediction.box_pct;
                return (
                  <div
                    key={prediction.prediction_id}
                    className="absolute border-3 border-red-500"
                    style={{
                      left: offsetX + (x / 100) * displayedWidth,
                      top: offsetY + (y / 100) * displayedHeight,
                      width: (width / 100) * displayedWidth,
                      height: (height / 100) * displayedHeight,
                    }}
                    title={`${prediction.label} (${(prediction.score * 100).toFixed(1)}%)`}
                  />
                );
              })}
              {imageStatus && frame.annotations && frame.annotations.map((annotation : Annotation) => {
                const { x, y, width, height } = annotation.box_pct;
                return (
                  <div
                    key={annotation.annotation_id}
                    className="absolute border-3 border-red-500"
                    style={{
                      left: offsetX + (x / 100) * displayedWidth,
                      top: offsetY + (y / 100) * displayedHeight,
                      width: (width / 100) * displayedWidth,
                      height: (height / 100) * displayedHeight,
                    }}
                    title={`${annotation.note}`}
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
