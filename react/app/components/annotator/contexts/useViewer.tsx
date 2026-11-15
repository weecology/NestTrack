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


export function ViewerProvider({children}: {children: ReactNode}){
  const [focusLocation, setFocusLocation] = useState<{x: number; y: number} | null>(null);
  const [viewerMode, setViewerMode] = useState<ViewerMode>("edit");
  const [showPredictions, setShowPredictions] = useState(true);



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