import { describe, expect, it } from 'vitest';
import { PACKAGE_EXAMPLES } from '../examples/packages';
import { linkOfCitation, STUDY_DOIS, studyLinks } from './sources';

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

describe('links of the ledger’s citations', () => {
  it('books without a DOI link to the edition used (WorldCat, by ISBN) or the publisher', () => {
    const cases: [string, string][] = [
      ['Tabachnick & Fidell (2013), Table 13.6', 'https://search.worldcat.org/isbn/9780205890811'],
      [
        'Kenny, Kashy & Cook (2006), Dyadic Data Analysis',
        'https://search.worldcat.org/isbn/9781572309869',
      ],
      ['Brown (2015), Table 2.2', 'https://search.worldcat.org/isbn/9781462515363'],
      [
        'Henseler (2021), Composite-Based Structural Equation Modeling',
        'https://search.worldcat.org/isbn/9781462545605',
      ],
    ];
    for (const [citation, url] of cases)
      expect(linkOfCitation(citation), citation).toEqual({ url });
  });
  it('articles checked this round link by DOI', () => {
    expect(linkOfCitation('Gwet (2008), British Journal')).toEqual({
      doi: '10.1348/000711006X126600',
    });
    expect(linkOfCitation('Azen & Budescu (2003), Psychological Methods')).toEqual({
      doi: '10.1037/1082-989X.8.2.129',
    });
    expect(linkOfCitation('Gûnel & Dickey (1974), Biometrika')).toEqual({
      doi: '10.1093/biomet/61.3.545',
    });
  });
});
