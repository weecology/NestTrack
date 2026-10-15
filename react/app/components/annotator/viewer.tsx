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
  const { reset, bind, bindStyle, canvasStyle } = useCanvas();
  


  return (
    <div className="flex flex-col flex-1 justify-start gap-1 p-4 pt-0 pb-0 w-full min-h-0">
      <div className="bg-[#141418] border border-[#282830] border-solid rounded-md w-full h-full min-h-0">
      {frame && imageUrl && !hasError? 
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
      :
      <div className="flex justify-center items-center h-full">
        <p className="text-[#626272] text-[16px]">
          {/* {loadedSrc === null && frame !== null ? "Error loading image from: " + frame.image.url : "No sequence selected"} */}
          {hasError ? `Error loading image from: ${frame?.image.url}` : "No sequence selected"}
        </p>
      </div>
      }
      </div> 
    </div>
  );
}
