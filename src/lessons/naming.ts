// File-naming rules shared by the reproducibility lesson (Lakens's chapter 14) and the FAIR-data lesson (chapter 18).
// The chapters give different advice on letters and separators, which each lesson keeps; the numbering rule is one.

/** The name without its extension (a leading dot, as in .gitignore, is not an extension). */
export function stemOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/** A lone digit, as in study-2 or 1_start, sorts after study-10: numbered files need leading zeroes. */
export const hasUnpaddedNumber = (stem: string) => /(^|[^0-9])[0-9]($|[^0-9])/.test(stem);
