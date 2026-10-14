import type { Route } from "./+types/home";
import { Viewer } from "../components/annotator/viewer";
import { Selector } from "../components/annotator/selector";
import { useState } from "react";
import type { Sequence } from "~/types/sequence";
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

      setSelectedSequence(data);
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
        <Viewer 
          sequence={selectedSequence}
        />
      </main>
    </div>
  );
}
