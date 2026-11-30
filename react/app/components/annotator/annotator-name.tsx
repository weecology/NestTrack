import { useState, type FormEvent } from "react";
import { cleanName, NAME_RULE } from "~/services/annotator";
import { copyDraft, draftSequenceIds } from "~/services/draft";
import type { OpenInfo } from "~/services/openSequence";
import { useSequence } from "./contexts/useSequence";

// A save's time the way the card shows it, like "Nov 20, 3:14 PM".
function when(time: string): string {
  return new Date(time).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// What opened, in plain words. A misspelled name looks exactly like a spot
// nobody has touched, so this says whose save is on screen, and who else has
// saves here when you have none.
function loadedNotes(info: OpenInfo): { text: string; warn?: boolean }[] {
  const notes: { text: string; warn?: boolean }[] = [];
  if (info.restoredFrom) {
    notes.push({ text: `Your unsaved changes from ${when(info.restoredFrom)} were put back.` });
  }
  if (info.newerSaveAt) {
    notes.push({ text: `You saved this spot somewhere else since, on ${when(info.newerSaveAt)}. Discard opens that save.`, warn: true });
  }
  if (info.draftSetAside) {
    notes.push({ text: "Unsaved changes here couldn't be put back, because this spot's dates or model boxes changed.", warn: true });
  }
  if (info.savedAt) {
    notes.push({ text: `Your last save here: ${when(info.savedAt)}.` });
  } else {
    notes.push({ text: `No save under ${info.annotator} here yet.` });
    if (info.others && info.others.length > 0) {
      notes.push({ text: `Saves here: ${info.others.join(", ")}.` });
    }
  }
  if (info.missingDay) {
    notes.push({ text: `No flight on ${info.missingDay} here. Showing the first date.`, warn: true });
  }
  return notes;
}

// The annotator's name, in a card under the Dropbox card. There are no
// accounts, so this name is who you are: it goes on every save, and your own
// saves are the ones that open.
export function AnnotatorName() {
  const { annotator, setAnnotator, selectedSequence, openInfo, hasUnsaved, draftKept } = useSequence();
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const cleaned = cleanName(typed);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!cleaned) {
      setProblem(NAME_RULE);
      return;
    }

    if (annotator && cleaned !== annotator) {
      // A new name loads the open sequence again as the new person, so
      // changes the browser couldn't keep would be gone.
      if (selectedSequence && hasUnsaved && !draftKept &&
          !window.confirm("This browser couldn't keep your unsaved changes, and changing the name reloads this sequence. Change it anyway?")) {
        return;
      }

      // Unsaved changes are kept under the name they were made with, on every
      // sequence, not only the open one. They stay behind under the old name
      // unless this is the same person fixing a typo and they bring them along.
      const kept = [...draftSequenceIds(annotator)];
      if (kept.length > 0) {
        const where = kept.length === 1 ? "1 sequence" : `${kept.length} sequences`;
        const bring = window.confirm(
          `You have unsaved changes on ${where} under "${annotator}". Bring them along to "${cleaned}"?\n\n` +
          `OK if you are fixing your own name.\n` +
          `Cancel if you are a different person. They stay kept under "${annotator}".`
        );
        if (bring) {
          const leftBehind = kept.filter((sequenceId) => !copyDraft(sequenceId, annotator, cleaned));
          if (leftBehind.length > 0) {
            window.alert(`"${cleaned}" already has unsaved changes on ${leftBehind.join(", ")}, so those weren't brought along. Yours are still kept under "${annotator}".`);
          }
        }
      }
    }

    setAnnotator(cleaned);
    setEditing(false);
    setProblem(null);
  };

  if (!annotator || editing) {
    return (
      <form onSubmit={submit} className="flex w-full flex-col gap-1.5 rounded-md border border-[#282830] bg-[#1c1c22] px-3 py-2">
        <label htmlFor="annotator-name" className="text-[11px] text-[#626272]">Your name</label>
        {/* A darker box than the card it sits in, so it reads as a place to type. */}
        <input
          id="annotator-name"
          className="input-class"
          style={{ background: "#141418" }}
          placeholder="Type your name"
          value={typed}
          onChange={(event) => { setTyped(event.target.value); setProblem(null); }}
          maxLength={60}
          autoComplete="off"
          autoFocus={editing}
        />
        {cleaned && cleaned !== typed && (
          <p className="text-[11px] text-[#626272]">Kept as {cleaned}</p>
        )}
        {problem && <p className="text-[12px] text-[#f08080]">{problem}</p>}
        <div className="flex gap-3">
          <button type="submit" className="text-[12px] text-[#f1f1f4] hover:underline">
            Set name
          </button>
          {annotator && (
            <button
              type="button"
              onClick={() => { setEditing(false); setProblem(null); }}
              className="text-[12px] text-[#8a8a9a] hover:text-[#f1f1f4] transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
        {!annotator && (
          <p className="text-[11px] text-[#626272]">
            It goes on your saves, and your own saves are the ones that open. Use the same name every time.
          </p>
        )}
      </form>
    );
  }

  // Only say what was loaded when it was loaded under the name showing.
  const notes = selectedSequence && openInfo && openInfo.annotator === annotator ? loadedNotes(openInfo) : [];

  return (
    <div className="flex w-full flex-col gap-1 rounded-md border border-[#282830] bg-[#1c1c22] px-3 py-2">
      <p className="text-[11px] text-[#626272]">Annotating as</p>
      <p className="truncate text-[13px] font-medium text-[#f1f1f4]" title={annotator}>
        {annotator}
      </p>
      <button
        onClick={() => { setTyped(annotator); setProblem(null); setEditing(true); }}
        className="self-start text-[12px] text-[#8a8a9a] hover:text-[#f1f1f4] transition-colors"
      >
        Change
      </button>
      {notes.map((note) => (
        <p key={note.text} className="text-[11px]" style={{ color: note.warn ? "#f59e0b" : "#626272" }}>
          {note.text}
        </p>
      ))}
    </div>
  );
}
