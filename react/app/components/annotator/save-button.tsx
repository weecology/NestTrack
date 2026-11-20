import { useEffect, useMemo, useState } from "react";
import { saveAnnotations, savedFrames } from "~/services/annotations";
import { useSequence } from "./contexts/useSequence";
import { useViewer } from "./contexts/useViewer";

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "failed"; reason: string };

// Sends the boxes on screen to the API as a new save, and says whether it
// worked. Also tracks whether there are edits since the last save, so leaving
// the page can ask first.
export function SaveButton() {
  const { selectedSequence, hasUnsaved, setHasUnsaved } = useSequence();
  const { showPredictions } = useViewer();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [openedAt, setOpenedAt] = useState(() => new Date());
  const [lastSaved, setLastSaved] = useState("");

  const current = useMemo(
    () => (selectedSequence ? JSON.stringify(savedFrames(selectedSequence)) : ""),
    [selectedSequence]
  );

  // A newly opened sequence starts the clock over, and whatever it loaded
  // with counts as saved.
  const sequenceId = selectedSequence?.sequence_id;
  useEffect(() => {
    setOpenedAt(new Date());
    setLastSaved(current);
    setStatus({ kind: "idle" });
  }, [sequenceId]);

  useEffect(() => {
    setHasUnsaved(current !== lastSaved);
  }, [current, lastSaved]);

  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);

  const save = async () => {
    if (!selectedSequence || status.kind === "saving") return;
    const frames = savedFrames(selectedSequence);
    setStatus({ kind: "saving" });
    try {
      await saveAnnotations(selectedSequence.sequence_id, {
        schema_version: "0.2.0",
        sequence_id: selectedSequence.sequence_id,
        session: {
          opened_at: openedAt.toISOString(),
          submitted_at: new Date().toISOString(),
          pre_labels_shown: showPredictions,
        },
        frames,
      });
      setLastSaved(JSON.stringify(frames));
      setStatus({ kind: "saved", at: new Date() });
    } catch (error) {
      setStatus({ kind: "failed", reason: error instanceof Error ? error.message : String(error) });
    }
  };

  const message =
    status.kind === "saving" ? "Saving..."
    : status.kind === "failed" ? `Save failed: ${status.reason}`
    : hasUnsaved ? "Unsaved changes"
    : status.kind === "saved" ? `Saved at ${status.at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
    : "";

  return (
    <div className="flex flex-row items-center gap-2 min-w-0">
      {message && (
        <p
          className="text-[12px] truncate"
          style={{ color: status.kind === "failed" ? "#f87171" : "#626272" }}
          title={message}
        >
          {message}
        </p>
      )}
      <button
        className="flex items-center bg-[#1c1c22] hover:bg-[#26262e] disabled:opacity-50 px-2.5 py-1 border border-[#282830] border-solid rounded-md transition-colors shrink-0"
        style={{ color: "#f1f1f4" }}
        onClick={save}
        disabled={!selectedSequence || status.kind === "saving"}
      >
        <p className="font-['Inter:Medium'] font-medium text-[12px] whitespace-nowrap">Save</p>
      </button>
    </div>
  );
}
