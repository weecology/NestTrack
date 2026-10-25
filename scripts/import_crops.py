"""Turn one of Henry's crop folders into what the API serves.

Reads lab_data/<site>/<crop_set>/geotiffs/*.tif and the matching
<crop_set>_predicts/*.csv. Uploads one JPEG per flight date into
<sequence_id>/crops/ on Dropbox and one sequence.json at
<sequence_id>/sequence.json, with the frames in date order and the
model's boxes as percents of the image.

Run from the repo root:
    python scripts/import_crops.py lab_data/6thbridge birds10
"""
import csv
import datetime
import io
import json
import math
import re
import sys
from pathlib import Path

import rasterio
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

sys.path.insert(0, str(ROOT / "api"))
from app import CROP_FILE, SEQUENCE_ID  # noqa: E402
from dropbox_client import upload_file, write_json, create_folder  # noqa: E402

CROP_NAME = re.compile(r"([A-Za-z0-9]+)_([0-9]{2})_([0-9]{2})_([0-9]{4})_.*")
MODEL_VERSION = None


def parse_name(stem):
    """'6thBridge_02_17_2023__same_area' -> ('6thBridge', '2023-02-17')."""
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
    col0, row0 = ~transform * (float(row["xmin"]), float(row["ymax"]))
    col1, row1 = ~transform * (float(row["xmax"]), float(row["ymin"]))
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
    sequence_id = f"{site}_{season}_{crop_set.removeprefix('birds')}"

    create_folder(f"{sequence_id}")
    create_folder(f"{sequence_id}/crops")
    create_folder(f"{sequence_id}/annotations")

    frames = []
    for index, tif in enumerate(tifs):
        frame_site, flight_date = parse_name(tif.stem)
        if frame_site != site:
            sys.exit(f"{tif.name}: site {frame_site} does not match {site}")
        with rasterio.open(tif) as src:
            pixels = src.read([1, 2, 3])
            transform, width, height = src.transform, src.width, src.height
            gsd = meters_per_pixel(src)

        buf = io.BytesIO()
        Image.fromarray(pixels.transpose(1, 2, 0)).save(buf, format="JPEG", quality=92)
        jpg_bytes = buf.getvalue()
        jpg_name = f"{tif.stem}.jpg"
        upload_file(f"{sequence_id}/crops/{jpg_name}", jpg_bytes, overwrite=True)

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
                "url": f"/crops/{sequence_id}/{jpg_name}",
                "width_px": width,
                "height_px": height,
                "ground_sample_distance_m": round(gsd, 4),
            },
            "predictions": predictions,
        })
        print(f"{tif.name}: {width}x{height}, {len(predictions)} boxes -> Dropbox")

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
    check(sequence, site_dir / f"{crop_set}_predicts" / "summary.csv")
    write_json(f"{sequence_id}/sequence.json", sequence)
    print(f"uploaded {sequence_id}/sequence.json and {len(frames)} JPEGs to Dropbox")


def check(sequence, summary_csv):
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
