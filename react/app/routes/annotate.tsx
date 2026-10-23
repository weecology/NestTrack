import type { Route } from "./+types/home";
import { Viewer } from "../components/annotator/viewer";
import { Selector } from "../components/annotator/selector";
import { Timeline } from "~/components/annotator/timeline";
import { useEffect, useState } from "react";
import type { Frame, Sequence } from "~/types/sequence";
import { API_URL } from "~/config/api";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "NestTrack" },
    { name: "description", content: "Annotate with NestTrack!" },
  ];
}

// A small button that shows or hides one of the side panels, the way Label
// Studio's panels collapse. Lit up while the panel is showing.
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

export default function Annotate() {
  const [selectedSequence, setSelectedSequence] = useState<Sequence | null>(null);
  const [selectedFrames, setSelectedFrames] = useState<number[]>([]);
  const [activeFrame, setActiveFrame] = useState(0);

  // Either panel can be tucked away to give the image more room.
  const [showSequences, setShowSequences] = useState(true);
  const [showTimeline, setShowTimeline] = useState(true);


  useEffect(() => {
    setActiveFrame(0);
    setSelectedFrames([]);
  }, [selectedSequence?.sequence_id]);


  // Stepping through dates lives here rather than in the timeline, so the
  // keys keep working when the timeline is hidden. Left and Right go one date
  // back or forward. Home and End jump to the first and last date.
  const frameCount = selectedSequence?.frames.length ?? 0;

  useEffect(() => {
    if (frameCount === 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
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
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [frameCount]);


  return (
    <div className="flex flex-row w-screen h-screen overflow-clip">
      {showSequences &&
      <Selector
        onSelectSequence={setSelectedSequence}
      />}
      <div className="flex flex-col gap-4 p-4 w-full h-screen min-w-0">
        <div className="flex flex-row justify-between items-center gap-4">
          <p className="font-['Inter:Medium'] font-medium text-[#f1f1f4] text-[16px] whitespace-nowrap">
            {selectedSequence ? `Sequence: ${selectedSequence.sequence_id}` : "No sequence selected"}
          </p>
          <div className="flex flex-row gap-1.5">
            <PanelToggle label="Sequences" shown={showSequences} onClick={() => setShowSequences((shown) => !shown)} />
            <PanelToggle label="Timeline" shown={showTimeline} onClick={() => setShowTimeline((shown) => !shown)} />
          </div>
        </div>
        {selectedSequence ?
        <>
          <Viewer frame={selectedSequence?.frames[activeFrame]} sequenceId={selectedSequence.sequence_id} placingAnnotation={false} onPlaceAnnotation={(x: number, y: number) => {}}/>
          {showTimeline &&
          <Timeline frames={selectedSequence?.frames} selectedFrames={selectedFrames} activeFrame={activeFrame} onSelectFrames={setSelectedFrames} onActiveFrame={setActiveFrame}/>}
        </>
        :
        <div className="flex justify-center items-center w-full h-full main-window">
          <p className="text-[#626272] text-[16px]">
            No sequence selected
          </p>
        </div>
        }
      </div>
    </div>
  );
}
