import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { Annotation, Prediction } from "~/types/sequence";

interface AnnotationContextType {
  activeAnnotations: Annotation[];
  setActiveAnnotations: React.Dispatch<React.SetStateAction<Annotation[]>>;
  selectedAnnotations:  Annotation[];
  selectedAnnotationSet: Set<string>;
  setSelectedAnnotations: React.Dispatch<React.SetStateAction<Annotation[]>>;


  activePredictions: Prediction[];
  setActivePredictions: React.Dispatch<React.SetStateAction<Prediction[]>>;
  selectedPredictions: Prediction[];
  selectedPredictionSet: Set<string>;
  setSelectedPredictions: React.Dispatch<React.SetStateAction<Prediction[]>>;

  clickLatest: React.RefObject<Annotation | Prediction | null>;
  clickBox: (box: Annotation | Prediction, clear?: boolean) => void
  clearSelected: () => void;

}



const AnnotationContext = createContext<AnnotationContextType | null>(null);

export function AnnotationProvider({children}: {children: ReactNode}){
  const [activeAnnotations, setActiveAnnotations] = useState<Annotation[]>([]);
  const [selectedAnnotations, setSelectedAnnotations] = useState<Annotation[]>([]);

  const [activePredictions, setActivePredictions] = useState<Prediction[]>([]);
  const [selectedPredictions, setSelectedPredictions] = useState<Prediction[]>([]);

  const selectedAnnotationSet = useMemo(
    () => new Set(selectedAnnotations.map(a => a.annotation_id)),
    [selectedAnnotations]
  );

  const selectedPredictionSet = useMemo(
    () => new Set(selectedPredictions.map(p => p.prediction_id)),
    [selectedPredictions]
  );

  const clickLatest = useRef<Annotation | Prediction>(null);

  const clickBox = useCallback(
    (box: Prediction | Annotation, clear: boolean = true) => {
      if (box.type === "annotation") {
        if (clear) setSelectedPredictions([]);

        setSelectedAnnotations(prev => {
          const exists = prev.some(
            a => a.annotation_id === box.annotation_id
          );

          if (clear) return exists ? [] : [box];

          return exists
            ? prev.filter(a => a.annotation_id !== box.annotation_id)
            : [box, ...prev];
        });
      } else {
        if (clear) setSelectedAnnotations([]);

        setSelectedPredictions(prev => {
          const exists = prev.some(
            p => p.prediction_id === box.prediction_id
          );

          if (clear) return exists ? [] : [box];

          return exists
            ? prev.filter(p => p.prediction_id !== box.prediction_id)
            : [box, ...prev];
        });
      }
    },
    []
  );

  const clearSelected = () => {
    setSelectedAnnotations([]);
    setSelectedPredictions([]);
  }

  


  return (
    <AnnotationContext.Provider value={{
      activeAnnotations, setActiveAnnotations,
      selectedAnnotations, selectedAnnotationSet, setSelectedAnnotations,
      activePredictions, setActivePredictions,
      selectedPredictions, selectedPredictionSet, setSelectedPredictions,
      clickLatest,
      clickBox,
      clearSelected, 
    }}>
      {children}
    </AnnotationContext.Provider>
  );
}

export function useAnnotations() {
  const context = useContext(AnnotationContext);

  if (!context) {
    throw new Error("useAnnotations must be used within a AnnotationProvider");
  }

  return context;
}