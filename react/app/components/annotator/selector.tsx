import { useEffect, useState } from "react";
import { API_URL } from "~/config/api";
import { useDropboxStatus } from "~/hooks/useDropboxStatus";
import { DropboxConnect } from "./dropbox-connect";

interface SelectorProps {
  onSelectSequence: (sequence: string) => void;
}


export function Selector({ onSelectSequence }: SelectorProps) {
  const [sequenceList, setSequenceList] = useState<string[]>([]);
  const dropbox = useDropboxStatus();


  // to-do: add refresh button that uses this
  // Fetches the list of sequences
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

  useEffect(() => {
    if (dropbox.connected) {
      fetchSequenceList();
    } else {
      setSequenceList([]);
    }
  }, [dropbox.connected]);

  return (
    <div className="bg-[#141418] border-[#282830] border-r border-solid flex flex-col gap-x-4 gap-y-2 h-full items-start p-4 shrink-0 w-50 overflow-y-auto">
      <DropboxConnect {...dropbox} />
      <p className="font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase whitespace-nowrap my-2">
        Sequences/sites
      </p>
      {!dropbox.loading && !dropbox.connected && (
        <p className="text-[#626272] text-[12px]">Connect Dropbox to load sequences.</p>
      )}
      <div className="flex flex-col gap-1 items-start shrink-0 w-full">
        {sequenceList.map((seq) => (
          <button
            key={String(seq)}
            onClick={() => onSelectSequence(String(seq))}
            className="bg-[#1c1c22] border border-[#282830] border-solid flex items-center justify-between px-3 py-2 rounded-md shrink-0 w-full hover:bg-[#26262e] transition-colors"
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
