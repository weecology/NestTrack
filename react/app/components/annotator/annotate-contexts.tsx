import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Annotation, focusCoords, Prediction, Sequence } from "~/types/sequence";

// Would it be helpful to separate these contexts and hooks into their own files?
type ViewerMode = "select" | "edit" | "add"

interface SequenceContextType {
  selectedSequence: Sequence | null;
  setSelectedSequence: React.Dispatch<React.SetStateAction<Sequence | null>>;

  holdControl: React.RefObject<boolean>;
  holdShift: React.RefObject<boolean>;
}

interface TimelineContextType {
  activeFrame: number;
  setActiveFrame: React.Dispatch<React.SetStateAction<number>>;

  selectedFrames: number[];
  setSelectedFrames: React.Dispatch<React.SetStateAction<number[]>>;
}

interface AnnotationContextType {
  activeAnnotations: Annotation[];
  setActiveAnnotations: React.Dispatch<React.SetStateAction<Annotation[]>>;
  selectedAnnotations: Annotation[];
  selectedAnnotationSet: Set<Annotation>;
  clickAnnotation: (ann : Annotation, clear? : boolean) => void;


  activePredictions: Prediction[];
  setActivePredictions: React.Dispatch<React.SetStateAction<Prediction[]>>;
  selectedPredictions: Prediction[];
  selectedPredictionSet: Set<Prediction>;
  clickPrediction: (pred : Prediction, clear? : boolean) => void;

  clickLatest: React.RefObject<Annotation | Prediction | null>;
}

interface ViewerContextType {
  focusLocation: focusCoords | null;
  setFocusLocation: React.Dispatch<React.SetStateAction<focusCoords | null>>;

  viewerMode : ViewerMode;
  setViewerMode: React.Dispatch<React.SetStateAction<ViewerMode>>;

}


const SequenceContext = createContext<SequenceContextType | null>(null);
const TimelineContext = createContext<TimelineContextType | null>(null);
const AnnotationContext = createContext<AnnotationContextType | null>(null);
const ViewerContext = createContext<ViewerContextType | null>(null);


export function SequenceProvider({children}: {children: ReactNode}){
  const [selectedSequence, setSelectedSequence] = useState<Sequence | null>(null);
  const holdControl = useRef(false);
  const holdShift = useRef(false);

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
      holdControl, holdShift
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



export function TimelineProvider({children}: {children: ReactNode}){
  const [activeFrame, setActiveFrame] = useState(0);
  const [selectedFrames, setSelectedFrames] = useState<number[]>([]);

  return (
    <TimelineContext.Provider value={{
      activeFrame, setActiveFrame,
      selectedFrames, setSelectedFrames
    }}>
      {children}
    </TimelineContext.Provider>
  );
}

export function useTimeline() {
  const context = useContext(TimelineContext);

  if (!context) {
    throw new Error("useTimeline must be used within a TimelineProvider");
  }

  return context;
}



export function AnnotationProvider({children}: {children: ReactNode}){
  const [activeAnnotations, setActiveAnnotations] = useState<Annotation[]>([]);
  const [selectedAnnotations, setSelectedAnnotations] = useState<Annotation[]>([]);
  const selectedAnnotationSet = useMemo(() => new Set(selectedAnnotations), [selectedAnnotations]);

  const [activePredictions, setActivePredictions] = useState<Prediction[]>([]);
  const [selectedPredictions, setSelectedPredictions] = useState<Prediction[]>([]);
  const selectedPredictionSet = useMemo(() => new Set(selectedPredictions), [selectedPredictions]);

  const clickLatest = useRef<Annotation | Prediction>(null);

  const clickAnnotation = (ann : Annotation, clear : boolean = false) => {
    if (clear) {
      if (selectedAnnotationSet.has(ann)) setSelectedAnnotations([]);
      else setSelectedAnnotations([ann]);
    } 
    else if (selectedAnnotationSet.has(ann)) setSelectedAnnotations(selectedAnnotations.filter((a : Annotation) => a !== ann)); 
    else setSelectedAnnotations([ann, ...selectedAnnotations])
  }
  const clickPrediction = (pred : Prediction, clear : boolean = false) => {
    if (clear){
      if (selectedPredictionSet.has(pred)) setSelectedPredictions([]);
      else setSelectedPredictions([pred]);
    }
    else if (selectedPredictionSet.has(pred)) setSelectedPredictions(selectedPredictions.filter((p : Prediction) => p !== pred));
    else setSelectedPredictions([pred, ...selectedPredictions]);
  }


  return (
    <AnnotationContext.Provider value={{
      activeAnnotations, setActiveAnnotations,
      selectedAnnotations, selectedAnnotationSet,
      clickAnnotation,
      activePredictions, setActivePredictions,
      selectedPredictions, selectedPredictionSet,
      clickPrediction,
      clickLatest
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

export function ViewerProvider({children}: {children: ReactNode}){
  const [focusLocation, setFocusLocation] = useState<focusCoords | null>(null);
  const [viewerMode, setViewerMode] = useState<ViewerMode>("edit");

  return (
    <ViewerContext.Provider value={{
      focusLocation, setFocusLocation,
      viewerMode, setViewerMode,
    }}>
      {children}
    </ViewerContext.Provider>
  );
}

export function useViewer() {
  const context = useContext(ViewerContext);

  if (!context) {
    throw new Error("useViewer must be used within a ViewerProvider");
  }

  return context;
}

export function AnnotatorProvider({children}: {children: ReactNode}) {
  return (
    <SequenceProvider>
      <TimelineProvider>
        <AnnotationProvider>
          <ViewerProvider>
            {children}
          </ViewerProvider>
        </AnnotationProvider>
      </TimelineProvider>
    </SequenceProvider>
  );
}


export function useSelectSequence() {
  const { setSelectedSequence } = useSequence();

  const { setActiveFrame, setSelectedFrames } = useTimeline();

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