"""Grade the model's boxes against what a person saved.

For every date the person looked at, the bird and nest boxes they kept are
paired with the model's boxes one to one, best overlap first. A pair that
overlaps enough (IoU over the cutoff, 0.4 by default, the same cutoff
DeepForest's own grader uses) is a hit. A kept box with no pair is a miss.
A model box with no pair is a false alarm. From those: precision (hits out
of all model boxes), recall (hits out of all real birds), F1, and AP (the
area under the precision-recall curve, the number detection papers report).
It also says how confident the model was on its hits versus its false
alarms, which tells you whether a confidence cutoff would help.

With --against it compares two saves of the same spot instead and reports
where the two people agree.

Run from the repo root:
    python scripts/score.py 6thBridge_2023_10
    python scripts/score.py 6thBridge_2023_10 --iou 0.5 --csv scores.csv
    python scripts/score.py 6thBridge_2023_10 --save annotations/6thBridge_2023_10/<file>.json
    python scripts/score.py 6thBridge_2023_10 --against other_save.json
"""
import argparse
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
ANNOTATIONS_DIR = ROOT / "annotations"

# Boxes a person kept. A rejected box is the person saying "not a bird", so
# it is not truth, and the model box under it counts as a false alarm.
KEPT = {"accepted", "added"}


def load_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        sys.exit(f"{path}: no such file")
    except json.JSONDecodeError as e:
        sys.exit(f"{path}: not valid JSON ({e})")


def newest_save(sequence_id):
    folder = ANNOTATIONS_DIR / sequence_id
    saves = sorted(folder.glob("*.json")) if folder.is_dir() else []
    if not saves:
        sys.exit(f"no saves in {folder}. Save one in the app first, or pass --save.")
    return saves[-1]


def kept_boxes(save):
    """{frame_index: [box, ...]} for the dates the person looked at. A date
    they looked at and left empty is still here, with an empty list."""
    return {
        frame["frame_index"]: [box for box in frame.get("annotations", []) if box.get("action") in KEPT]
        for frame in save.get("frames", [])
    }


def iou(a, b):
    """Overlap area over combined area for two box_pct dicts. Percents are
    fine here because both boxes are scaled the same way."""
    left = max(a["x"], b["x"])
    top = max(a["y"], b["y"])
    right = min(a["x"] + a["width"], b["x"] + b["width"])
    bottom = min(a["y"] + a["height"], b["y"] + b["height"])
    if right <= left or bottom <= top:
        return 0.0
    inter = (right - left) * (bottom - top)
    union = a["width"] * a["height"] + b["width"] * b["height"] - inter
    return inter / union if union > 0 else 0.0


def match(truth, preds, cutoff):
    """Pair truth boxes with prediction boxes one to one: the pair with the
    most overlap is taken first, then the next best among what's left, and
    so on. Returns {truth index: prediction index} for the pairs over the
    cutoff. (DeepForest solves this pairing exactly. On boxes this sparse
    the two agree.)"""
    # Most overlap first; on a tie, the earlier truth box and then the earlier
    # prediction, so the result is the same every run.
    pairs = sorted(
        (-iou(t["box_pct"], p["box_pct"]), ti, pi)
        for ti, t in enumerate(truth) for pi, p in enumerate(preds)
    )
    used_truth, used_pred, matched = set(), set(), {}
    for negative_overlap, ti, pi in pairs:
        if -negative_overlap <= cutoff:
            break
        if ti in used_truth or pi in used_pred:
            continue
        matched[ti] = pi
        used_truth.add(ti)
        used_pred.add(pi)
    return matched


def average_precision(frames, cutoff):
    """Rank the model's boxes by confidence, high to low, and track precision
    and recall after each one. AP is the area under that curve, computed the
    all-points way (VOC 2010 onward). Returns None when there are no real
    birds to find."""
    total_truth = sum(len(f["truth"]) for f in frames)
    if total_truth == 0:
        return None
    ranked = sorted(
        ((p.get("score", 0.0), fi, pi) for fi, f in enumerate(frames) for pi, p in enumerate(f["preds"])),
        reverse=True,
    )
    claimed = [set() for _ in frames]
    hits = false_alarms = 0
    recalls, precisions = [], []
    for _, fi, pi in ranked:
        frame = frames[fi]
        pred = frame["preds"][pi]
        best, best_ti = 0.0, None
        for ti, t in enumerate(frame["truth"]):
            if ti in claimed[fi]:
                continue
            overlap = iou(t["box_pct"], pred["box_pct"])
            if overlap > best:
                best, best_ti = overlap, ti
        if best_ti is not None and best > cutoff:
            claimed[fi].add(best_ti)
            hits += 1
        else:
            false_alarms += 1
        recalls.append(hits / total_truth)
        precisions.append(hits / (hits + false_alarms))
    # Smooth the curve so precision never goes back up as recall grows, then
    # add up the area.
    for i in range(len(precisions) - 2, -1, -1):
        precisions[i] = max(precisions[i], precisions[i + 1])
    area, previous_recall = 0.0, 0.0
    for recall, precision in zip(recalls, precisions):
        area += (recall - previous_recall) * precision
        previous_recall = recall
    return area


def rate(top, bottom):
    """top / bottom, or None when there is nothing to divide by."""
    return top / bottom if bottom else None


def mean(values):
    return sum(values) / len(values) if values else None


def f1(precision, recall):
    if precision is None or recall is None or precision + recall == 0:
        return None
    return 2 * precision * recall / (precision + recall)


def fmt(value, missing="-"):
    return missing if value is None else f"{value:.2f}"


def score_frames(sequence, truth_by_frame, preds_by_frame, cutoff):
    """One row per date, plus totals. truth and preds are {frame_index: [boxes]}."""
    date_of = {frame["frame_index"]: frame["flight_date"] for frame in sequence["frames"]}
    frames = []
    for index in sorted(truth_by_frame):
        if index not in date_of:
            print(f"warning: frame_index {index} is not in the sequence, skipped", file=sys.stderr)
            continue
        truth = truth_by_frame[index]
        preds = preds_by_frame.get(index, [])
        matched = match(truth, preds, cutoff)
        frames.append({
            "date": date_of[index],
            "truth": truth,
            "preds": preds,
            "matched": matched,
            "hits": len(matched),
            "misses": len(truth) - len(matched),
            "false_alarms": len(preds) - len(matched),
        })
    return frames


def print_report(title, frames, cutoff, with_scores):
    print(title)
    print(f"{'date':<12}{'real':>6}{'model':>7}{'hits':>6}{'misses':>8}{'false alarms':>14}{'precision':>11}{'recall':>8}")
    for f in frames:
        precision = rate(f["hits"], len(f["preds"]))
        recall = rate(f["hits"], len(f["truth"]))
        print(f"{f['date']:<12}{len(f['truth']):>6}{len(f['preds']):>7}{f['hits']:>6}{f['misses']:>8}"
              f"{f['false_alarms']:>14}{fmt(precision):>11}{fmt(recall):>8}")

    real = sum(len(f["truth"]) for f in frames)
    model = sum(len(f["preds"]) for f in frames)
    hits = sum(f["hits"] for f in frames)
    precision = rate(hits, model)
    recall = rate(hits, real)
    print(f"{'total':<12}{real:>6}{model:>7}{hits:>6}{real - hits:>8}{model - hits:>14}"
          f"{fmt(precision):>11}{fmt(recall):>8}   F1 {fmt(f1(precision, recall))}")

    # DeepForest averages per image, and only over images that have real
    # boxes. The totals above pool everything, so a date the person left
    # empty counts there (its false alarms) but not here.
    with_truth = [f for f in frames if f["truth"]]
    per_date_precision = [rate(f["hits"], len(f["preds"])) for f in with_truth if f["preds"]]
    per_date_recall = [rate(f["hits"], len(f["truth"])) for f in with_truth]
    print(f"averaged per date with real birds, DeepForest's way: "
          f"precision {fmt(mean(per_date_precision))}, recall {fmt(mean(per_date_recall))}")

    if with_scores:
        print(f"AP at IoU {cutoff}: {fmt(average_precision(frames, cutoff))}   "
              f"AP at IoU 0.5: {fmt(average_precision(frames, 0.5))}")
        hit_scores, miss_scores = [], []
        for f in frames:
            matched_preds = set(f["matched"].values())
            for pi, p in enumerate(f["preds"]):
                (hit_scores if pi in matched_preds else miss_scores).append(p.get("score", 0.0))
        print(f"model confidence: hits {fmt(mean(hit_scores))}, false alarms {fmt(mean(miss_scores))}")
    else:
        agree = sum(
            1 for f in frames for ti, pi in f["matched"].items()
            if f["truth"][ti]["label"] == f["preds"][pi]["label"]
        )
        print(f"matched boxes with the same label (bird/nest): {agree} of {hits}")


def write_csv(path, frames):
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["date", "real", "model", "hits", "misses", "false_alarms", "precision", "recall"])
        for fr in frames:
            # An empty cell keeps the column numeric in pandas and Excel.
            writer.writerow([
                fr["date"], len(fr["truth"]), len(fr["preds"]), fr["hits"], fr["misses"], fr["false_alarms"],
                fmt(rate(fr["hits"], len(fr["preds"])), missing=""),
                fmt(rate(fr["hits"], len(fr["truth"])), missing=""),
            ])


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("sequence_id", help="e.g. 6thBridge_2023_10")
    parser.add_argument("--save", help="a save file to grade (default: the newest in annotations/<id>/)")
    parser.add_argument("--against", help="a second save: compare the two people instead of the model")
    parser.add_argument("--iou", type=float, default=0.4, help="overlap needed for a hit (default 0.4)")
    parser.add_argument("--csv", help="also write the per-date table here")
    args = parser.parse_args()
    if not 0 <= args.iou < 1:
        sys.exit(f"--iou {args.iou}: the cutoff is a fraction, 0 up to but not including 1")

    sequence = load_json(DATA_DIR / f"{args.sequence_id}.json")
    save_path = Path(args.save) if args.save else newest_save(args.sequence_id)
    save = load_json(save_path)
    if save.get("sequence_id") != args.sequence_id:
        sys.exit(f"{save_path} is a save for {save.get('sequence_id')}, not {args.sequence_id}")

    truth = kept_boxes(save)
    if args.against:
        other = load_json(args.against)
        if other.get("sequence_id") != args.sequence_id:
            sys.exit(f"{args.against} is a save for {other.get('sequence_id')}, not {args.sequence_id}")
        preds = kept_boxes(other)
        # Only dates both people looked at can be compared.
        truth = {i: boxes for i, boxes in truth.items() if i in preds}
        title = (f"{args.sequence_id}: {save_path.name} vs {Path(args.against).name}, "
                 f"IoU cutoff {args.iou}  (real = first save, model = second save)")
    else:
        preds = {frame["frame_index"]: frame.get("predictions", []) for frame in sequence["frames"]}
        title = f"{args.sequence_id}: model vs {save_path.name}, IoU cutoff {args.iou}"

    frames = score_frames(sequence, truth, preds, args.iou)
    if not frames:
        sys.exit("nothing to grade: the save has no dates in it")
    print_report(title, frames, args.iou, with_scores=not args.against)
    if args.csv:
        write_csv(args.csv, frames)
        print(f"wrote {args.csv}")


if __name__ == "__main__":
    main()
