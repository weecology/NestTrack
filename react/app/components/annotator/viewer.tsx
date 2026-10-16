import { useEffect, useState } from "react";
import type { Frame, Sequence } from "~/types/sequence";
import { useCanvas } from "./useCanvas";

import { API_URL } from "~/config/api";

interface ViewerProps {
  frame: Frame | null;
  placingAnnotation: boolean;
  onPlaceAnnotation: (placeX: number, placeY: number) => void;
}


export function Viewer({frame, placingAnnotation, onPlaceAnnotation} : ViewerProps) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [errorUrl, setErrorUrl] = useState<string | null>(null);

  const imageUrl = frame? `${API_URL}${frame.image.url}` : null;

  const isLoaded = imageUrl !== null && loadedUrl === imageUrl;
  const hasError = imageUrl !== null && errorUrl === imageUrl;

  // Pan and Zoom Hook
  const { reset, zoom, bind, bindStyle, canvasStyle } = useCanvas();
  


  return (
    <div className="flex flex-col flex-1 justify-start gap-1 bg-[#141418] border border-[#282830] border-solid rounded-lg w-full h-full min-h-0">
      {frame && imageUrl && !hasError? 
        <div className="relative w-full h-full min-h-0">
          <div className="flex w-full h-full min-h-0 object-center object-contain overflow-clip touch-none select-none" style={bindStyle} {...bind}>
            <div style={canvasStyle} className="w-full h-full">
              <img
              src={imageUrl}
              alt={String(frame.flight_date)}
              draggable={false}
              className="w-full h-full object-center object-contain"
              style={{filter: isLoaded ? "" : "blur(10px)"}}
              onLoad={() => setLoadedUrl(imageUrl)}
              onError={() => setErrorUrl(imageUrl)}
              />
            </div>
          </div>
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
          </div>
        </div>
      :
      <div className="flex justify-center items-center h-full">
        <p className="p-4 text-[#626272] text-[16px]">
          {hasError ? `Error loading image from: ${frame?.image.url}` : "No sequence selected"}
        </p>
      </div>
      }
    </div>
  );
}
