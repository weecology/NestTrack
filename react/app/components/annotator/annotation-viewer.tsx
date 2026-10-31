import { useEffect, useRef, useState } from "react";
import { useAnnotations, useSequence, useTimeline, useViewer } from "./annotate-contexts";
import type { Annotation, Prediction } from "~/types/sequence";


type ViewFilter = "current" | "selected"
type SourceFilter = "all" | "annotation" | "prediction"


export function AnnotationViewer(){
  // Context hooks
  const { selectedSequence, holdControl } = useSequence();
  const { activeFrame, selectedFrames } = useTimeline();
  const { 
    activeAnnotations, setActiveAnnotations, selectedAnnotations, selectedAnnotationSet, clickAnnotation,
    activePredictions, setActivePredictions, selectedPredictions, selectedPredictionSet, clickPrediction,
    clickLatest
  } = useAnnotations();
  const { setFocusLocation } = useViewer();

  
  // List filters
  const [viewFilter, setViewFilter] = useState<ViewFilter>("current");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");


  if (viewFilter === "current"){
    useEffect(() => {
      if (selectedSequence && selectedSequence.frames && selectedSequence.frames[activeFrame]){
        
        if (selectedSequence.frames[activeFrame].annotations) setActiveAnnotations(selectedSequence.frames[activeFrame].annotations);
        else setActiveAnnotations([]);

        if (selectedSequence.frames[activeFrame].predictions) setActivePredictions(selectedSequence.frames[activeFrame].predictions);
        else setActivePredictions([]);
      }
    }, [activeFrame])
  }

  // viewfilter === "selected"
  else {
    useEffect(() => {
      const selectedAnnotations = [];
      const selectedPredictions = [];
      for (const index of selectedFrames){
        if (selectedSequence){
          if (selectedSequence.frames[index].annotations) selectedAnnotations.push(...selectedSequence.frames[index].annotations);
          if (selectedSequence.frames[index].predictions) selectedPredictions.push(...selectedSequence.frames[index].predictions);
        }
      }
      setActiveAnnotations(selectedAnnotations);
      setActivePredictions(selectedPredictions);
    }, [selectedFrames])
  }



  // Resets filters when changing sequence
  useEffect(() => {
    setViewFilter("current");
    setSourceFilter("all");
  }, [selectedSequence?.sequence_id]);


  // Scrolls to chosen button on annotation list
  const activeButtonRef = useRef<(HTMLDivElement | null)>(null);
  useEffect(() => {
    if (activeButtonRef && activeButtonRef.current) {
      activeButtonRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [selectedPredictions.at(-1), selectedAnnotations.at(-1)]);



  return (
    <div
      className="flex flex-col items-start gap-4 bg-[#141418] p-4 border-[#282830] border-l border-solid w-70 h-full overflow-y-scroll shrink-0 scrollbar-none"
    >

      <div className="flex flex-col gap-2.5 w-full shrink-0">
        <p className="font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase">
          FILTER
        </p>

        <div className="flex gap-1 w-full">
          {(["current", "selected"] as ViewFilter[]).map((f) => (
            <button
              key={f}
              onClick={() => setViewFilter(f)}
              className={`flex-1 px-2 py-1.25 rounded-md text-[11px] font-['Inter:Medium'] font-medium transition-colors ${
                viewFilter === f
                  ? "bg-[#282830] text-[#f1f1f4]"
                  : "text-[#626272] hover:text-[#9e9eaf] hover:bg-[#1c1c22]"
              }`}
            >
              {f === "current" ? "Current" : "Selected"}
            </button>
          ))}
        </div>

        <div className="flex gap-1 w-full">
          {(["all", "annotation", "prediction"] as SourceFilter[]).map((f) => (
            <button
              key={f}
              onClick={() => setSourceFilter(f)}
              className={`flex-1 px-2 h-7 rounded-md text-[11px] font-['Inter:Medium'] font-medium transition-colors whitespace-nowrap ${
                sourceFilter === f
                  ? "bg-[#282830] text-[#f1f1f4]"
                  : "text-[#626272] hover:text-[#9e9eaf] hover:bg-[#1c1c22]"
              }`}
            >
              {f === "all"
                ? "All"
                : f === "annotation"
                  ? "Annotations"
                  : "Predictions"}
            </button>
          ))}
        </div>
        {viewFilter === "selected" && 
          <p className="font-['Inter:Regular'] text-[#626272] text-[10px] text-center">
            Showing from selected dates
          </p>
        }
      </div>

      <div className="bg-[#282830] w-full h-px shrink-0" />


      { (sourceFilter === "all" || sourceFilter === "annotation") &&
      <div className="flex flex-col items-start gap-2.5 w-full shrink-0">
        <p className="font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase whitespace-nowrap">
          Annotations
        </p>
        <div className="flex flex-col items-start gap-1.5 w-full shrink-0">
          {activeAnnotations.length === 0 && (
            <p className="font-['Inter:Regular'] text-[#626272] text-[11px]">
              No annotations.
            </p>
          )}
          {activeAnnotations.map((ann) => {
            const latest = ann === clickLatest.current;
            return (
            <div
              key={ann.annotation_id}
              className="flex flex-col gap-1.5 p-2.5  w-full shrink-0 large-select-button"
              onClick={() => {
                setFocusLocation({x: ann.box_pct.x + ann.box_pct.width/2, y: ann.box_pct.y - ann.box_pct.height/2});
                if (holdControl.current) clickAnnotation(ann);
                else clickAnnotation(ann, true);
              }}
              ref={(el) => {if (latest) {activeButtonRef.current = el;}}}
            >
              <div className="flex justify-between items-center w-full">
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-block bg-[#e014c5] rounded-full w-2 h-2" />
                  <p className="font-['Inter:Semi_Bold'] font-semibold text-[#f1f1f4] text-[12px] whitespace-nowrap">
                    {ann.annotation_id}
                  </p>
                </div>
                <p className="font-['Cousine:Regular'] text-[#f1f1f4] text-[10px] whitespace-nowrap">
                  {(ann.label ? ann.label + " | " : "") + (ann.note ? ann.note + " | " : "") + ann.action}
                </p>
              </div>
              <div className="flex justify-between items-center w-full">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {}}
                    className="flex items-center bg-[rgba(245,158,11,0.12)] hover:bg-[rgba(245,158,11,0.2)] px-1.5 py-0.5 rounded-sm transition-colors"
                    >
                      <p className="font-['Inter:Semi_Bold'] font-semibold text-[#f59e0b] text-[10px] whitespace-nowrap">
                        Edit
                      </p>
                    </button>
                </div>
              </div>
            </div>
          )})
        }
        </div>
      </div>
    }


      {sourceFilter === "all" && <div className="bg-[#282830] w-full h-px shrink-0" />}


      {(sourceFilter === "all" || sourceFilter === "prediction") &&
      <div className="flex flex-col items-start gap-2.5 w-full shrink-0">
        <p className="font-['Inter:Bold'] font-bold text-[#626272] text-[11px] uppercase whitespace-nowrap">
          Predictions
        </p>
        <div className="flex flex-col items-start gap-1.5 w-full shrink-0">
          {activePredictions.length === 0 && (
            <p className="font-['Inter:Regular'] text-[#626272] text-[11px]">
              No predictions.
            </p>
          )}
          {activePredictions.map((pred) => {
            const selected = selectedPredictionSet.has(pred);
            const latest = pred === clickLatest.current;
            return (
            <div
              key={pred.prediction_id}
              className="flex flex-col gap-1.5 p-2.5 w-full shrink-0 large-select-button"
              onClick={() => {
                setFocusLocation({x: pred.box_pct.x + pred.box_pct.width/2, y: pred.box_pct.y + pred.box_pct.height/2});
                if (holdControl.current) clickPrediction(pred);
                else clickPrediction(pred, true);
              }}
              style={{borderWidth: selected ? 2 : 1, borderColor: selected ? "#6366f1" : "#282830"}}
              ref={(el) => {if (latest) {activeButtonRef.current = el;}}}
            >
              <div className="flex justify-between items-center w-full">
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-block bg-[#ef4444] rounded-full w-2 h-2" />
                  <p className="font-['Inter:Semi_Bold'] font-semibold text-[#f1f1f4] text-[12px] whitespace-nowrap">
                    {pred.prediction_id}
                  </p>
                </div>
                <p className="font-['Cousine:Regular'] text-[#f1f1f4] text-[10px] whitespace-nowrap">
                  {(pred.label ? pred.label + " | " : "") + (pred.species ? pred.species + " | " : "") + pred.score}
                </p>
              </div>
              <div className="flex justify-between items-center w-full">
                  <div className="flex items-center gap-1.5">
                    <button
                    onClick={() => {}}
                    className="flex items-center bg-[rgba(245,158,11,0.12)] hover:bg-[rgba(245,158,11,0.2)] px-1.5 py-0.5 rounded-sm transition-colors"
                    >
                      <p className="font-['Inter:Semi_Bold'] font-semibold text-[#f59e0b] text-[10px] whitespace-nowrap">
                        Edit
                      </p>
                    </button>
                    <button
                      onClick={() => {}}
                      className="flex items-center bg-[rgba(34,197,94,0.12)] hover:bg-[rgba(34,197,94,0.2)] px-1.5 py-0.5 rounded-sm transition-colors"
                    >
                      <p className="font-['Inter:Semi_Bold'] font-semibold text-[#22c55e] text-[10px] whitespace-nowrap">
                        Mark as Annotation
                      </p>
                    </button>
                  </div>
              </div>
            </div>
          )})}
        </div>
      </div>
      }
    </div>
  );
}