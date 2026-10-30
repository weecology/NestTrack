import { createContext, useContext, useState, type ReactNode } from "react";
import type { Annotation, focusCoords, Prediction, Sequence } from "~/types/sequence";

// Would it be helpful to separate these contexts and hooks into their own files?


interface SequenceContextType {
  selectedSequence: Sequence | null;
  setSelectedSequence: React.Dispatch<React.SetStateAction<Sequence | null>>;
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

  selectedAnnotations: number[];
  setSelectedAnnotations: React.Dispatch<React.SetStateAction<number[]>>;

  activePredictions: Prediction[];
  setActivePredictions: React.Dispatch<React.SetStateAction<Prediction[]>>;

  selectedPredictions: number[];
  setSelectedPredictions: React.Dispatch<React.SetStateAction<number[]>>;
}

interface ViewerContextType {
  focusLocation: focusCoords | null;
  setFocusLocation: React.Dispatch<React.SetStateAction<focusCoords | null>>;
}


const SequenceContext = createContext<SequenceContextType | null>(null);
const TimelineContext = createContext<TimelineContextType | null>(null);
const AnnotationContext = createContext<AnnotationContextType | null>(null);
const ViewerContext = createContext<ViewerContextType | null>(null);


export function SequenceProvider({children}: {children: ReactNode}){
  const [selectedSequence, setSelectedSequence] = useState<Sequence | null>(null);

  return (
    <SequenceContext.Provider value={{selectedSequence, setSelectedSequence}}>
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
  const [selectedAnnotations, setSelectedAnnotations] = useState<number[]>([]);

  const [activePredictions, setActivePredictions] = useState<Prediction[]>([]);
  const [selectedPredictions, setSelectedPredictions] = useState<number[]>([]);

  return (
    <AnnotationContext.Provider value={{
      activeAnnotations, setActiveAnnotations,
      selectedAnnotations, setSelectedAnnotations,
      activePredictions, setActivePredictions,
      selectedPredictions, setSelectedPredictions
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
  const [placingAnnotations, setPlacingAnnotations] = useState(false);
  const [focusLocation, setFocusLocation] = useState<focusCoords | null>(null);

  return (
    <ViewerContext.Provider value={{focusLocation, setFocusLocation}}>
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