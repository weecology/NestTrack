import { useCallback, useEffect, useRef, useState } from "react";
import type { Annotation, Prediction } from "~/types/sequence";
import { useSequence } from "./contexts/useSequence";
import { useAnnotations } from "./contexts/useAnnotations";
import { BoxButton } from "./box-button";
import { useViewer } from "./contexts/useViewer";
import { groupAnns, groupPreds, predToAnn } from "~/services/annIds";
import { BoxEdit } from "./box-edit";


type ViewFilter = "current" | "selected"
type SourceFilter = "all" | "annotation" | "prediction"
type RejectFilter = "rejected" | "current"


// True while the keys are going into a text field or a dropdown. Without this
// check, Backspace in a note or a name would reject the selected boxes.
function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return target !== null && (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  );
}


export function BoxList(){
  const { selectedSequence, activeFrame, selectedFrames, holdControl, addAnnotations, updateAnnotations, deleteAnnotations } = useSequence();
  const { setFocusLocation, showPredictions } = useViewer();
  const { 
    activeAnnotations, setActiveAnnotations, selectedAnnotations, setSelectedAnnotations,
    activePredictions, setActivePredictions, selectedPredictions, setSelectedPredictions,
    clickLatest, clearSelected, clickBox
  } = useAnnotations();

  
  // Edit panel display
  const [showBoxEdit, setShowBoxEdit] = useState(false);
  
  // List filters
  const [viewFilter, setViewFilter] = useState<ViewFilter>("current");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [rejectFilter, setRejectFilter] = useState<RejectFilter>("current");

  const latestIndex = useRef<number | null>(null);



  // Update shown and selected boxes
  useEffect(() => {
    if (viewFilter === "current"){
      if (selectedSequence?.frames && selectedSequence.frames[activeFrame]){
        
        if (sourceFilter === "all" || sourceFilter === "annotation"){
          if (rejectFilter === "current") setActiveAnnotations(selectedSequence.frames[activeFrame].annotations.filter((ann: Annotation) => ann.action !== "rejected"));
          else setActiveAnnotations(selectedSequence.frames[activeFrame].annotations.filter((ann: Annotation) => ann.action === "rejected"));
        }
        else setActiveAnnotations([]);

        if (sourceFilter === "all" || sourceFilter === "prediction"){
          if (rejectFilter === "current") setActivePredictions(selectedSequence.frames[activeFrame].predictions.filter((pred: Prediction) => pred.action !== "reviewed"));
          else setActivePredictions(selectedSequence.frames[activeFrame].predictions.filter((pred: Prediction) => pred.action === "reviewed"));
        }
        else setActivePredictions([]);
      }
    }
    else {
      const newAnnotations = [];
      const newPredictions = [];
      for (const index of selectedFrames){
        if (selectedSequence){
          if (sourceFilter === "all" || sourceFilter === "annotation"){
            if (rejectFilter === "current") newAnnotations.push(...selectedSequence.frames[index].annotations.filter((ann: Annotation) => ann.action !== "rejected"));
            else newAnnotations.push(...selectedSequence.frames[index].annotations.filter((ann: Annotation) => ann.action === "rejected"));
          }
          if (sourceFilter === "all" || sourceFilter === "prediction"){
            if (rejectFilter === "current") newPredictions.push(...selectedSequence.frames[index].predictions.filter((pred: Prediction) => pred.action !== "reviewed"));
            else newPredictions.push(...selectedSequence.frames[index].predictions.filter((pred: Prediction) => pred.action === "reviewed"));
          }
        }
      }
      setActiveAnnotations(newAnnotations);
      setActivePredictions(newPredictions);
    }

  }, [viewFilter, sourceFilter, rejectFilter, activeFrame, selectedFrames, selectedSequence]);



  // Clears box selection when changing filter or frame
  useEffect(() => {
    clearSelected();
    setShowBoxEdit(false);
  },
    [viewFilter, sourceFilter, rejectFilter, activeFrame, selectedFrames]
  );

  

  // Rejects selected predictions and annotations, deletes permanently if they are already reviewed or rejected
  const handleReject = useCallback(() => {
    // Hidden model boxes can't be answered. In a blind check they stay hidden.
    const chosenPredictions = showPredictions ? selectedPredictions : [];
    if (latestIndex && latestIndex.current){
      latestIndex.current -= selectedAnnotations.length + chosenPredictions.length;
    }
    const preds = viewFilter === "current"
      ? new Map([[activeFrame, chosenPredictions]])
      : groupPreds(chosenPredictions);

    const anns = viewFilter === "current"
      ? new Map([[activeFrame, selectedAnnotations]])
      : groupAnns(selectedAnnotations);

    if (rejectFilter === "current") {
      const newAnns = new Map<number, Annotation[]>();

      for (const [frame, predictions] of preds) {
        newAnns.set(
          frame,
          predToAnn(predictions, "rejected", selectedSequence, frame)
        );
      }

      addAnnotations(newAnns);
      updateAnnotations(anns, { action: "rejected" });
    } else {
      deleteAnnotations(anns, preds);
    }
    // The model boxes are answered now, so they leave the selection. Another
    // press of Delete has nothing left to act on.
    setSelectedPredictions([]);
  }, [
    viewFilter,
    activeFrame,
    selectedPredictions,
    selectedAnnotations,
    rejectFilter,
    selectedSequence,
    showPredictions,
    addAnnotations,
    updateAnnotations,
    deleteAnnotations
  ]);



  // Approves predictions and restores rejected annotations
  const handleApprove = useCallback(() => {
    const chosenPredictions = showPredictions ? selectedPredictions : [];
    const preds = viewFilter === "current"
      ? new Map([[activeFrame, chosenPredictions]])
      : groupPreds(chosenPredictions);

    const newAnns = new Map<number, Annotation[]>();
    const selectAnns = [];

    for (const [frame, predictions] of preds) {
      const newAnn = predToAnn(predictions, "accepted", selectedSequence, frame);

      newAnns.set(frame, newAnn);
      selectAnns.push(...newAnn);
    }

    addAnnotations(newAnns);

    if (rejectFilter === "rejected") {
      const anns = viewFilter === "current"
        ? new Map([[activeFrame, selectedAnnotations]])
        : groupAnns(selectedAnnotations);

      updateAnnotations(anns, { action: "accepted" });
      setRejectFilter("current");
    }
    
    if (sourceFilter === "all") {
      setSelectedAnnotations(selectAnns);
    }
    // Same as reject: answered model boxes leave the selection, so a second
    // Enter can't accept them again.
    setSelectedPredictions([]);

  }, [
    viewFilter,
    activeFrame,
    selectedPredictions,
    selectedAnnotations,
    rejectFilter,
    sourceFilter,
    selectedSequence,
    showPredictions,
    addAnnotations,
    updateAnnotations
  ]);



  // Selects a box and updates references
  const handleSelect = useCallback((source : Annotation | Prediction, focus: boolean, index: number) => {
    if (focus) setFocusLocation({x: source.box_pct.x + source.box_pct.width/2, y: source.box_pct.y + source.box_pct.height/2});
    latestIndex.current = index;
    clickLatest.current = source;

    if (holdControl.current) clickBox(source, false);
    else clickBox(source);

  }, [clickBox, setFocusLocation]);



  // Clears index for selecting from top with arrow keys on a new frame
  useEffect(() => {
    latestIndex.current = null;
  }, [activeFrame]);



  // Resets filters when sequence changes
  useEffect(() => {
    setViewFilter("current");
    setSourceFilter("all");
    setRejectFilter("current");
  }, [selectedSequence?.sequence_id]);



  // Keyboard controls for arrow key up and down moving between boxes
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();

      // Hidden model boxes aren't in the list, so the arrows skip them too.
      const shownPredictions = showPredictions ? activePredictions : [];
      const items =
        sourceFilter === "annotation"
          ? activeAnnotations
          : sourceFilter === "prediction"
            ? shownPredictions
            : [...activeAnnotations, ...shownPredictions];

      if (items.length === 0) return;

      const direction = event.key === "ArrowUp" ? -1 : 1;

      if (latestIndex.current === null) {
        handleSelect(items[0], true, 0);
        return;
      }

      const nextIndex = latestIndex.current + direction;

      if (nextIndex < 0 || nextIndex >= items.length) return;

      handleSelect(items[nextIndex], true, nextIndex);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sourceFilter, activeAnnotations, activePredictions, showPredictions, handleSelect]);



  // Turning the model boxes off drops them from the selection, so nothing
  // hidden can be accepted or rejected.
  useEffect(() => {
    if (!showPredictions) setSelectedPredictions([]);
  }, [showPredictions]);



  // Keyboard controls for approving and rejecting and clearing
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      if (event.key === "Enter"){
          event.preventDefault();
          handleApprove();
        }
      if (event.key === "Delete" || event.key === "Backspace"){
        event.preventDefault();
        handleReject();
      }
      if (event.key === "Escape"){
        event.preventDefault();
        clearSelected();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedAnnotations, selectedPredictions, rejectFilter, viewFilter, activeFrame, handleApprove, handleReject])

  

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
    <div className="relative h-full shrink-0">
    {showBoxEdit && (
      <div className="absolute right-full top-15 mr-4 z-50 w-64">
        <BoxEdit onClose={() => setShowBoxEdit(false)} />
      </div>
    )}
    <div className="flex flex-col items-start gap-4 bg-[#141418] p-4 border-[#282830] border-l border-solid w-70 h-full overflow-y-scroll shrink-0 scrollbar-none">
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
        <div className="flex gap-1 w-full">
          {(["current", "rejected"] as RejectFilter[]).map((f) => (
            <button
              key={f}
              onClick={() => setRejectFilter(f)}
              className={`flex-1 px-2 h-7 rounded-md text-[11px] font-['Inter:Medium'] font-medium transition-colors whitespace-nowrap ${
                rejectFilter === f
                  ? "bg-[#282830] text-[#f1f1f4]"
                  : "text-[#626272] hover:text-[#9e9eaf] hover:bg-[#1c1c22]"
              }`}
            >
              {f === "current" ? "Current" : "Rejected"}
            </button>
          ))}
        </div>
        {viewFilter === "selected" &&
          <p className="font-['Inter:Regular'] text-[#626272] text-[10px] text-center">
            Showing from selected dates
          </p>
        }
        <p
          className="font-['Inter:Regular'] text-[#626272] text-[10px] leading-relaxed"
          title="Keyboard shortcuts for the selected box"
        >
          ↑ ↓ move · Enter approve · Del reject · Esc deselect
        </p>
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
          {activeAnnotations.map((ann, i) => (
            <BoxButton 
              key={i} 
              source={ann} 
              activeButtonRef={activeButtonRef} 
              select={handleSelect} 
              index={i} 
              handleApprove={handleApprove} 
              handleReject={handleReject} 
              setShowBoxEdit={setShowBoxEdit}
            />
          ))
        }
        </div>
      </div>
    }


      {sourceFilter === "all" && showPredictions && <div className="bg-[#282830] w-full h-px shrink-0" />}


      {showPredictions && (sourceFilter === "all" || sourceFilter === "prediction") &&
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
          {activePredictions.map((pred, i) => (
            <BoxButton 
              key={i} 
              source={pred} 
              activeButtonRef={activeButtonRef} 
              select={handleSelect} 
              index={i} 
              handleApprove={handleApprove} 
              handleReject={handleReject} 
              setShowBoxEdit={setShowBoxEdit}
            />
          ))}
        </div>
      </div>
      }
    </div>
    </div>
  );
}