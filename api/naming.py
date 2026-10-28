import re

# {site}_{year}_{sample_id}, e.g. Joule_2026_7. See "Sequence ids" in the README.
SEQUENCE_ID = re.compile(r"[A-Za-z0-9]+_[0-9]{4}_[0-9]+")
# One crop image, e.g. 6thBridge_02_17_2023__same_area.jpg. Letters, digits,
# and underscores only, so a name can never contain a slash or a dot-dot.
CROP_FILE = re.compile(r"[A-Za-z0-9_]+\.jpg")
