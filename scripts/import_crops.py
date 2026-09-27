"""Turn one of Henry's crop folders into what the API serves.

Reads lab_data/<site>/<crop_set>/geotiffs/*.tif and the matching
<crop_set>_predicts/*.csv. Writes one JPEG per flight date into
crops/<sequence_id>/ and one sequence file at data/<sequence_id>.json,
with the frames in date order and the model's boxes as percents of
the image.

Run from the repo root:
    python scripts/import_crops.py lab_data/6thbridge birds10
"""
import csv
import datetime
import json
import math
import re
import shutil
import sys
from pathlib import Path

import rasterio
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

# The API decides what a valid sequence id and crop filename look like.
# Import its patterns instead of copying them, so the two can never drift.
sys.path.insert(0, str(ROOT / "api"))
from app import CROP_FILE, SEQUENCE_ID  # noqa: E402

# Henry names crops <site>_<mm>_<dd>_<yyyy>_<anything>, e.g.
# 6thBridge_02_17_2023__same_area.
CROP_NAME = re.compile(r"([A-Za-z0-9]+)_([0-9]{2})_([0-9]{2})_([0-9]{4})_.*")

# Henry hasn't said which model made these boxes. Fill in once he does.
MODEL_VERSION = None


def parse_name(stem):
    """'6thBridge_02_17_2023__same_area' -> ('6thBridge', '2023-02-17').
    Stops with the filename if the name or the date in it is bad."""
    match = CROP_NAME.fullmatch(stem)
    if not match:
        sys.exit(f"{stem}.tif: expected <site>_<mm>_<dd>_<yyyy>_<anything>")
    site, mm, dd, yyyy = match.groups()
    try:
        date = datetime.date(int(yyyy), int(mm), int(dd))
    except ValueError:
        sys.exit(f"{stem}.tif: {mm}/{dd}/{yyyy} is not a real date")
    return site, date.isoformat()


def meters_per_pixel(src):
    """Pixel size in meters. Henry's crops measure pixels in degrees of
    longitude, and a degree of longitude shrinks toward the poles, so scale
    by the latitude. The lab's pipeline also uses UTM, which is already
    in meters. Anything else stops the script."""
    name = Path(src.name).name
    if src.crs is None:
        sys.exit(f"{name}: no coordinate system in the TIFF")
    if src.crs.is_geographic:
        lat = (src.bounds.top + src.bounds.bottom) / 2
        return abs(src.transform.a) * 111_320 * math.cos(math.radians(lat))
    if src.crs.linear_units == "metre":
        return abs(src.transform.a)
    sys.exit(f"{name}: unexpected coordinate system {src.crs}")


def box_pct(row, transform, width, height):
    """One CSV row has lon/lat corners. ~transform maps lon/lat to a column
    and row in the image, and dividing by the image size gives percents,
    which is how Label Studio and our fixture store boxes."""
    # Top-left of the box is its west edge and north edge.
    col0, row0 = ~transform * (float(row["xmin"]), float(row["ymax"]))
    col1, row1 = ~transform * (float(row["xmax"]), float(row["ymin"]))
    # A bird on the edge of the crop can have a box that pokes past it by
    # a pixel or so. Keep the box inside the image.
    col0, col1 = max(col0, 0), min(col1, width)
    row0, row1 = max(row0, 0), min(row1, height)
    return {
        "x": round(col0 / width * 100, 3),
        "y": round(row0 / height * 100, 3),
        "width": round((col1 - col0) / width * 100, 3),
        "height": round((row1 - row0) / height * 100, 3),
    }


def main(site_dir, crop_set):
    if not re.fullmatch(r"birds[0-9]+", crop_set):
        sys.exit(f"crop set should look like birds10, got {crop_set}")
    site_dir = Path(site_dir)
    tifs = sorted((site_dir / crop_set / "geotiffs").glob("*.tif"),
                  key=lambda p: parse_name(p.stem)[1])
    if not tifs:
        sys.exit(f"no .tif files under {site_dir / crop_set / 'geotiffs'}")

    site, first_date = parse_name(tifs[0].stem)
    season = int(first_date[:4])
    # birds10 -> 10. Henry's crops have no sample id, so the crop set's
    # number stands in for it. See the README's "Sequence ids" section.
    sequence_id = f"{site}_{season}_{crop_set.removeprefix('birds')}"

    # Start from an empty folder, so a crop Henry later drops can't linger
    # on disk and keep getting served.
    out_dir = ROOT / "crops" / sequence_id
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)

    frames = []
    for index, tif in enumerate(tifs):
        frame_site, flight_date = parse_name(tif.stem)
        if frame_site != site:
            sys.exit(f"{tif.name}: site {frame_site} does not match {site}")
        with rasterio.open(tif) as src:
            pixels = src.read([1, 2, 3])            # shape (3, height, width)
            transform, width, height = src.transform, src.width, src.height
            gsd = meters_per_pixel(src)

        jpg = out_dir / f"{tif.stem}.jpg"
        Image.fromarray(pixels.transpose(1, 2, 0)).save(jpg, quality=92)

        predictions = []
        csv_path = site_dir / f"{crop_set}_predicts" / f"{tif.stem}.csv"
        with csv_path.open(newline="") as f:
            for n, row in enumerate(csv.DictReader(f)):
                predictions.append({
                    "prediction_id": f"pred-{index}-{n}",
                    "model_version": MODEL_VERSION,
                    "label": row["label"],
                    "species": None,
                    "score": round(float(row["score"]), 4),
                    "box_pct": box_pct(row, transform, width, height),
                })

        frames.append({
            "frame_index": index,
            "flight_date": flight_date,
            "image": {
                "url": f"/crops/{sequence_id}/{jpg.name}",
                "width_px": width,
                "height_px": height,
                "ground_sample_distance_m": round(gsd, 4),
            },
            "predictions": predictions,
        })
        print(f"{tif.name}: {width}x{height}, {len(predictions)} boxes")

    sequence = {
        "schema_version": "0.1.0",
        "sequence_id": sequence_id,
        "site": site,
        "season": season,
        "source": {
            "crop_set": crop_set,
            "lab_folder": f"Nest_track_CIS4301/{site_dir.name}/{crop_set}",
        },
        "frames": frames,
    }
    try:
        check(sequence, site_dir / f"{crop_set}_predicts" / "summary.csv")
    except SystemExit:
        shutil.rmtree(out_dir, ignore_errors=True)   # don't leave half a sequence behind
        raise
    out = ROOT / "data" / f"{sequence_id}.json"
    out.write_text(json.dumps(sequence, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out.relative_to(ROOT)} and {len(frames)} JPEGs in {out_dir.relative_to(ROOT)}/")


def check(sequence, summary_csv):
    """Refuse to write a sequence file that the API or the frontend would
    trip over. Every problem is listed, then the script exits non-zero."""
    problems = []
    if not SEQUENCE_ID.fullmatch(sequence["sequence_id"]):
        problems.append(f"sequence id {sequence['sequence_id']} does not match the API's pattern")
    dates = [f["flight_date"] for f in sequence["frames"]]
    if dates != sorted(dates) or len(set(dates)) != len(dates):
        problems.append(f"frames not in date order or a date repeats: {dates}")
    with summary_csv.open(newline="") as f:
        expected = {row["image"]: int(row["n_birds"]) for row in csv.DictReader(f)}
    seen = set()
    for frame in sequence["frames"]:
        name = frame["image"]["url"].rsplit("/", 1)[-1]
        tif_name = name.replace(".jpg", ".tif")
        seen.add(tif_name)
        if not CROP_FILE.fullmatch(name):
            problems.append(f"{name}: name does not match the API's pattern")
        if not (ROOT / frame["image"]["url"].lstrip("/")).is_file():
            problems.append(f"{name}: JPEG missing on disk")
        try:
            datetime.date.fromisoformat(frame["flight_date"])
        except ValueError:
            problems.append(f"{name}: flight_date {frame['flight_date']} is not a date")
        gsd = frame["image"]["ground_sample_distance_m"]
        if not 0.001 <= gsd <= 1:
            problems.append(f"{name}: {gsd} m per pixel is not a drone image")
        if tif_name not in expected:
            problems.append(f"{name}: not listed in summary.csv")
        elif expected[tif_name] != len(frame["predictions"]):
            problems.append(f"{name}: {len(frame['predictions'])} boxes but summary.csv says {expected[tif_name]}")
        for p in frame["predictions"]:
            b = p["box_pct"]
            if not (0 <= b["x"] and 0 <= b["y"] and b["width"] > 0 and b["height"] > 0
                    and b["x"] + b["width"] <= 100 and b["y"] + b["height"] <= 100):
                problems.append(f"{name}: {p['prediction_id']} box outside the image: {b}")
    for missing in sorted(set(expected) - seen):
        problems.append(f"{missing}: in summary.csv but no frame was made for it")
    if problems:
        sys.exit("not writing the sequence file:\n  " + "\n  ".join(problems))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python scripts/import_crops.py lab_data/<site> <crop_set>")
    main(sys.argv[1], sys.argv[2])
