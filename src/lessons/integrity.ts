// Research integrity (after Lakens, Improving Your Statistical Inferences, chapter 15): the self-admission rates of
// questionable research practices that Lakens collected from surveys for his figure (in percent, at least once in a
// career; null where a survey did not ask), and Franco, Malhotra and Simonovits's file drawer of TESS studies.

export const QRP_PRACTICES = [
  'Selectively reporting what “worked”',
  'Selectively reporting outcomes',
  'Failing to report all conditions',
  'Selectively reporting performed analyses',
  'Optional stopping',
  'Excluding data depending on results',
  'Selectively including covariates',
  'Switching analysis selectively',
  'HARKing',
  'Opportunistically rounding p-values',
  'Hiding demographic moderators',
  'Data peeking',
] as const;

type Rates = (number | null)[];

/** One row per survey, in Lakens's order, with a rate for each practice in QRP_PRACTICES. */
export const QRP_SURVEYS: [string, Rates][] = [
  ['John 2012', [45.8, 63.4, 27.7, null, 55.9, 38.2, null, null, 27, 22, 3, 15.6]],
  ['Agnoli 2017', [40.1, 47.9, 16.4, null, 53.2, 39.7, null, null, 37.4, 22.2, 3.1, 10.4]],
  ['Motyl 2017', [84, 78, 45, null, 66, 58, null, null, 58, 33, 16, 18]],
  ['Rabelo 2020', [54.7, 22.4, 34.5, null, 22.4, 19.8, null, null, 9.1, 17.7, 4.3, 10.3]],
  ['Fraser 2018 (eco)', [64.1, null, null, 53.4, 36.9, 24, 44.5, 54.3, 48.5, 27.3, null, null]],
  ['Fraser 2018 (evo)', [63.7, null, null, 53.5, 50.7, 23.9, 64.1, 52.3, 54.2, 17.5, null, null]],
  ['Makel 2021', [61.69, null, null, 67.28, 28.66, 25.48, 41.64, 49.57, 45.8, 28.61, null, null]],
  ['Bakker 2021', [60, null, null, 64, 23.4, 34, 46, 45, 46, 24, null, null]],
  ['Chin 2021', [43, null, null, 53, 15, 24, 32, 39, 29, 27, null, null]],
  ['Fiedler 2016', [42, 34, 24, null, 33, 40, null, null, 47, 22, 3, 5]],
  ['Swift 2022 (fac)', [34.8, 11.6, 3.0, null, 11.0, 11.8, null, null, 14.0, 12.8, 1.2, 3.7]],
  ['Swift 2022 (stu)', [25.5, 4.5, 2.8, null, 4.6, 9.1, null, null, 3.6, 8.2, 0.9, 1.8]],
  ['Latan 2021', [24.47, 41.53, 28.73, null, 40.94, 18.86, null, null, 16.29, 11.31, 9.32, 12.38]],
  ['Garcia-Garzon 2022', [24.6, 53.8, 27.7, null, 20.0, 27.7, null, 36.9, 43.1, 13.8, 13.8, 6.2]],
  ['Janke 2018', [43.3, 55.8, 23.5, null, 22.6, 41.5, null, null, 40.6, 7.8, 7.8, 3.7]],
  ['Moran 2023', [null, 30.11, 7.76, null, null, null, null, 45.5, 27.05, 6.82, null, 10.11]],
  ['Brachem 2022', [15.2, 36.4, 17, 25.5, 11.4, 22.4, null, null, 12.3, 3.4, null, null]],
  ['Isbell 2022', [43.3, null, null, null, null, null, null, 39.6, null, null, 43.59, null]],
  ['Artino 2019', [null, null, null, null, 13.89, 3.77, null, null, 20.07, 3.27, null, 7.68]],
  ['Schneider 2023 (DK)', [41, null, null, null, 23, null, null, 38, 47, null, null, null]],
  ['Schneider 2023 (Int)', [48, null, null, null, 29, null, null, 43, 49, null, null, null]],
];

/** The surveys that asked about one practice, with their admission rates. */
export function qrpRates(practice: number): { survey: string; rate: number }[] {
  return QRP_SURVEYS.flatMap(([survey, rates]) =>
    rates[practice] === null ? [] : [{ survey, rate: rates[practice] as number }],
  );
}

/** Franco et al. (2014): what happened to TESS studies with null and with strong results. */
export const FRANCO = {
  null: { unwritten: 31, unpublished: 7, published: 10 },
  strong: { unwritten: 4, unpublished: 31, published: 56 },
};

/** Shares (in percent) of a result category that were never written up, and that were published. */
export function fileDrawer(row: { unwritten: number; unpublished: number; published: number }) {
  const n = row.unwritten + row.unpublished + row.published;
  return { n, unwritten: (100 * row.unwritten) / n, published: (100 * row.published) / n };
}
