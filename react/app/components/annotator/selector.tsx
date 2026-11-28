import { useEffect, useState } from "react";
import type { Frame, Sequence } from "~/types/sequence";
import { loadAnnotations, withSavedAnnotations } from "~/services/annotations";

import { API_URL } from "~/config/api";
import { useDropboxStatus } from "~/hooks/useDropboxStatus";
import { DropboxConnect } from "./dropbox-connect";
import { useSequence } from "./contexts/useSequence";
import { useAnnotations } from "./contexts/useAnnotations";


function useSelectSequence() {
  const { setSelectedSequence, setActiveFrame, setSelectedFrames } = useSequence();
  const { setActiveAnnotations, setActivePredictions } = useAnnotations();

  return (sequence: Sequence | null) => {
    setSelectedSequence(sequence);

    setActiveFrame(0);
    setSelectedFrames([]);

    const firstFrame = sequence?.frames[0];

    setActiveAnnotations(firstFrame?.annotations ?? []);
    setActivePredictions(firstFrame?.predictions ?? []);
  };
}

export function Selector() {
  const onSelectSequence = useSelectSequence();
  const { hasUnsaved } = useSequence();


  const [sequenceList, setSequenceList] = useState<string[]>([]);
  const dropbox = useDropboxStatus();


  // Fetches the list of sequences
  // to-do: add refresh button that uses this
  const fetchSequenceList = async () => {
    try {
      const response = await fetch(`${API_URL}/api/sequences`);

      // The token can be revoked after the status check; let the hook re-check.
      if (response.status === 401) {
        dropbox.refresh();
        return;
      }

      if (!response.ok) {
        throw new Error(`Failed to fetch sequences: ${response.status}`);
      }

      const data = await response.json();

      setSequenceList(data);
    } catch (error) {
      console.error("Error fetching sequences: ", error);
    }
  };



  // Fetches the selected sequence
  const fetchSequence = async (sequenceId: string) => {
    if (hasUnsaved && !window.confirm("You have unsaved changes. Open another sequence anyway?")) {
      return;
    }
    try {
      const response = await fetch(
        `${API_URL}/api/sequences/${sequenceId}`
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch sequence: ${response.status}`);
      }

      const data: Sequence = await response.json();

      const unsortedFrames = data.frames || [];      
      const sortedFrames = unsortedFrames.map((frame: any) => (
        {
        annotations: [],
        predictions: [],
        ...frame,
        flight_date: new Date(frame.flight_date),
        // flight_date is a plain date like 2023-02-17, which JS reads as midnight
        // UTC. Formatting it in UTC too keeps it from showing as the day before.
        flight_date_short: new Date(frame.flight_date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
        }))
      .sort((a: Frame, b: Frame) => a.flight_date.getTime() - b.flight_date.getTime());

      // The newest save goes onto the frames. If that fetch fails the
      // sequence still opens, just without the saved boxes.
      const saved = await loadAnnotations(sequenceId).catch((error) => {
        console.error("Error loading saved annotations: " + sequenceId, error);
        return null;
      });

      onSelectSequence(withSavedAnnotations({...data, frames: sortedFrames}, saved));


    } catch (error) {
      console.error("Error loading sequence: " + sequenceId, error);
    }
  };



  // Fetches the sequence list on each refresh
  useEffect(() => {
    if (dropbox.connected) {
      fetchSequenceList();
    } else {
      setSequenceList([]);
    }
  }, [dropbox.connected]);


  
  return (
    <div className="flex flex-col items-start gap-x-4 gap-y-2 bg-[#141418] p-4 border-[#282830] border-r border-solid w-50 h-full overflow-y-auto shrink-0 scrollbar-none">
      <DropboxConnect {...dropbox} />
      <p className="my-2 font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase whitespace-nowrap">
        Sequences/sites
      </p>
      {!dropbox.loading && !dropbox.connected && (
        <p className="text-[#626272] text-[12px]">Connect Dropbox to load sequences.</p>
      )}
      <div className="flex flex-col items-start gap-1 w-full shrink-0">
        {sequenceList.map((seq) => (
          <button
            key={String(seq)}
            onClick={() => fetchSequence(String(seq))}
            className="flex justify-between items-center px-3 py-2 w-full transition-colors large-select-button shrink-0"
          >
            <p className="font-['Inter:Medium'] font-medium text-[#f1f1f4] text-[13px] whitespace-nowrap">
              {String(seq)}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
