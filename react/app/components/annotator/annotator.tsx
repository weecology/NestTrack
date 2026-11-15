import { useEffect, useState } from "react";
import { useSequence } from "./contexts/useSequence";
import { Selector } from "./selector";
import { Viewer } from "./viewer";
import { Timeline } from "./timeline";
import { BoxList } from "./box-list";
import { useViewer } from "./contexts/useViewer";
import { SaveButton } from "./save-button";



export function Annotator() {
  // Current state of the entire sequence, including annotations and predictions
  const { selectedSequence, setActiveFrame, setSelectedFrames } = useSequence();
  const { showPredictions, setShowPredictions } = useViewer();



  // Panel toggles to give the image more room
  const [showSequences, setShowSequences] = useState(true);
  const [showTimeline, setShowTimeline] = useState(true);


  // Keyboard controls for flipping through frames
  const frameCount = selectedSequence?.frames.length ?? 0;
  useEffect(() => {
    if (frameCount === 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      ) return;

      if (event.key === "ArrowLeft") {
        setActiveFrame((i) => Math.max(0, i - 1));
      }
      else if (event.key === "ArrowRight") {
        setActiveFrame((i) => Math.min(frameCount - 1, i + 1));
      }
      else if (event.key === "Home") {
        setActiveFrame(0);
      }
      else if (event.key === "End") {
        setActiveFrame(frameCount - 1);
      }
      if (event.key === "Escape"){
        setSelectedFrames([]);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [frameCount]);



  return (
    <div className="flex flex-row w-screen h-screen overflow-clip select-none">
      {showSequences && <Selector/>}
      <div className="flex flex-col gap-4 p-4 w-full min-w-0 h-screen">
        <div className="flex flex-row justify-between items-center gap-4">
          <p className="font-['Inter:Medium'] font-medium text-[#f1f1f4] text-[16px] whitespace-nowrap">
            {selectedSequence ? `Sequence: ${selectedSequence.sequence_id}` : "No sequence selected"}
          </p>
          <div className="flex flex-row gap-1.5">
            <ModePicker label="Edit" mode="edit"/>
            <ModePicker label="Add" mode="add"/>
            <ModePicker label="Select" mode="select"/>
          </div>
          <div className="flex flex-row gap-1.5">
            <PanelToggle label="Sequences" shown={showSequences} onClick={() => setShowSequences((shown) => !shown)} />
            <PanelToggle label="Timeline" shown={showTimeline} onClick={() => setShowTimeline((shown) => !shown)} />
            <PanelToggle label="Model boxes" shown={showPredictions} onClick={() => setShowPredictions((shown) => !shown)} />
          </div>
          <SaveButton/>
        </div>
        {selectedSequence ?
        <>
          <Viewer/>
          {showTimeline && <Timeline/>}
        </>
        :
        <div className="flex justify-center items-center w-full h-full main-window">
          <p className="text-[#626272] text-[16px]">
            No sequence selected
          </p>
        </div>
        }
      </div>
      {selectedSequence && <BoxList/>}
    </div>
  );
}



function PanelToggle({ label, shown, onClick }: { label: string; shown: boolean; onClick: () => void }) {
  return (
    <button
      className="flex items-center bg-[#1c1c22] hover:bg-[#26262e] px-2.5 py-1 border border-[#282830] border-solid rounded-md transition-colors shrink-0"
      style={{ color: shown ? "#f1f1f4" : "#626272" }}
      onClick={onClick}
      title={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`}
    >
      <p className="font-['Inter:Medium'] font-medium text-[12px] whitespace-nowrap">
        {label}
      </p>
    </button>
  );
}

function ModePicker({ label, mode }: { label: string, mode: "select" | "edit" | "add" }){
  const { viewerMode, setViewerMode } = useViewer();
  const chosen = viewerMode === mode;
  return (
    <button
      className="flex items-center bg-[#1c1c22] hover:bg-[#26262e] px-2.5 py-1 border border-[#282830] border-solid rounded-md transition-colors shrink-0 focus:outline-none"
      style={{ color: chosen ? "#f1f1f4" : "#626272" }}
      onClick={() => setViewerMode(mode)}
    >
      <p className="font-['Inter:Medium'] font-medium text-[12px] whitespace-nowrap">
        {label}
      </p>
    </button>
  );
}