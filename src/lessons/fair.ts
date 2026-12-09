// FAIR data and code sharing (after Lakens, Improving Your Statistical Inferences, chapter 18): his comparison of
// repositories, the repository his summary recommends for a workflow, and his rules for machine-readable file names,
// column names and repository sizes, as checks a reader can run on their own names.

import { hasUnpaddedNumber, stemOf } from './naming';

export interface Repository {
  name: string;
  /** Who runs it, and since when, as Lakens gives it. */
  host: string;
  api: 'good' | 'usable' | 'undocumented' | 'none';
  /** Lawful home for pseudonymised data under the GDPR. */
  pseudonymised: boolean;
  /** How easy anonymous links for peer review are. */
  anonymousReview: 'easiest' | 'well' | 'some getting used to' | 'hacky';
}

/** Lakens's repositories, in his order of likely longevity (the OSF, closing to new projects, is left out). */
export const REPOSITORIES: Repository[] = [
  {
    name: 'Zenodo',
    host: 'CERN (since 1954)',
    api: 'good',
    pseudonymised: false,
    anonymousReview: 'some getting used to',
  },
  {
    name: 'GitHub',
    host: 'Microsoft (owner since 2018)',
    api: 'good',
    pseudonymised: false,
    anonymousReview: 'hacky',
  },
  {
    name: 'PsychArchives',
    host: 'ZPID (since 1971)',
    api: 'undocumented',
    pseudonymised: true,
    anonymousReview: 'easiest',
  },
  {
    name: 'Dataverse',
    host: 'Many institutions (Harvard’s first, 2006; DataverseNL in the EU)',
    api: 'good',
    pseudonymised: true,
    anonymousReview: 'well',
  },
  {
    name: 'ResearchBox',
    host: 'Wharton Credibility Lab (since 2020)',
    api: 'none',
    pseudonymised: false,
    anonymousReview: 'easiest',
  },
];

export interface Workflow {
  /** Works through R or Python rather than by pointing and clicking. */
  programmatic: boolean;
  /** The data are pseudonymised (participant IDs could be linked back to people), not anonymised. */
  pseudonymised: boolean;
  /** Code accompanies the data. */
  code: boolean;
}

/**
 * The repositories Lakens's summary recommends for a workflow. Pseudonymised data overrides everything else; for
 * anonymised data with code he names Zenodo with a GitHub release whatever the workflow, so it comes first, followed
 * by the defaults for programmatic or point-and-click users.
 */
export function recommend(w: Workflow): string[] {
  if (w.pseudonymised) return ['PsychArchives', 'DataverseNL', 'a local institutional repository'];
  const byWorkflow = w.programmatic
    ? ['Zenodo', 'Dataverse', 'GitHub']
    : ['ResearchBox', 'PsychArchives'];
  if (!w.code) return byWorkflow;
  return [
    'Zenodo with a GitHub release',
    ...byWorkflow.filter((r) => r !== 'Zenodo' && r !== 'GitHub'),
  ];
}

const KEYWORDS = ['data', 'code', 'codebook', 'output'];
const OPEN_FORMATS = ['csv', 'gz', 'gzip', 'zip', 'r', 'rmd', 'qmd', 'py', 'md', 'json', 'pdf'];
const CLOSED_FORMATS: Record<string, string> = {
  txt: 'store data as .csv rather than .txt',
  rar: 'use .zip, not the proprietary .rar',
  xlsx: 'export spreadsheets to .csv (one file per tab)',
  xls: 'export spreadsheets to .csv (one file per tab)',
  sav: 'keep the .sav in a raw folder, and share a .csv export',
  docx: 'store codebooks as .csv, not Word',
};

/** Problems with a file name under Lakens's rules (an empty list: the name is fine). */
export function fileNameProblems(fileName: string): string[] {
  const problems: string[] = [];
  const stem = stemOf(fileName);
  const ext = stem === fileName ? '' : fileName.slice(stem.length + 1);
  if (!/^[a-z0-9_-]+$/.test(stem)) {
    problems.push('use only lowercase letters, digits, underscores and dashes');
  }
  if (!KEYWORDS.some((k) => stem.toLowerCase().includes(k))) {
    problems.push('include a keyword: data, code, codebook or output');
  }
  if (hasUnpaddedNumber(stem)) {
    problems.push('use leading zeroes for numbered files (study-02, not study-2)');
  }
  const lower = ext.toLowerCase();
  if (!ext) problems.push('add a file extension');
  else if (CLOSED_FORMATS[lower]) problems.push(CLOSED_FORMATS[lower]);
  else if (!OPEN_FORMATS.includes(lower)) problems.push(`.${ext} may not be an open format`);
  return problems;
}

/** Problems with a column name: letters, digits and underscores only, under about 32 characters, not empty. */
export function columnNameProblems(column: string): string[] {
  if (column.trim() === '') return ['no column should be empty'];
  const problems: string[] = [];
  if (!/^[A-Za-z0-9_]+$/.test(column)) problems.push('use only letters, digits and underscores');
  if (column.length > 32) problems.push('keep names under about 32 characters');
  return problems;
}

/** Lakens's rule of thumb: files under 100 MB and the whole repository under 500 MB. */
export function sizeProblems(fileSizesMb: number[]): string[] {
  const problems: string[] = [];
  const big = fileSizesMb.filter((s) => s > 100).length;
  if (big > 0) problems.push(`${big} file${big === 1 ? '' : 's'} over 100 MB: compress or bundle`);
  const total = fileSizesMb.reduce((a, b) => a + b, 0);
  if (total > 500) problems.push(`the repository is ${total} MB, over 500 MB`);
  return problems;
}
