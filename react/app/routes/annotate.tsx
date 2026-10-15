import type { Route } from "./+types/home";
import { Viewer } from "../components/annotator/viewer";
import { Selector } from "../components/annotator/selector";
import { useState } from "react";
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

  // Fetches the sequence chosen by the selector component
  const fetchSequence = async (sequenceId: string) => {
    try {
      const response = await fetch(
        `${API_URL}/api/sequences/${sequenceId}`
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch sequence: ${response.status}`);
      }

      const data: Sequence = await response.json();

      const unsortedFrames = data.frames || [];
      const sortedFrames = [...unsortedFrames].sort((a: Frame, b: Frame) => new Date(a.flight_date).getTime() - new Date(b.flight_date).getTime());
      setSelectedSequence({...data, frames: sortedFrames});

      selectedSequence?.frames
    } catch (error) {
      console.error("Error loading sequence: " + sequenceId, error);
    }
  };


  return (
    <div className="flex h-screen">
      <Selector 
        onSelectSequence={fetchSequence}
      />
      <main className="flex-1">
        {selectedSequence ? <Viewer sequence={selectedSequence}/> : 
          <div className="flex h-full items-center justify-center">
            <p className="text-[#626272] text-[16px]">
              No sequence selected
            </p>
          </div>
        }
      </main>
    </div>
  );
}
