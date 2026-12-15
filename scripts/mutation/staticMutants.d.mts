export interface Location {
  start: { line: number; column: number };
  end: { line: number; column: number };
}
export function applyMutant(source: string, location: Location, replacement: string): string;
export function staticSurvivors(
  readReport?: (name: string) => unknown,
  all?: boolean,
): {
  id: string;
  file: string;
  source: string;
  location: Location;
  mutator: string;
  replacement: string;
}[];
