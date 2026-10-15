import { useEffect, useState } from "react";
import type { Frame, Sequence } from "~/types/sequence";
import { useCanvas } from "./useCanvas";

import { API_URL } from "~/config/api";

interface ViewerProps {
  frame: Frame | null;
  placingAnnotation: boolean;
  onPlaceAnnotation: (placeX: number, placeY: number) => void;
}
// use this once Timeline is implemented

export function Viewer({frame, placingAnnotation, onPlaceAnnotation} : ViewerProps) {
  const [isLoaded, setLoaded] = useState<Boolean | null>(false);
  // Pan and Zoom Hook
  const { reset, bind, bindStyle, canvasStyle } = useCanvas();


  ///// Move some to Timeline component when implementing it vvv
  // (these are frame select controls)
  // const [frameIndex, setFrameIndex] = useState(0);

  // const incrementFrame = (increment: number) => {
  //   setFrameIndex((i) => {
  //     const nextIndex = i + increment;

  //     if (nextIndex < 0 || nextIndex >= sequence.frames.length) {
  //       return i;
  //     }

  //     return nextIndex;
  //   });
  // };

  
  // // Arrow Key Control
  // useEffect(() => {
  //   const handleKeyDown = (event: KeyboardEvent) => {
  //     if (event.key === "ArrowLeft") {
  //       incrementFrame(-1);
  //     }

  //     if (event.key === "ArrowRight") {
  //       incrementFrame(1);
  //     }
  //   };

  //   window.addEventListener("keydown", handleKeyDown);

  //   return () => {
  //     window.removeEventListener("keydown", handleKeyDown);
  //   };
  // }, [sequence.frames.length]);


  // Resets frame index when sequence changes, based on its sequence_id
  // useEffect(() => {
  //   setFrameIndex(0);
  //   setFrame(sequence.frames[frameIndex]);
  //   setLoaded(false);
  // }, [sequence?.sequence_id]);

  useEffect(() => {
    setLoaded(false);
  }, [frame]);

  ////// Move some to Timeline component when implementing it ^^^

  return (
    <div className="flex flex-col flex-1 justify-start gap-1 p-4 pb-0 w-full min-h-0">
      <p className="mb-1 font-medium text-white shrink-0">
        Sequence: {/* sequence.sequence_id */}
      </p>
      {frame && isLoaded !== null ? 
      <div className="flex bg-[#141418] border border-[#282830] border-solid rounded-md w-full min-h-0 object-center object-contain overflow-clip touch-none select-none" style={bindStyle}
      {...bind}
      >
        <div style={canvasStyle} className="w-full h-full">
          <img
          src={`${API_URL}${frame.image.url}`}
          alt={String(frame.flight_date)}
          draggable={false}
          className="w-full h-full object-center object-contain"
          style={{filter: isLoaded ? "blur(0px)" : "blur(10px)"}}
          onLoad={() => setLoaded(true)}
          onError={(e) => {setLoaded(null); e.currentTarget.style.display = 'none';}}
          />
        </div>
      </div> :
      <div className="flex justify-center items-center h-full">
        <p className="text-[#626272] text-[16px]">
          {isLoaded === null && frame !== null ? "Error loading image from: " + frame.image.url  : "No sequence selected"}
        </p>
      </div>
      }
      {/* <div className="flex items-center gap-4 shrink-0">
        <button
          disabled={frameIndex === 0}
          onClick={() => incrementFrame(-1)}
        >
          Previous
        </button>

        <span className="text-white">
          {frame ? String(frame.flight_date) : "N/A"} ({frameIndex + 1}/{sequence.frames.length})
        </span>

        <button
          disabled={frameIndex === sequence.frames.length - 1}
          onClick={() => incrementFrame(1)}
        >
          Next
        </button>
        <button
          onClick={reset}
          className="ml-auto"
        >
          Reset View
        </button>
      </div> */}
    </div>
  );
}
