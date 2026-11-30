import type { Annotation, Prediction, Sequence } from "~/types/sequence"

const existingIds = (sequence: Sequence | null, activeFrame: number) => {
  const existingAnns = sequence?.frames[activeFrame].annotations || [];
  const existingIds = new Set()

  for (const ann of existingAnns){
    const match = ann.annotation_id.match(/^([a-zA-Z0-9-]+)-(\d+)$/);
    if (match){
      existingIds.add(parseInt(match[2], 10));
    }
  }

  return existingIds;
}

export const newAnnId = (sequence: Sequence | null, activeFrame: number) => {
  const existing = existingIds(sequence, activeFrame);

  let id = 0;

  while (existing.has(id)){
    id++;
  }

  return `ann-${activeFrame}-${id}`;
}

// Turns model boxes into the annotator's answers to them. A model box gets one
// answer at most: one that's already answered is skipped, so pressing Enter or
// Delete twice can't save two verdicts on the same box.
export const predToAnn = (predictions: Prediction[], action: string, sequence: Sequence | null, activeFrame: number) => {

  const existing = existingIds(sequence, activeFrame);
  const answered = new Set(
    (sequence?.frames[activeFrame]?.annotations ?? []).map(ann => ann.from_prediction)
  );

  const anns: Annotation[] = [];
  let id = 0;
  for (const pred of predictions){
    if (pred.action === "reviewed" || answered.has(pred.prediction_id)) continue;
    answered.add(pred.prediction_id);
    pred.action = "reviewed";
    while (existing.has(id)){
      id++;
    }

    const newId = `ann-${activeFrame}-${id}`
    existing.add(id);

    const ann: Annotation = {
      type: "annotation",
      annotation_id: newId,
      track_id: null,
      species: pred.species,
      from_prediction: pred.prediction_id,
      action: action,
      label: "bird",
      box_pct: pred.box_pct,
      note: ""
    }

    anns.push(ann);
  }

  return (anns);
}

export const groupPreds = (selectedPredictions: Prediction[]) => {
  const predictionsByFrame = new Map<number, Prediction[]>();

  for (const pred of selectedPredictions) {
    const match = pred.prediction_id.match(/^pred-(\d+)-(\d+)$/);

    if (!match) continue;

    const frame = parseInt(match[1], 10);

    if (!predictionsByFrame.has(frame)) {
      predictionsByFrame.set(frame, []);
    }

    predictionsByFrame.get(frame)!.push(pred);
  }
  return predictionsByFrame;
}

export const groupAnns = (selectedAnnotations: Annotation[]) => {
  const annotationsByFrame = new Map<number, Annotation[]>();

  for (const ann of selectedAnnotations) {
    const match = ann.annotation_id.match(/^ann-(\d+)-(\d+)$/);

    if (!match) continue;

    const frame = parseInt(match[1], 10);

    if (!annotationsByFrame.has(frame)) {
      annotationsByFrame.set(frame, []);
    }

    annotationsByFrame.get(frame)!.push(ann);
  }
  return annotationsByFrame;
}