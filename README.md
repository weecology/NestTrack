# NestTrack

NestTrack is a CIS4914 Senior Design project advised by Dr. Ethan White.

The project focuses on building or improving a software workflow for reviewing time-series drone imagery used in ecological research. The goal is to help researchers inspect flagged bird/nest candidate locations, annotate cases, manage uncertain labels or notes, and export cleaner labeled data for future analysis or modeling.

## Team

- Jolina Jasperson
- Noel Mendez
- Alvaro Flores
- Yi Su

## Initial project direction

The project is currently expected to focus on a dashboard or annotation workflow for reviewing drone imagery and categorizing possible bird nest locations. Exact scope, data access, and technical stack will be confirmed with Dr. White.

## Possible technology stack

- Python
- JavaScript / TypeScript
- React or similar frontend framework
- Flask or FastAPI
- SQLite or PostgreSQL
- Pandas
- Git / GitHub
- R/Shiny integration if needed

## Sequence ids

A sequence is one spot watched across a season's flights. Its id is `{site}_{year}_{sample_id}`, like `Joule_2026_7`.

We didn't make this up. The lab already numbers these spots. Their old Shiny app (`weecology/EvergladesTools`, branch `exp-nest-detect-imagery`) has a sample CSV at `App/Zooniverse/experiments/nest_detector_imagery_sample_locations.csv`. For each site and year it mixes detected nests with birds that were only seen once, shuffles them, and numbers them `sample_id` 1 to N. Once a site-year is written it never gets renumbered, so the ids are stable.

- `site` is the lab's spelling, letters and digits only: `Joule`, `JetportSouth`, `6thBridge`. No underscores, since that's what we split on.
- `year` is four digits.
- `sample_id` is the lab's number for that spot within the site-year.
- Henry's sample crops don't have a sample id yet, so the crop set's number stands in: the `birds10` crops of 6thBridge become `6thBridge_2023_10`. The file's `source.crop_set` says where it came from.

The id has to match `^[A-Za-z0-9]+_\d{4}_\d+$`. The sequence file is `data/<sequence_id>.json`, and the `sequence_id` inside the file has to match the filename or the API gives a 404.

Each sequence file has a `source` block saying where it came from: the lab's sample row for a real spot, or the crop set and folder for Henry's crops. It leaves out `known_nest` and `num_obs` on purpose. Those say whether the spot is a nest or a control, which is the question we're asking the annotator, and the API sends the whole file to the browser. The answer key goes somewhere the API never serves.

## Saved annotations

What the annotator saves is kept apart from what they start with. `GET /api/sequences/<id>` only ever sends the frames and the model's boxes. The annotator's work goes through two routes:

- `POST /api/sequences/<id>/annotations` takes one save and writes it to `annotations/<id>/<utc timestamp>.json`. Every post makes a new file, so two people doing the same spot never overwrite each other. A save that doesn't fit the shape below gets a 400 with an `error` saying what's wrong.
- `GET /api/sequences/<id>/annotations` sends back the newest of those files, or a 204 with no body when nobody has saved one yet.

`annotations/` is gitignored, since it's real output, not code. `data/examples/6thBridge_2023_10.annotation.json` is a complete example of a save.

A save looks like this:

```json
{
  "schema_version": "0.2.0",
  "sequence_id": "6thBridge_2023_10",
  "session": {
    "annotator": "briar",
    "opened_at": "2026-10-21T19:00:00Z",
    "submitted_at": "2026-10-21T19:04:30Z",
    "pre_labels_shown": true
  },
  "frames": [
    {
      "frame_index": 1,
      "annotations": [
        {
          "annotation_id": "ann-1-0",
          "track_id": "trk-1",
          "from_prediction": "pred-1-2",
          "action": "accepted",
          "label": "bird",
          "box_pct": {"x": 91.689, "y": 66.359, "width": 2.902, "height": 2.902},
          "note": "Great Egret"
        }
      ]
    }
  ]
}
```

- `sequence_id` has to match the url.
- `session` says who did it and when. `opened_at` and `submitted_at` are ISO 8601 in UTC, so we can compare against the lab's per-photo times. `pre_labels_shown` is whether the model's boxes were on screen. Blind validation runs with them off. `annotator` is optional, since there are no accounts.
- `frames` has one entry per flight date the annotator touched, keyed by the sequence file's `frame_index`. Leave a date out if they never looked at it. An empty `annotations` list means they looked and there was nothing to mark.
- Each box is one annotation:
  - `label` is `bird` or `nest`. That's all the lab asked for on Sep 25. Species, eggs, and anything else go in `note`.
  - `action` is `accepted` (a model box they said yes to), `rejected` (a model box they said no to), or `added` (a box they drew). Rejected boxes stay in the save so the lab can see what the model got wrong.
  - `from_prediction` is the `prediction_id` of the model box it came from, and has to exist on that frame. It's `null` when the action is `added`.
  - `box_pct` is where the box ended up, in percents of the image like everywhere else. For an accepted box that may differ from the model's, if the annotator moved it.
  - `track_id` ties the same bird or nest together across dates. Boxes with the same `track_id` are the same thing. `null` means not linked.
  - `note` is free text and can be empty.

Check it, from the repo root with the API running:

```
curl -i -X POST -H "Content-Type: application/json" --data @data/examples/6thBridge_2023_10.annotation.json http://127.0.0.1:5000/api/sequences/6thBridge_2023_10/annotations
curl -i http://127.0.0.1:5000/api/sequences/6thBridge_2023_10/annotations
```

The first gives a 201 and the name of the new file. The second gives that file back. Open `6thBridge_2023_10` in the app and the saved boxes show up on Feb 22 and Mar 1.

## Scoring the model

`scripts/score.py` grades the model's boxes against what a person saved. From the repo root:

```
python scripts/score.py 6thBridge_2023_10
```

It takes the newest save in `annotations/6thBridge_2023_10/` and, for each date the person looked at, pairs the boxes they kept with the model's boxes one to one, best overlap first. Enough overlap (IoU over 0.4, the same cutoff DeepForest's own grader uses) is a hit. A kept box with no partner is a miss. A model box with no partner is a false alarm. Rejected boxes aren't truth, so the model box under one counts as a false alarm. A date the person looked at and left empty counts every model box there as a false alarm.

You get a table per date and totals: precision (hits out of all model boxes), recall (hits out of all real birds), F1, then the same two averaged per date the way DeepForest does it (which only looks at dates with real birds), AP (area under the precision-recall curve, the number papers report) at 0.4 and 0.5, and the model's average confidence on hits vs. false alarms. There's no accuracy and no true negatives because a box model has no countable "correctly didn't box this tree."

Options: `--iou 0.5` to change the cutoff, `--save <file>` to grade a specific save, `--csv scores.csv` to write the per-date table, and `--against <other save>` to compare two people's saves of the same spot instead of the model (reports where they agree, and whether matched boxes got the same bird/nest label).

Plain Python with nothing to install. It runs in well under a second. `python -m unittest scripts/test_score.py` checks the math against answers worked by hand.

## Lab data

The real images come from Henry's Dropbox folder `Nest_track_CIS4301`, one folder per site. Each site folder has `birds10/geotiffs/` and `birds30/geotiffs/` with one GeoTIFF per flight date, and next to each a `birds10_predicts/` or `birds30_predicts/` folder with one CSV of the model's boxes per date plus a `summary.csv`. Students can't get UF Dropbox, so there's a copy on Jolina's UF OneDrive, and the link is in the team Discord.

Unzip a site into `lab_data/`. Install what the API and the import need, once per venv, with `pip install -r api/requirements.txt`. Then from the repo root:

```
python scripts/import_crops.py lab_data/6thbridge birds10
```

That writes one JPEG per date into `crops/<sequence_id>/` and one sequence file into `data/`. The API serves the JPEGs at `/crops/<sequence_id>/<file>.jpg`. `lab_data/` and `crops/` are gitignored, so the lab's files never get committed. Only the sequence file does.

## Status

Initial setup in progress.
