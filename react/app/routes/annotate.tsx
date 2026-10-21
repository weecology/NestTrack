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

export default function Annotate() {
  const [selectedSequence, setSelectedSequence] = useState<Sequence | null>(null);
  const [selectedFrames, setSelectedFrames] = useState<number[]>([]);
  const [activeFrame, setActiveFrame] = useState(0);

  
  useEffect(() => {
    setActiveFrame(0);
    setSelectedFrames([]);
  }, [selectedSequence?.sequence_id]);


  return (
    <div className="flex flex-row w-screen h-screen overflow-clip">
      <Selector 
        onSelectSequence={setSelectedSequence}
      />
      {selectedSequence ? 
      <div className="flex flex-col gap-4 p-4 w-full h-screen">
        <p className="font-['Inter:Medium'] font-medium text-[#f1f1f4] text-[16px] whitespace-nowrap">
          Sequence: {selectedSequence.sequence_id}
        </p>
        <Viewer frame={selectedSequence?.frames[activeFrame]} sequenceId={selectedSequence.sequence_id} placingAnnotation={false} onPlaceAnnotation={(x: number, y: number) => {}}/> 
        <Timeline frames={selectedSequence?.frames} selectedFrames={selectedFrames} activeFrame={activeFrame} onSelectFrames={setSelectedFrames} onActiveFrame={setActiveFrame}/>
      </div>
      : 
      <div className="flex justify-center items-center w-full h-full">
        <p className="text-[#626272] text-[16px]">
          No sequence selected
        </p>
      </div>
      }
    </div>
  );
}
