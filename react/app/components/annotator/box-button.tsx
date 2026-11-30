import type { Annotation, Prediction } from "~/types/sequence";
import { useAnnotations } from "./contexts/useAnnotations";

interface BoxButtonProps {
  source: Annotation | Prediction;
  activeButtonRef: React.RefObject<HTMLDivElement | null>
  select: (source: Annotation | Prediction, selected: boolean, index: number) => void;
  index: number;
  handleReject: () => void;
  handleApprove: () => void;
  setShowBoxEdit: React.Dispatch<React.SetStateAction<boolean>>;
};


export function BoxButton({ source, activeButtonRef, select, index, handleApprove, handleReject, setShowBoxEdit}: BoxButtonProps){
  const { selectedPredictionSet, selectedAnnotationSet, clickLatest, selectedAnnotations, selectedPredictions } = useAnnotations();

  const isAnnotation = source.type === "annotation";
  const selected = isAnnotation ? selectedAnnotationSet.has(source.annotation_id) : selectedPredictionSet.has(source.prediction_id);
  const latest = source === clickLatest.current;



  const id = isAnnotation ? source.annotation_id : source.prediction_id;
  const infoText = isAnnotation ? (source.track_id ? source.track_id + " | " : "") + (source.label ? source.label : "") + (source.species ? " | " + source.species : "") : 
    (source.label ? source.label + " | " : "") + (source.species ? source.species + " | " : "") + source.score.toFixed(2) + (source.action ? " | " + source.action : "");


  return (
  <div
    className="flex flex-col gap-1.5 p-2.5 w-full shrink-0 large-select-button"
    onClick={() => select(source, !selected, index)}
    style={{borderWidth: selected ? 2 : 1, borderColor: selected ? "#6366f1" : "#282830"}}
    ref={(el) => {if (latest) {activeButtonRef.current = el;}}}
  >
    <div className="flex justify-between items-center w-full">
      <div className="flex items-center gap-2 shrink-0">
        <span className="inline-block rounded-full w-2 h-2" style={{backgroundColor: isAnnotation? "#e014c5" : "#ef4444"}}/>
        <p className="font-['Inter:Semi_Bold'] font-semibold text-[#f1f1f4] text-[12px] whitespace-nowrap">
          {id}
        </p>
      </div>
      <p className="font-['Cousine:Regular'] text-[#f1f1f4] text-[10px] whitespace-nowrap">
        {infoText}
      </p>
    </div>
    {selected &&
    <div className="flex justify-between items-center w-full">
        <div className="flex items-center gap-1.5 w-full">
          {source.action !== "accepted" &&
          <button
            onClick={(e) => {e.stopPropagation(); handleApprove();}}
            title={`${source.action === "reviewed" ? "Add Copy" : source.action === "rejected" ? "Restore" : "Approve"} (Enter)`}
            className="flex items-center bg-[rgba(34,197,94,0.12)] hover:bg-[rgba(34,197,94,0.2)] px-1.5 py-0.5 rounded-sm transition-colors"
          >
            <p className="font-['Inter:Semi_Bold'] font-semibold text-[#22c55e] text-[10px] whitespace-nowrap">
              {source.action === "reviewed" ? "Add Copy" : source.action === "rejected" ? "Restore" : "Approve"}
            </p>
          </button>
          }

          {isAnnotation && source.action !== "rejected" &&
          <button
          onClick={(e) => {e.stopPropagation(); setShowBoxEdit(prev => !prev);}}
          title="Edit box"
          className="flex items-center bg-[rgba(245,158,11,0.12)] hover:bg-[rgba(245,158,11,0.2)] px-1.5 py-0.5 rounded-sm transition-colors"
          >
            <p className="font-['Inter:Semi_Bold'] font-semibold text-[#f59e0b] text-[10px] whitespace-nowrap">
              Edit
            </p>
          </button>
          }

          <button
          onClick={(e) => {e.stopPropagation(); handleReject();}}
          title={`${source.action === "rejected" || source.action === "reviewed" ? "Delete Permanently" : "Reject"} (Delete)`}
          className="flex items-center bg-[rgba(239,68,68,0.12)] hover:bg-[rgba(239,68,68,0.2)] px-1.5 py-0.5 rounded-sm transition-colors ml-auto"
          >
            <p className="font-['Inter:Semi_Bold'] font-semibold text-[#ef4444] text-[10px] whitespace-nowrap">
              {source.action === "rejected" || source.action === "reviewed" ? "Delete Permanently" : "Reject"}
            </p>
          </button>
        </div>
    </div>
    }
  </div>
  )
}