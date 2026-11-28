import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Annotation, Prediction, Sequence } from "~/types/sequence";


interface SequenceContextType {
  selectedSequence: Sequence | null;
  setSelectedSequence: React.Dispatch<React.SetStateAction<Sequence | null>>;

  activeFrame: number;
  setActiveFrame: React.Dispatch<React.SetStateAction<number>>;

  selectedFrames: number[];
  setSelectedFrames: React.Dispatch<React.SetStateAction<number[]>>;

  holdControl: React.RefObject<boolean>;
  holdShift: React.RefObject<boolean>;

  addAnnotations: (ann: Map<number, Annotation[]>) => void
  updateAnnotations: (ann: Map<number, Annotation[]>, updates: Partial<Annotation> | ((annotation: Annotation) => Partial<Annotation>)) => void
  deleteAnnotations: (ann: Map<number, Annotation[]>, pred: Map<number, Prediction[]>) => void

  // True when the boxes on screen differ from the last save (set by SaveButton).
  hasUnsaved: boolean;
  setHasUnsaved: React.Dispatch<React.SetStateAction<boolean>>;
}


const SequenceContext = createContext<SequenceContextType | null>(null);

export function SequenceProvider({children}: {children: ReactNode}){
  const [selectedSequence, setSelectedSequence] = useState<Sequence | null>(null);
  const [activeFrame, setActiveFrame] = useState(0);
  const [selectedFrames, setSelectedFrames] = useState<number[]>([]);
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const holdControl = useRef(false);
  const holdShift = useRef(false);


  const addAnnotations = (ann: Map<number, Annotation[]>) => {
    setSelectedSequence(prev => {
      if (!prev) return prev;

      return {
        ...prev,
        frames: prev.frames.map((frame, i) => {
          const addAnns = ann.get(i);
          if (!addAnns?.length) return frame;

          return {
            ...frame,
            annotations: [...frame.annotations, ...addAnns]
          };
        })
      };
    });
  };

  const updateAnnotations = (ann: Map<number, Annotation[]>, updates: Partial<Annotation> | ((annotation: Annotation) => Partial<Annotation>)) => {
    setSelectedSequence(prev => {
      if (!prev) return prev;

      return {
        ...prev,
        frames: prev.frames.map((frame, i) => {
          const selectedAnns = ann.get(i);

          if (!selectedAnns?.length) return frame;

          const updatesById = new Map(
            selectedAnns.map(a => [
              a.annotation_id,
              typeof updates === "function"
                ? updates(a)
                : updates
            ])
          );

          return {
            ...frame,
            annotations: frame.annotations.map(a => {
              const update = updatesById.get(a.annotation_id);

              return update ? { ...a, ...update } : a;
            })
          };
        })
      };
    });
  };

  const deleteAnnotations = (ann: Map<number, Annotation[]>, pred: Map<number, Prediction[]>) => {
    setSelectedSequence(prev => {
      if (!prev) return prev;

      return {
        ...prev,
        frames: prev.frames.map((frame, i) => {
          const selectedAnns = ann.get(i);
          const selectedPreds = pred.get(i);

          if (!selectedAnns?.length && !selectedPreds?.length) {
            return frame;
          }

          const annIds = new Set(
            selectedAnns?.map(a => a.annotation_id) ?? []
          );

          const predIds = new Set(
            selectedPreds?.map(p => p.prediction_id) ?? []
          );

          return {
            ...frame,
            annotations: frame.annotations.filter(
              a => !annIds.has(a.annotation_id)
            ),
            predictions: frame.predictions.filter(
              p => !predIds.has(p.prediction_id)
            )
          };
        })
      };
    });
  };



  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control"){
        holdControl.current = true;
      }

      if (event.key === "Shift"){
        holdShift.current = true;
      }
    };

    const handleKeyUp = (event : KeyboardEvent) => {
      if (event.key === "Control"){
        holdControl.current = false;
      }

      if (event.key === "Shift"){
        holdShift.current = false;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp)

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  return (
    <SequenceContext.Provider value={{
      selectedSequence, setSelectedSequence,
      holdControl, holdShift,
      activeFrame, setActiveFrame,
      selectedFrames, setSelectedFrames,
      addAnnotations, updateAnnotations, deleteAnnotations,
      hasUnsaved, setHasUnsaved
    }}>
      {children}
    </SequenceContext.Provider>
  );
}

export function useSequence() {
  const context = useContext(SequenceContext);

  if (!context) {
    throw new Error("useSequence must be used within a SequenceProvider");
  }

  return context;
}