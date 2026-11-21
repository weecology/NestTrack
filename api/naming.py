import re
import unicodedata

# {site}_{year}_{sample_id}, e.g. Joule_2026_7. See "Sequence ids" in the README.
SEQUENCE_ID = re.compile(r"[A-Za-z0-9]+_[0-9]{4}_[0-9]+")
# One crop image, e.g. 6thBridge_02_17_2023__same_area.jpg. Letters, digits,
# and underscores only, so a name can never contain a slash or a dot-dot.
CROP_FILE = re.compile(r"[A-Za-z0-9_]+\.jpg")

# The longest annotator name we take, counted after cleaning.
ANNOTATOR_MAX = 40
ANNOTATOR_RULE = f"needs at least one letter or number, and {ANNOTATOR_MAX} characters or less"

# Accent marks on their own, code points 0x0300 to 0x036F. Splitting a letter
# like e-acute with NFKD leaves the plain letter followed by one of these.
ACCENT_MARKS = re.compile(f"[{chr(0x0300)}-{chr(0x036F)}]")


def annotator_slug(name):
    """Turn a typed name into the one spelling used in save file names.

    Lowercase, accents dropped, and every run of anything else becomes one
    hyphen: "Brier K" -> "brier-k". The hyphen keeps "Sara H" ("sara-h") apart
    from "Sarah" ("sarah"). Returns None when nothing usable is left or the
    name is too long.

    The browser cleans names the same way in react/app/services/annotator.ts.
    The two have to agree, so the examples in tests/test_api.py are repeated
    there.
    """
    if not isinstance(name, str):
        return None
    plain = ACCENT_MARKS.sub("", unicodedata.normalize("NFKD", name))
    slug = re.sub("[^a-z0-9]+", "-", plain.lower()).strip("-")
    if not slug or len(slug) > ANNOTATOR_MAX:
        return None
    return slug
