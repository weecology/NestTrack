"""Checks for scripts/score.py with answers worked out by hand.

Run from the repo root:
    python -m unittest scripts/test_score.py
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from score import average_precision, f1, iou, match, rate  # noqa: E402


def box(x, y, w, h):
    return {"x": x, "y": y, "width": w, "height": h}


def pred(x, y, w, h, score):
    return {"box_pct": box(x, y, w, h), "score": score}


def truth(x, y, w, h):
    return {"box_pct": box(x, y, w, h)}


class IoUTests(unittest.TestCase):
    def test_same_box_is_one(self):
        self.assertEqual(iou(box(0, 0, 10, 10), box(0, 0, 10, 10)), 1.0)

    def test_no_overlap_is_zero(self):
        self.assertEqual(iou(box(0, 0, 10, 10), box(20, 20, 10, 10)), 0.0)

    def test_touching_edges_is_zero(self):
        self.assertEqual(iou(box(0, 0, 10, 10), box(10, 0, 10, 10)), 0.0)

    def test_half_overlap(self):
        # 10x10 boxes shifted by 5: overlap 50, union 150.
        self.assertAlmostEqual(iou(box(0, 0, 10, 10), box(5, 0, 10, 10)), 50 / 150)

    def test_zero_size_box(self):
        self.assertEqual(iou(box(0, 0, 0, 0), box(0, 0, 10, 10)), 0.0)


class MatchTests(unittest.TestCase):
    def test_one_prediction_cannot_claim_two_truths(self):
        truths = [truth(0, 0, 10, 10), truth(2, 0, 10, 10)]
        preds = [pred(1, 0, 10, 10, 0.9)]
        matched = match(truths, preds, 0.4)
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched, {0: 0})  # the earlier truth box wins the tie

    def test_best_overlap_wins_first(self):
        truths = [truth(0, 0, 10, 10)]
        preds = [pred(5, 0, 10, 10, 0.5), pred(0, 0, 10, 10, 0.1)]
        self.assertEqual(match(truths, preds, 0.4), {0: 1})

    def test_overlap_equal_to_cutoff_is_not_a_hit(self):
        # Overlap exactly 1/3 with cutoff 1/3: DeepForest uses a strict >.
        truths = [truth(0, 0, 10, 10)]
        preds = [pred(5, 0, 10, 10, 0.9)]
        self.assertEqual(match(truths, preds, 50 / 150), {})

    def test_empty_inputs(self):
        self.assertEqual(match([], [pred(0, 0, 1, 1, 0.9)], 0.4), {})
        self.assertEqual(match([truth(0, 0, 1, 1)], [], 0.4), {})


class AveragePrecisionTests(unittest.TestCase):
    def test_textbook_case(self):
        # Two real birds. Ranked by confidence: hit, false alarm, hit.
        # Recall after each: 0.5, 0.5, 1.0. Precision: 1, 0.5, 0.667.
        # Envelope: 1, 0.667, 0.667. Area: 0.5*1 + 0 + 0.5*0.667 = 0.833.
        frames = [{
            "truth": [truth(0, 0, 10, 10), truth(50, 50, 10, 10)],
            "preds": [pred(0, 0, 10, 10, 0.9), pred(80, 80, 10, 10, 0.8), pred(50, 50, 10, 10, 0.7)],
        }]
        self.assertAlmostEqual(average_precision(frames, 0.4), 0.5 + 0.5 * (2 / 3))

    def test_perfect_is_one(self):
        frames = [{"truth": [truth(0, 0, 10, 10)], "preds": [pred(0, 0, 10, 10, 0.9)]}]
        self.assertEqual(average_precision(frames, 0.4), 1.0)

    def test_no_predictions_is_zero(self):
        frames = [{"truth": [truth(0, 0, 10, 10)], "preds": []}]
        self.assertEqual(average_precision(frames, 0.4), 0.0)

    def test_no_real_birds_is_undefined(self):
        frames = [{"truth": [], "preds": [pred(0, 0, 10, 10, 0.9)]}]
        self.assertIsNone(average_precision(frames, 0.4))

    def test_second_prediction_on_same_bird_is_a_false_alarm(self):
        frames = [{
            "truth": [truth(0, 0, 10, 10)],
            "preds": [pred(0, 0, 10, 10, 0.9), pred(1, 0, 10, 10, 0.8)],
        }]
        # Recall hits 1.0 on the first box at precision 1; the duplicate adds no area.
        self.assertEqual(average_precision(frames, 0.4), 1.0)


class RateTests(unittest.TestCase):
    def test_divide_by_zero_is_none(self):
        self.assertIsNone(rate(0, 0))

    def test_f1_of_zero_precision_is_zero(self):
        self.assertEqual(f1(0.0, 1.0), 0.0)

    def test_f1_undefined_when_both_zero(self):
        self.assertIsNone(f1(0.0, 0.0))

    def test_f1_undefined_when_a_rate_is_missing(self):
        self.assertIsNone(f1(None, 0.5))


if __name__ == "__main__":
    unittest.main()
