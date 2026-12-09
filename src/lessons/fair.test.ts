// The checks of inference lesson 17 (FAIR data): Lakens's repository advice and his naming and size rules.

import { describe, expect, it } from 'vitest';
import {
  REPOSITORIES,
  columnNameProblems,
  fileNameProblems,
  recommend,
  sizeProblems,
} from './fair';

describe('FAIR data', () => {
  it('lists the repositories in Lakens’s order of longevity', () => {
    expect(REPOSITORIES.map((r) => r.name)).toEqual([
      'Zenodo',
      'GitHub',
      'PsychArchives',
      'Dataverse',
      'ResearchBox',
    ]);
    expect(REPOSITORIES.find((r) => r.name === 'ResearchBox')?.api).toBe('none');
    expect(REPOSITORIES.filter((r) => r.pseudonymised).map((r) => r.name)).toEqual([
      'PsychArchives',
      'Dataverse',
    ]);
  });

  it('recommends as Lakens’s summary does', () => {
    const base = { programmatic: false, pseudonymised: false, code: false };
    expect(recommend(base)).toEqual(['ResearchBox', 'PsychArchives']);
    expect(recommend({ ...base, programmatic: true })).toEqual(['Zenodo', 'Dataverse', 'GitHub']);
    expect(recommend({ ...base, programmatic: true, code: true })).toEqual([
      'Zenodo with a GitHub release',
      'Dataverse',
    ]);
    // anonymised data with code: Zenodo with a GitHub release for point-and-click users too
    expect(recommend({ ...base, code: true })).toEqual([
      'Zenodo with a GitHub release',
      'ResearchBox',
      'PsychArchives',
    ]);
    // pseudonymised data rule out Zenodo whatever the workflow
    expect(recommend({ programmatic: true, pseudonymised: true, code: true })).toEqual([
      'PsychArchives',
      'DataverseNL',
      'a local institutional repository',
    ]);
  });

  it('accepts Lakens’s example file name and flags the rules it breaks', () => {
    expect(fileNameProblems('study-01_data.csv')).toEqual([]);
    expect(fileNameProblems('study-01_codebook.csv')).toEqual([]);
    expect(fileNameProblems('Study 2 results.xlsx')).toEqual([
      'use only lowercase letters, digits, underscores and dashes',
      'include a keyword: data, code, codebook or output',
      'use leading zeroes for numbered files (study-02, not study-2)',
      'export spreadsheets to .csv (one file per tab)',
    ]);
    expect(fileNameProblems('study-02_data.txt')).toEqual(['store data as .csv rather than .txt']);
    expect(fileNameProblems('materials.rar')).toEqual([
      'include a keyword: data, code, codebook or output',
      'use .zip, not the proprietary .rar',
    ]);
    expect(fileNameProblems('study-10_output')).toEqual(['add a file extension']);
  });

  it('checks column names', () => {
    expect(columnNameProblems('participant_id')).toEqual([]);
    expect(columnNameProblems('Participant ID')).toEqual([
      'use only letters, digits and underscores',
    ]);
    expect(columnNameProblems('a'.repeat(33))).toEqual(['keep names under about 32 characters']);
    expect(columnNameProblems('a'.repeat(32))).toEqual([]);
    expect(columnNameProblems(' ')).toEqual(['no column should be empty']);
  });

  it('applies the 100 MB and 500 MB rule of thumb', () => {
    expect(sizeProblems([50, 99, 100])).toEqual([]);
    expect(sizeProblems([150, 200, 80, 100])).toEqual([
      '2 files over 100 MB: compress or bundle',
      'the repository is 530 MB, over 500 MB',
    ]);
  });
});
