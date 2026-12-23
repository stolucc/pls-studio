import { describe, expect, it } from 'vitest';
import { PACKAGE_EXAMPLES } from '../examples/packages';
import { STUDY_DOIS, studyLinks } from './sources';

describe('DOI links of the studies the examples name', () => {
  it('finds the study in a source line, once, as a doi.org link', () => {
    expect(studyLinks('lavaan, ?sem (Bollen 1989)')).toEqual([
      {
        label: 'Bollen (1989), doi:10.1002/9781118619179',
        url: 'https://doi.org/10.1002/9781118619179',
      },
    ]);
    expect(studyLinks('stats, ?glm (McCullagh & Nelder 1989, pp. 300–302)')[0].url).toBe(
      'https://doi.org/10.1007/978-1-4899-3242-6',
    );
    expect(studyLinks('datasets, ?swiss (Mosteller & Tukey 1977)')).toEqual([]);
  });

  it('every table entry names a study some example cites', () => {
    const sources = PACKAGE_EXAMPLES.map((e) => e.source);
    for (const s of STUDY_DOIS)
      expect(
        sources.some((src) => s.match.test(src)),
        s.label,
      ).toBe(true);
  });
});
