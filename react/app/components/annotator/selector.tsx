import type { Sequence } from "~/types/sequence";

interface SelectorProps {
  onSelectSequence: (sequence: string) => void;
}

const sequences = [
    { label: "Joule_2026_7", count: 1 },
];

export function Selector({onSelectSequence} : SelectorProps) {
  return (
    <div className="bg-[#141418] border-[#282830] border-r border-solid flex flex-col gap-x-4 gap-y-2 h-full items-start p-4 shrink-0 w-50 overflow-y-auto">
        <p className="font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase whitespace-nowrap my-2">
        Sequences/sites
        </p>
        <div className="flex flex-col gap-1 items-start shrink-0 w-full">
        {sequences.map((seq) => (
            <button
            key={seq.label}
            onClick={() => onSelectSequence(seq.label)}
            className="bg-[#1c1c22] border border-[#282830] border-solid flex items-center justify-between px-3 py-2 rounded-md shrink-0 w-full hover:bg-[#26262e] transition-colors"
            >
            <p className="font-['Inter:Medium'] font-medium text-[#f1f1f4] text-[13px] whitespace-nowrap">
                {seq.label}
            </p>
            <div className="bg-[rgba(255,255,255,0.06)] flex items-start px-1.5 py-0.5 rounded-sm shrink-0">
                <p className="font-['Inter:Semi_Bold'] font-semibold text-[#9e9eaf] text-[11px] whitespace-nowrap">
                {seq.count}
                </p>
            </div>
            </button>
        ))}
        </div>
    </div>
  );
}
