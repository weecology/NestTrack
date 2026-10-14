import { useEffect, useState, type CSSProperties } from "react";
import type { Sequence } from "~/types/sequence";
import { useCanvas } from "./useCanvas";

import { API_URL } from "~/config/api";

interface ViewerProps {
  sequence: Sequence | null;
}

// interface ViewerProps {
//   src: string;
//   placingAnnotation: false;
//   onPlaceAnnotation: (placeX: number, placeY: number) => void;
// }
// use this once Timeline is implemented

export function Viewer({sequence} : ViewerProps) {
  if (sequence === null) {
  return (
    <div className="flex h-full items-center justify-center">
      <p className="text-[#626272] text-[16px]">
        No sequence selected
      </p>
    </div>
  );
  }

  // Pan and Zoom Hook
  const { reset, bind, bindStyle, transformStyle } = useCanvas();


  /////// Move to Timeline component when implementing it vvv
  // (these are frame select controls)
  const [frameIndex, setFrameIndex] = useState(0);
  const frame = sequence.frames[frameIndex];

  
  // Arrow Key Control
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        setFrameIndex((i) => Math.max(0, i - 1));
      }

      if (event.key === "ArrowRight") {
        setFrameIndex((i) =>
          Math.min(sequence.frames.length - 1, i + 1)
        );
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
  }, [sequence?.sequence_id]);

  ////// Move to Timeline component when implementing it ^^^


  // To do: add a loading indicator when image is not loaded
  return (
    <div className="flex h-full flex-col justify-start p-4">
      <p className="shrink-0 text-white font-medium">
        Sequence: {sequence.sequence_id}
      </p>
      <div className="flex-1 items-start justify-start overflow-hidden py-4">
        <div className="bg-[#141418] border-[#282830] border border-solid rounded-md h-full w-full flex object-contain object-center overflow-hidden select-none touch-none"
        style={bindStyle}
        {...bind}
        >
          <div style={transformStyle} className="h-full w-full">
            <img
            src={`${API_URL}${frame.image.url}`}
            alt={frame.flight_date}
            draggable={false}
            className="h-full w-full object-contain object-center"
            />
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-4">
        <button
          disabled={frameIndex === 0}
          onClick={() => setFrameIndex((i) => i - 1)}
        >
          Previous
        </button>

        <span className="text-white">
          {frame.flight_date} ({frameIndex + 1}/{sequence.frames.length})
        </span>

        <button
          disabled={frameIndex === sequence.frames.length - 1}
          onClick={() => setFrameIndex((i) => i + 1)}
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
