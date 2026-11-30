import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Annotation, Prediction, Sequence } from "~/types/sequence";
import { boxesText, savedFrames } from "~/services/annotations";
import { rememberName, rememberedName } from "~/services/annotator";
import type { OpenInfo } from "~/services/openSequence";


// Where opening the sequence named in the link stands. The annotator page
// shows this in place of "No sequence selected".
export type OpenStatus =
  | { kind: "idle" }
  | { kind: "opening"; id: string }
  | { kind: "need-name"; id: string }
  | { kind: "need-dropbox"; id: string }
  | { kind: "failed"; id: string; message: string }
  | { kind: "open" };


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
  markViewed: (sequenceId: string, frameIndex: number) => void

  // The annotator's name, cleaned (see services/annotator.ts). "" until they
  // set one. Setting it also has the browser remember it.
  annotator: string;
  setAnnotator: (name: string) => void;

  // Whose spot is on screen, what Dropbox has for it, and when it was opened.
  // Set together with selectedSequence, and null when no spot is open.
  openInfo: OpenInfo | null;
  setOpenInfo: React.Dispatch<React.SetStateAction<OpenInfo | null>>;

  openStatus: OpenStatus;
  setOpenStatus: React.Dispatch<React.SetStateAction<OpenStatus>>;

  // The boxes on screen, as the text of a save's frames.
  current: string;
  // True when the boxes on screen differ from what Dropbox has.
  hasUnsaved: boolean;

  // False when the browser couldn't keep the unsaved work (its storage is
  // blocked or full), so leaving the page really would lose it.
  draftKept: boolean;
  setDraftKept: React.Dispatch<React.SetStateAction<boolean>>;

  // Loads the sequence in the link again from Dropbox. Discard uses this.
  reopenCount: number;
  reopen: () => void;

  // Goes up when a draft for a sequence that isn't on screen was written or
  // removed, so the dots in the sequence list get read again.
  draftsVersion: number;
  noteDraftsChanged: () => void;
}


const SequenceContext = createContext<SequenceContextType | null>(null);

export function SequenceProvider({children}: {children: ReactNode}){
  const [selectedSequence, setSelectedSequence] = useState<Sequence | null>(null);
  const [activeFrame, setActiveFrame] = useState(0);
  const [selectedFrames, setSelectedFrames] = useState<number[]>([]);

  const [annotator, setAnnotatorName] = useState(rememberedName);
  const [openInfo, setOpenInfo] = useState<OpenInfo | null>(null);
  const [openStatus, setOpenStatus] = useState<OpenStatus>({ kind: "idle" });
  const [draftKept, setDraftKept] = useState(true);
  const [reopenCount, setReopenCount] = useState(0);

  const setAnnotator = useCallback((name: string) => {
    rememberName(name);
    setAnnotatorName(name);
  }, []);

  const reopen = useCallback(() => setReopenCount((count) => count + 1), []);

  const [draftsVersion, setDraftsVersion] = useState(0);
  const noteDraftsChanged = useCallback(() => setDraftsVersion((version) => version + 1), []);

  // Unsaved is worked out from the boxes themselves, not tracked by hand, so
  // undoing a change by hand counts as saved again. The baseline arrives in
  // the same update as the sequence, so the two never describe different spots.
  const current = useMemo(
    () => (selectedSequence ? boxesText(savedFrames(selectedSequence)) : ""),
    [selectedSequence]
  );

  // Marks a date as looked at once its photo is on screen. Goes by id and
  // frame_index, not position, so a photo that finishes loading after
  // another spot opened can't mark a date on the wrong spot.
  const markViewed = useCallback((sequenceId: string, frameIndex: number) => {
    setSelectedSequence(prev => {
      if (!prev || prev.sequence_id !== sequenceId) return prev;
      const frame = prev.frames.find(f => f.frame_index === frameIndex);
      if (!frame || frame.viewed) return prev;
      return {
        ...prev,
        frames: prev.frames.map(f => f === frame ? { ...f, viewed: true } : f)
      };
    });
  }, []);
  const hasUnsaved = selectedSequence !== null && openInfo !== null && current !== openInfo.baseline;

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

          // A model box whose answer gets deleted is unanswered again, so it
          // goes back to the list instead of hiding with no verdict.
          const unanswered = new Set(
            frame.annotations
              .filter(a => annIds.has(a.annotation_id) && a.from_prediction !== null)
              .map(a => a.from_prediction)
          );

          return {
            ...frame,
            annotations: frame.annotations.filter(
              a => !annIds.has(a.annotation_id)
            ),
            predictions: frame.predictions
              .filter(p => !predIds.has(p.prediction_id))
              .map(p => unanswered.has(p.prediction_id) ? { ...p, action: "" } : p)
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
      addAnnotations, updateAnnotations, deleteAnnotations, markViewed,
      annotator, setAnnotator,
      openInfo, setOpenInfo,
      openStatus, setOpenStatus,
      current, hasUnsaved,
      draftKept, setDraftKept,
      reopenCount, reopen,
      draftsVersion, noteDraftsChanged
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