import { useEffect, useRef, useState } from "react";
import type { Frame } from "~/types/sequence";

interface TimelineProps {
  frames : Frame[];
  selectedFrames : Frame[];
  activeFrame : number;
  onSelectFrames : (frames : Frame[]) => void;
  onActiveFrame : (index : (i : number) => number) => void;
}

export function Timeline({frames, selectedFrames, activeFrame, onSelectFrames, onActiveFrame} : TimelineProps){
  const [hoveredBar, setHoveredBar] = useState<Frame | null>(null)
  const [hoveredSelector, setHoveredSelector] = useState(false);
  const [holdControl, setHoldControl] = useState(false);

  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const incrementFrame = (increment: number) => {
    onActiveFrame((i : number) => {
      const nextIndex = i + increment;

      if (nextIndex < 0 || nextIndex >= frames.length) {
        return i;
      }

      buttonRefs.current[nextIndex]?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });

      return nextIndex;
    });
  };

  const addSelectedDate = (frame: Frame) => {
    if (selectedFrames.includes(frame)) onSelectFrames(selectedFrames.filter((f : Frame) => f !== frame));
    else onSelectFrames([frame, ...selectedFrames]);
  };

  function formatDateShort(frame: Frame) {
    return frame.flight_date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  
  function formatDateRange(frames : Frame[]){
    const sorted = [...frames].sort((a, b) => a.flight_date.getTime() - b.flight_date.getTime());

    const ranges: string[] = [];
    let start = sorted[0];
    let end = sorted[0];

    for (let i = 1; i < sorted.length; i++) {
      const current = sorted[i];

      // Check whether the current date is the next calendar day
      const nextDay = new Date(end.flight_date);
      nextDay.setDate(nextDay.getDate() + 1);

      if (
        current.flight_date.getFullYear() === nextDay.getFullYear() &&
        current.flight_date.getMonth() === nextDay.getMonth() &&
        current.flight_date.getDate() === nextDay.getDate()
      ){
        end = current;
      } 
      else {
        ranges.push(
          start.flight_date.getTime() === end.flight_date.getTime()
            ? formatDateShort(start)
            : `${formatDateShort(start)}-${formatDateShort(end)}`
        );

        start = current;
        end = current;
      }
    }

    ranges.push(
      start.flight_date.getTime() === end.flight_date.getTime() ? formatDateShort(start)
      : `${formatDateShort(start)}-${formatDateShort(end)}`
    );

    return ranges.join(", ");
  }

  // Arrow Key Control
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        incrementFrame(-1);
      }

      if (event.key === "ArrowRight") {
        incrementFrame(1);
      }

      if (event.key === "Control"){
        setHoldControl(true);
      }
    };

    const handleKeyUp = (event : KeyboardEvent) => {
      if (event.key === "Control"){
        setHoldControl(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp)

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [frames.length]);



  return (
    <div className="w-full h-32 shrink-0">
      <div className="flex flex-col justify-between gap-1 bg-[#141418] p-2.5 border border-[#282830] border-solid rounded-lg min-w-0 h-full">
        <div className="flex justify-between items-center pb-1 min-w-0 h-5 overflow-x-clip">
          <p className="w-0 min-w-0 font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase">
            Timeline
          </p>
          <div className="flex flex-row-reverse items-center gap-3 w-0 shrink-0">
            <div className="flex items-center gap-1 shrink-0">
              <span className="inline-block bg-[#ef4444] rounded-full w-2 h-2" />
              <p className="font-['Inter:Regular'] text-[#9e9eaf] text-[11px]">
                Annotations
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="inline-block bg-[#f59e0b] rounded-full w-2 h-2" />
              <p className="font-['Inter:Regular'] text-[#9e9eaf] text-[11px]">
                Predictions
              </p>
            </div>
            { selectedFrames.length > 0 &&
            <button
              onClick={() => onSelectFrames([])}
              className={`flex items-center gap-1 bg-[#282830] hover:bg-[#32323e] px-2 py-0.75 rounded-[5px] transition-colors shrink-0
                ${selectedFrames.length > 0 ? "visible" : "invisible pointer-events-none"}`
              }
              onMouseEnter={() => {setHoveredSelector(true);}}
              onMouseLeave={() => {setHoveredSelector(false);}}
            >
              <p className="font-['Inter:Medium'] font-medium text-[#9e9eaf] text-[11px] whitespace-nowrap">
                {selectedFrames.length > 0 ? formatDateRange(selectedFrames) : ""}
              </p>
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <path
                  d="M2.5 2.5l5 5M7.5 2.5l-5 5"
                  stroke={hoveredSelector ? "#f1f1f4" :"#626272"}
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 w-full min-w-0 h-full">
          <button
            className="flex justify-center items-center bg-[#1c1c22] hover:bg-[#26262e] border border-[#282830] border-solid rounded-md size-7 transition-colors shrink-0"
            onClick={() => {incrementFrame(-1);}}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M7.5 9L4.5 6l3-3"
                stroke="#9e9eaf"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <div 
            className="flex flex-1 items-center gap-2 w-0 min-w-0 h-full overflow-x-auto scroll-smooth scrollbar-thin"
            onWheel={(e) => {
              e.currentTarget.scrollLeft += e.deltaY;
            }}
          >
            {frames ? 
              (frames.map((frame : Frame, index : number) => {
              const predictionCount = frame.predictions ? frame.predictions.length : 0;
              const annotationCount = frame.annotations ? frame.annotations.length : 0;
              const total = predictionCount + annotationCount
              const isSelected = selectedFrames.includes(frame);
              const isActive = index === activeFrame;
              const isHovered = hoveredBar === frame;
              return (
                <button
                  key={index}
                  className="flex flex-col justify-center items-center gap-2 min-w-12 h-full cursor-pointer shrink-0"
                  onClick={() => {if (holdControl) addSelectedDate(frame); onActiveFrame(() => index);}}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setHoveredBar(frame)}
                  onMouseLeave={() => setHoveredBar(null)}
                  ref={(el) => {buttonRefs.current[index] = el;}}
                >
                  <div className="flex justify-center items-end gap-0.75 shrink-0">
                    {predictionCount > 0 && (
                      <div className="flex flex-col justify-center items-center gap-px">
                        <span className="font-['Cousine:Regular'] text-[#f59e0b] text-[12px] leading-none">
                          {predictionCount}
                        </span>
                        <span className="inline-block bg-[#f59e0b] rounded-full w-1.75 h-1.75" />
                      </div>
                    )}
                    {annotationCount > 0 && (
                      <div className="flex flex-col justify-center items-center gap-px">
                        <span className="font-['Cousine:Regular'] text-[#ef4444] text-[12px] leading-none">
                          {annotationCount}
                        </span>
                        <span className="inline-block bg-[#ef4444] rounded-full w-1.75 h-1.75" />
                      </div>
                    )}
                    {total === 0 && (
                      <span className="inline-block opacity-0 w-px h-2" />
                    )}
                  </div>
                  <div
                    className="border-[#6366f1] border-2 rounded-full h-full transition-all duration-150"
                    style={{
                      width: isSelected ? "8px" : "4px",
                      background: isActive ? "#f1f1f4":
                        isHovered ? "#9e9eaf" : "#282830",
                      borderStyle: isSelected ? "solid" : "none",
                    }}
                  />
                  <p
                    className="h-5 font-['Inter:Regular'] text-[12px] text-center whitespace-nowrap shrink-0"
                    style={{ color: isSelected || isActive ? "#f1f1f4" : "#626272" }}
                  >
                    {formatDateShort(frame)}
                  </p>
                </button>
              )
            })):
            (<div><p>No sequence selected</p></div>) 
          }
          </div>
          <button
            className="flex justify-center items-center bg-[#1c1c22] hover:bg-[#26262e] border border-[#282830] border-solid rounded-md size-7 transition-colors shrink-0"
            onClick={() => {incrementFrame(1);}}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M4.5 3l3 3-3 3"
                stroke="#9e9eaf"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}