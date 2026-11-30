
import { useEffect, useMemo, useState } from "react";
import type { Annotation } from "~/types/sequence";
import { useAnnotations } from "./contexts/useAnnotations";
import { useSequence } from "./contexts/useSequence";
import { groupAnns } from "~/services/annIds";
import { hasArea, trimToImage } from "~/services/annotations";
import { SPECIES } from "~/config/settings";

interface BoxEditProps {
  onClose: () => void;
}

type EditableField = "label" | "action" | "track_id" | "note" | "species";

type AnnotationDraft = Partial<Pick<Annotation, EditableField>> & {
  box_pct?: Annotation["box_pct"];
};

type CommonValue = {
  value: string;
  mixed: boolean;
};


export function BoxEdit({ onClose }: BoxEditProps) {
  const { selectedAnnotationSet } = useAnnotations();
  const { updateAnnotations, selectedSequence } = useSequence();

  // Draft of edits
  const [draft, setDraft] = useState<AnnotationDraft>({});
  
  // Empties draft if selection changes
  const selectionKey = useMemo(
    () => [...selectedAnnotationSet].sort().join("|"),
    [selectedAnnotationSet]
  );

  useEffect(() => {
    setDraft({});
  }, [selectionKey]);


  // Current updated annotations based off of ids
  const currentAnnotations = useMemo(() => {  
    if (!selectedSequence) return [];

    return selectedSequence.frames.flatMap(frame =>
      frame.annotations.filter(ann =>
        selectedAnnotationSet.has(ann.annotation_id)
      )
    );
  }, [selectedSequence, selectedAnnotationSet]);


  // Whether selection size is one, used to enable box_pct editing
  const singleSelection = currentAnnotations.length === 1;


  // Get the common value across selected annotations
  const commonValue = <K extends EditableField>(key: K): CommonValue => {
    if (currentAnnotations.length === 0) {
      return { value: "", mixed: false };
    }

    const first = currentAnnotations[0][key];

    const mixed = !currentAnnotations.every(
      ann => ann[key] === first
    );

    return {
      value: mixed ? "" : String(first ?? ""),
      mixed,
    };
  };


  // Current shown values, draft has priority
  const getValue = (key: EditableField): CommonValue => {
    if (Object.prototype.hasOwnProperty.call(draft, key)) {
      return {
        value: String(draft[key] ?? ""),
        mixed: false,
      };
    }

    return commonValue(key);
  };


  // Updates draft field
  const updateField = <K extends EditableField>(
    field: K,
    value: Annotation[K]
  ) => {
    setDraft(prev => ({
      ...prev,
      [field]: value,
    }));
  };


  // Update draft coordinates
  const updateCoordinate = (
    coordinate: keyof Annotation["box_pct"],
    value: number
  ) => {
    if (!singleSelection || !Number.isFinite(value)) return;

    setDraft(prev => ({
      ...prev,
      box_pct: {
        ...currentAnnotations[0].box_pct,
        ...prev.box_pct,
        [coordinate]: value,
      },
    }));
  };


  // Apply all changes at once
  const handleApply  = () => {
    if (currentAnnotations.length === 0) {
      onClose();
      return;
    }

    const changes = { ...draft };

    if (Object.prototype.hasOwnProperty.call(changes, "track_id")) {
      if (changes.track_id === "") {
        changes.track_id = null;
      }
    }

    // Typed coordinates get cut to the image. Ones that leave no box at all
    // (a zero or negative size, or entirely off the photo) are ignored, and
    // the box keeps where it was.
    if (changes.box_pct) {
      const trimmed = trimToImage(changes.box_pct);
      if (hasArea(trimmed)) changes.box_pct = trimmed;
      else delete changes.box_pct;
    }

    if (Object.keys(changes).length > 0) {
      updateAnnotations(
        groupAnns(currentAnnotations),
        changes
      );
    }

    setDraft({});
    onClose();
  };



  if (currentAnnotations.length === 0){
    onClose();
  }
  return (
    <div className="flex flex-col gap-3 p-3 bg-[#141418] border border-[#282830] rounded-lg w-full">

      {/* Header */}
      <div className="flex justify-between items-center">
        <p className="text-xs font-semibold text-[#f1f1f4]">
          Edit Annotations
        </p>

        <button
          onClick={onClose}
          className="text-[#626272] hover:text-[#f1f1f4] text-xs"
        >
          ✕
        </button>
      </div>

      <p className="text-[10px] text-[#626272]">
        Editing {currentAnnotations.length} annotation
        {currentAnnotations.length !== 1 ? "s" : ""}
      </p>

      {/* Label */}
      <div className="flex flex-col gap-1">
        <label className="label-class">Label</label>
        <select
          className="input-class"
          value={getValue("label").value}
          onChange={e =>
            updateField("label", e.target.value as Annotation["label"])
          }
        >
          <option value="" disabled>Mixed Values</option>
          <option value="bird">Bird</option>
          <option value="nest">Nest</option>
        </select>
      </div>

      {/* Species */}
      <div className="flex flex-col gap-1">
        <label className="label-class">Species</label>
        <select
          className="input-class"
          value={getValue("species").mixed ? "Mixed values" : getValue("species").value}
          onChange={e => updateField("species", e.target.value === "" ? null : e.target.value)}
        >
          <option value="Mixed values" disabled>
            Mixed Values
          </option>

          {SPECIES.map(species => (
            <option key={species} value={species}>
              {species}
            </option>
          ))}
          <option value="">None</option>
        </select>
      </div>


      {/* Track ID */}
      <div className="flex flex-col gap-1">
        <label className="label-class">Track ID</label>
        <input
          className="input-class"
          value={getValue("track_id").value}
          placeholder={getValue("track_id").mixed ? "Mixed values" : "None"}
          onChange={e => updateField("track_id", e.target.value)}
        />
      </div>

      {/* Note */}
      <div className="flex flex-col gap-1">
        <label className="label-class">Note</label>
        <textarea
          className="input-class resize-y min-h-16"
          value={getValue("note").value}
          placeholder={getValue("note").mixed ? "Mixed values" : "None"}
          onChange={e => updateField("note", e.target.value)}
        />
      </div>

      {/* Bounding Box */}
      <div className="flex flex-col gap-2">
        <div className="flex justify-between items-center">
          <label className="label-class">Bounding Box (%)</label>

          {!singleSelection && (
            <span className="text-[9px] text-[#626272]">
              Select one to edit
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(["x", "y", "width", "height"] as const).map(key => (
            <div key={key} className="flex flex-col gap-1">
              <label className="label-class">{key}</label>

              <input
                type="number"
                step="0.01"
                disabled={!singleSelection}
                className="input-class disabled:opacity-40"
                value={
                  singleSelection
                    ? draft.box_pct?.[key] ?? currentAnnotations[0].box_pct[key]
                    : ""
                }
                onChange={e => {
                  if (e.target.value === "") return;
                  updateCoordinate(key, Number(e.target.value));
                }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <button
        onClick={handleApply}
        className="bg-[#282830] hover:bg-[#353540] rounded-md py-1.5 text-xs text-[#f1f1f4] transition-colors"
      >
        Apply
      </button>
    </div>
  );
}
