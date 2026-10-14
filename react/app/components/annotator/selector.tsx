import { useEffect, useState } from "react";
import { API_URL } from "~/config/api";

interface SelectorProps {
  onSelectSequence: (sequence: string) => void;
}


export function Selector({onSelectSequence} : SelectorProps) {
    const [sequences, setSequences] = useState<string[]>([]);


    //to-do add refresh button that uses this
    const fetchSequences = async () => {
            try {
                const response = await fetch(`${API_URL}/api/sequences`);

                if (!response.ok) {
                    throw new Error(`Failed to fetch sequences: ${response.status}`);
                }

                const data = await response.json();

                setSequences(data);
            } catch (error) {
                console.error("Error fetching sequences: ", error);
            }

        };

    useEffect(() => {
        fetchSequences();
    }, []);

  return (
    <div className="bg-[#141418] border-[#282830] border-r border-solid flex flex-col gap-x-4 gap-y-2 h-full items-start p-4 shrink-0 w-50 overflow-y-auto">
        <p className="font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase whitespace-nowrap my-2">
        Sequences/sites
        </p>
        <div className="flex flex-col gap-1 items-start shrink-0 w-full">
        {sequences.map((seq) => (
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
