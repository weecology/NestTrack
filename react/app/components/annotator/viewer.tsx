import { useEffect, useState } from "react";
import type { Sequence } from "~/types/sequence";
import { API_URL } from "~/config/api";

interface ViewerProps {
  sequence: Sequence | null;
}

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


  // Reset Frame Index
  useEffect(() => {
    setFrameIndex(0);
  }, [sequence?.sequence_id]);

  return (
    <div className="flex h-full flex-col justify-start p-4">
      <p className="shrink-0 text-white font-medium">
        Sequence: {sequence.sequence_id}
      </p>
      <div className="flex items-start justify-start overflow-hidden py-4">
        <img
        src={`${API_URL}${frame.image.url}`}
        alt={frame.flight_date}
        className="h-full w-full object-contain object-top-left"
        />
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
      </div>
    </div>
  );
}
