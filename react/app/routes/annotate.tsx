import type { Route } from "./+types/home";
import { Viewer } from "../components/annotator/viewer";
import { Selector } from "../components/annotator/selector";
import { useState } from "react";
import type { Sequence } from "~/types/sequence";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "NestTrack" },
    { name: "description", content: "Annotate with NestTrack!" },
  ];
}

export default function Annotate() {
  const [selectedSequence, setSelectedSequence] = useState<Sequence | null>(null);

  const loadSequence = async (sequenceId: string) => {
    try {
      const response = await fetch(
        `http://localhost:5000/api/sequences/${sequenceId}`
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch sequence: ${response.status}`);
      }

      const data: Sequence = await response.json();
      console.log(data)

      setSelectedSequence(data);
    } catch (error) {
      console.error("Error loading sequence:", error);
    }
  };


  return (
    <div className="flex h-screen">
      <Selector 
        onSelectSequence={loadSequence}
      />
      <main className="flex-1">
        <Viewer 
          sequence={selectedSequence}
        />
      </main>
    </div>
  );
}
