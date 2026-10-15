import { useEffect, useState, type CSSProperties } from "react";
import type { Frame, Sequence } from "~/types/sequence";
import { useCanvas } from "./useCanvas";

import { API_URL } from "~/config/api";

interface ViewerProps {
  sequence: Sequence;
}

// interface ViewerProps {
//   src: string;
//   placingAnnotation: false;
//   onPlaceAnnotation: (placeX: number, placeY: number) => void;
// }
// use this once Timeline is implemented

export function Viewer({sequence} : ViewerProps) {
  const [isLoaded, setLoaded] = useState<Boolean | null>(false);
  // Pan and Zoom Hook
  const { reset, bind, bindStyle, transformStyle } = useCanvas();


  /////// Move some to Timeline component when implementing it vvv
  // (these are frame select controls)
  const [frameIndex, setFrameIndex] = useState(0);
  const [frame, setFrame] = useState<Frame | null>(null);

  const incrementFrame = (increment: number) => {
    setFrameIndex((i) => {
      const nextIndex = i + increment;

      if (nextIndex < 0 || nextIndex >= sequence.frames.length) {
        return i;
      }

      return nextIndex;
    });
  };

  
  // Arrow Key Control
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        incrementFrame(-1);
      }

      if (event.key === "ArrowRight") {
        incrementFrame(1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [sequence.frames.length]);


  // Resets frame index when sequence changes, based on its sequence_id
  useEffect(() => {
    setFrameIndex(0);
    setFrame(sequence.frames[frameIndex]);
    setLoaded(false);
  }, [sequence?.sequence_id]);

  useEffect(() => {
    setFrame(sequence.frames[frameIndex]);
    setLoaded(false);
  }, [frameIndex]);

  ////// Move some to Timeline component when implementing it ^^^

  // To do: add a loading indicator when image is not loaded
  return (
    <div className="flex h-full flex-col justify-start p-4">
      <p className="shrink-0 text-white font-medium">
        Sequence: {sequence.sequence_id}
      </p>
      <div className="flex-1 items-start justify-start overflow-hidden py-4">
        {frame && isLoaded !== null ? 
        <div className="bg-[#141418] border-[#282830] border border-solid rounded-md h-full w-full flex object-contain object-center overflow-hidden select-none touch-none" style={bindStyle}
        {...bind}
        >
          <div style={transformStyle} className="h-full w-full">
            <img
            src={`${API_URL}${frame.image.url}`}
            alt={String(frame.flight_date)}
            draggable={false}
            className="h-full w-full object-contain object-center"
            style={{filter: isLoaded ? "blur(0px)" : "blur(10px)"}}
            onLoad={() => setLoaded(true)}
            onError={(e) => {setLoaded(null); e.currentTarget.style.display = 'none';}}
            />
          </div>
        </div> :
        <div className="flex h-full items-center justify-center">
          <p className="text-[#626272] text-[16px]">
            {isLoaded === null && frame !== null ? "Error loading image from: " + frame.image.url  : "No sequence selected"}
          </p>
        </div>
      }
      </div>
      <div className="flex shrink-0 items-center gap-4">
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
          //disabled={frameIndex === sequence.frames.length - 1}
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
      </div>
    </div>
  );
}
