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

The id has to match `^[A-Za-z0-9]+_\d{4}_\d+$`. The sequence file is `data/<sequence_id>.json`, and the `sequence_id` inside the file has to match the filename or the API gives a 404.

Each sequence file has a `source` block with the lab's row for that spot. It leaves out `known_nest` and `num_obs` on purpose. Those say whether the spot is a nest or a control, which is the question we're asking the annotator, and the API sends the whole file to the browser. The answer key goes somewhere the API never serves.

## Status

Initial setup in progress.
