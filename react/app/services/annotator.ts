// Annotator names. There are no accounts, so a person is whatever name they
// typed, cleaned to one spelling: lowercase letters, digits, and hyphens.
//
// api/naming.py (annotator_slug) cleans names the same way, and the two have
// to agree. Its tests in tests/test_api.py list these examples:
//   "Brier K"        -> "brier-k"
//   "  brier   k "   -> "brier-k"
//   "BRIER_K"        -> "brier-k"
//   "Sara H"         -> "sara-h"  (not "sarah")
//   "O'Neil"         -> "o-neil"
//   "../x"           -> "x"
//   an accented e    -> "e"
//   "", "!!!", or more than 40 characters -> not a name

export const ANNOTATOR_MAX = 40;
export const NAME_RULE = `Use at least one letter or number, ${ANNOTATOR_MAX} characters at most.`;

// Accent marks on their own, code points 0x0300 to 0x036F. Splitting a letter
// like e-acute with NFKD leaves the plain letter followed by one of these.
const ACCENT_MARKS = new RegExp(`[${String.fromCharCode(0x0300)}-${String.fromCharCode(0x036f)}]`, "g");

// The cleaned name, or null when nothing usable is left.
export function cleanName(typed: string): string | null {
  const plain = typed.normalize("NFKD").replace(ACCENT_MARKS, "");
  const name = plain.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return name && name.length <= ANNOTATOR_MAX ? name : null;
}

const NAME_KEY = "nesttrack.annotator";

// The name this browser remembers, or "" when there is none. Storage can be
// blocked (some private windows), which reads the same as no name.
export function rememberedName(): string {
  try {
    return cleanName(window.localStorage.getItem(NAME_KEY) ?? "") ?? "";
  } catch {
    return "";
  }
}

export function rememberName(name: string): void {
  try {
    window.localStorage.setItem(NAME_KEY, name);
  } catch {
    // Blocked or full. The name still works until the page reloads.
  }
}
