import { createContext, useContext, useEffect, useState, type ReactNode } from "react";


type ViewerMode = "select" | "edit" | "add"

interface ViewerContextType {
  focusLocation: {x: number; y: number} | null;
  setFocusLocation: React.Dispatch<React.SetStateAction<{x: number; y: number} | null>>;

  viewerMode: ViewerMode;
  setViewerMode: React.Dispatch<React.SetStateAction<ViewerMode>>;

  // Whether the model's boxes are on screen. On by default; a save records it
  // as session.pre_labels_shown.
  showPredictions: boolean;
  setShowPredictions: React.Dispatch<React.SetStateAction<boolean>>;

}

const ViewerContext = createContext<ViewerContextType | null>(null);


// The Model boxes switch is remembered for this tab only. A refresh now puts
// you straight back on the photo, and in the middle of a blind check that
// must not turn the model's boxes back on. A new tab starts with them on.
const MODEL_BOXES_KEY = "nesttrack.modelBoxes";

function rememberedModelBoxes(): boolean {
  try {
    return window.sessionStorage.getItem(MODEL_BOXES_KEY) !== "off";
  } catch {
    return true;
  }
}


export function ViewerProvider({children}: {children: ReactNode}){
  const [focusLocation, setFocusLocation] = useState<{x: number; y: number} | null>(null);
  const [viewerMode, setViewerMode] = useState<ViewerMode>("edit");
  const [showPredictions, setShowPredictions] = useState(rememberedModelBoxes);


  useEffect(() => {
    try {
      window.sessionStorage.setItem(MODEL_BOXES_KEY, showPredictions ? "on" : "off");
    } catch {
      // Storage is blocked. The switch still works; it just resets on a refresh.
    }
  }, [showPredictions]);



  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (viewerMode !== "edit"){
          setViewerMode("edit");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewerMode])

  return (
    <ViewerContext.Provider value={{
      focusLocation, setFocusLocation,
      viewerMode, setViewerMode,
      showPredictions, setShowPredictions,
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