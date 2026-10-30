import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Frame } from "~/types/sequence";
import { useSequence, useTimeline } from "./annotate-contexts";

interface TimelineProps {
  frames : Frame[];
  selectedFrames : number[];
  activeFrame : number;
  onSelectFrames : (frames : number[]) => void;
  onActiveFrame : (index : (i : number) => number) => void;
}

export function Timeline(){
  // Context hooks
  const { selectedSequence } = useSequence();
  const { activeFrame, setActiveFrame, selectedFrames, setSelectedFrames} = useTimeline();
  const frames = selectedSequence?.frames ? selectedSequence.frames : [];


  // UI hovering tracking
  const [hoveredBar, setHoveredBar] = useState<number | null>(null)

  // Keyboard tracking
  const holdControl = useRef(false);
  const holdShift = useRef(false);

  // Switches between consecutive frames
  const incrementFrame = (increment: number) => {
    setActiveFrame((i : number) => {
      const nextIndex = i + increment;

      if (nextIndex < 0 || nextIndex >= frames.length) {
        return i;
      }

      return nextIndex;
    });
  };


  // Selection of dates tracking
  const selectedFramesSet = useMemo(() => new Set(selectedFrames), [selectedFrames]);


  // Setting clicked frame as active, also checks if Ctrl and/or Shift is held for selection logic
  // Holding Ctrl lets you select individual dates
  // Holding Shift selects the range from your current active frame to the clicked frame
  // Holding Shift+Ctrl selects the range while keeping your existing selections
  const clickFrame = (index : number) => {
    if (holdControl.current){
      if (holdShift.current){
        if (!selectedFramesSet.has(index)){
          const start = index < activeFrame ? index : activeFrame;
          const length = Math.abs(activeFrame - index) + 1;
          const filtered = Array.from({ length }, (_, i) => i + start).filter(((i : number) => !selectedFramesSet.has(i)));
          const sorted = [...filtered, ...selectedFrames].sort((a, b) => frames[a].flight_date.getTime() - frames[b].flight_date.getTime());
          setSelectedFrames(sorted);
        }
      }
      else {
        if (selectedFramesSet.has(index)) {
          setSelectedFrames(selectedFrames.filter((i : number) => i !== index));
        }
        else {
          const sorted = [index, ...selectedFrames].sort((a, b) => frames[a].flight_date.getTime() - frames[b].flight_date.getTime());
          setSelectedFrames(sorted);
        }
      }
    }
    else if (holdShift.current){
      if (index === activeFrame) setSelectedFrames([activeFrame]);
      else {
        const start = index < activeFrame ? index : activeFrame;
        const length = Math.abs(activeFrame - index) + 1;
        setSelectedFrames(Array.from({ length }, (_, i) => i + start));
      }
    }
    setActiveFrame(() => index);
  };



  // Selection of dates to string
  const [selectedString, setSelectedString] = useState("");
  
  function formatDateRange(){
    if (selectedFrames.length === 0) return "";

    const dateStrings: string[] = [];
    for (let i = 0; i < selectedFrames.length; i++){
      const index = selectedFrames[i];

      if (frames[index].flight_date_short){
        dateStrings.push(frames[index].flight_date_short);
      }
    }

    return dateStrings.join(", ");
  }

  useEffect(() => {setSelectedString(formatDateRange());}, [selectedFrames]);



  // Active shown date tracking (auto scroll towards active date)
  const activeButtonRef = useRef<(HTMLButtonElement | null)>(null);

  useEffect(() => {
    if (activeButtonRef && activeButtonRef.current) {
      activeButtonRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [activeFrame]);



  // Keyboard event handlers. Stepping through dates with the arrow keys is
  // handled by the page (routes/annotate.tsx), so it keeps working when the
  // timeline is hidden. This only tracks the modifier keys for selection.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control"){
        holdControl.current = true;
      }

      if (event.key === "Shift"){
        holdShift.current = true;
      }
    };

    const handleKeyUp = (event : KeyboardEvent) => {
      if (event.key === "Control"){
        holdControl.current = false;
      }

      if (event.key === "Shift"){
        holdShift.current = false;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp)

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);



  return (
      <div className="flex flex-col justify-between gap-1 p-2.5 w-full min-w-0 h-32 shrink-0 main-window">
        <div className="flex justify-between items-center pb-1 min-w-0 h-5 overflow-x-clip">
          <p className="w-0 min-w-0 font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase">
            Timeline
          </p>
          <div className="flex flex-row-reverse items-center gap-3 w-0 shrink-0">
            <div className="flex items-center gap-1 shrink-0">
              <span className="inline-block bg-[#e014c5] rounded-full w-2 h-2" />
              <p className="font-['Inter:Regular'] text-[#9e9eaf] text-[11px]">
                Annotations
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="inline-block bg-[#ef4444] rounded-full w-2 h-2" />
              <p className="font-['Inter:Regular'] text-[#9e9eaf] text-[11px]">
                Predictions
              </p>
            </div>
            { selectedFrames.length > 0 &&
            <button
              onClick={() => setSelectedFrames([])}
              className={`flex items-center gap-1 bg-[#282830] hover:bg-[#32323e] px-2 py-0.75 rounded-[5px] transition-colors shrink-0
                ${selectedFrames.length > 0 ? "visible" : "invisible pointer-events-none"}`
              }
            >
              <p className="font-['Inter:Medium'] font-medium text-[#9e9eaf] text-[11px] whitespace-nowrap">
                {selectedString}
              </p>
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <path
                  d="M2.5 2.5l5 5M7.5 2.5l-5 5"
                  stroke="#626272"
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
            className="flex flex-1 items-center gap-2 w-0 min-w-0 h-full overflow-x-auto scrollbar-thin"
            onWheel={(e) => {
               e.currentTarget.scrollTo({
                left: e.currentTarget.scrollLeft + e.deltaY,
                behavior: "smooth"
              });
            }}
          >
            {frames ? 
              (frames.map((frame : Frame, index : number) => {
              const predictionCount = frame.predictions ? frame.predictions.length : 0;
              // Rejected boxes aren't drawn, so they don't count either.
              const annotationCount = frame.annotations ? frame.annotations.filter((a) => a.action !== "rejected").length : 0;
              const total = predictionCount + annotationCount;
              const isSelected = selectedFramesSet.has(index);
              const isActive = index === activeFrame;
              const isHovered = hoveredBar === index;
              return (
                <button
                  key={index}
                  className="flex flex-col justify-center items-center gap-2 min-w-12 h-full cursor-pointer shrink-0"
                  onClick={() => {clickFrame(index);}}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setHoveredBar(index)}
                  onMouseLeave={() => setHoveredBar(null)}
                  ref={(el) => {if (isActive) {activeButtonRef.current = el;}}}
                >
                  <div className="flex justify-center items-end gap-0.75 shrink-0">
                    {predictionCount > 0 && (
                      <div className="flex flex-col justify-center items-center gap-px">
                        <span className="font-['Cousine:Regular'] text-[#ef4444] text-[12px] leading-none">
                          {predictionCount}
                        </span>
                        <span className="inline-block bg-[#ef4444] rounded-full w-1.75 h-1.75" />
                      </div>
                    )}
                    {annotationCount > 0 && (
                      <div className="flex flex-col justify-center items-center gap-px">
                        <span className="font-['Cousine:Regular'] text-[#e014c5] text-[12px] leading-none">
                          {annotationCount}
                        </span>
                        <span className="inline-block bg-[#e014c5] rounded-full w-1.75 h-1.75" />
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
                    {frame.flight_date_short}
                  </p>
                </button>
              )
            })):
            (<div><p>No sequence selected</p></div>) 
          }
          </div>
          <button
            className="flex justify-center items-center bg-[#1c1c22] hover:bg-[#26262e] border border-[#282830] border-solid rounded-md size-7 transition-colors shrink-0"
            onClick={() => incrementFrame(1)}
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
  );
}