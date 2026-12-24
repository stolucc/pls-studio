// Example data that is downloaded from its source each time the example is opened, because its licence does not let
// PLS Studio distribute it (or states none): where each comes from and how it is read. Pure, with no imports: the
// cache script (scripts/validation/fetch_example_data.mjs) reads it with Node directly.

/** A reshape applied after loading, as the example's source does it in its own software. */
export type Reshape =
  /** Discrete-time survival: one row per person and period at risk (until the event or the first missing period). */
  | { kind: 'personPeriod'; events: string[]; id: string; period: string; event: string }
  /** Mplus's DATA WIDETOLONG: each set of wide columns becomes one long column, a row per id and repetition (0, 1, ...). */
  | { kind: 'wideToLong'; wide: string[][]; long: string[]; id: string; repetition: string }
  /** Grand-mean centring: a copy of each column minus its mean over the rows, named with `suffix` added. */
  | { kind: 'centre'; columns: string[]; suffix: string }
  /**
   * Cases the source deletes (e.g. outliers, by their case number): the rows whose `column` holds one of `values`,
   * one row each, or `count` rows in all (e.g. every case a flag column marks).
   */
  | { kind: 'dropRows'; column: string; values: number[]; count?: number }
  /** Log transforms the source applies: log10(column + add) as a new column, added at the end. */
  | { kind: 'log10'; columns: { from: string; to: string; add: number }[] }
  /** A value the source puts in for a missing one (e.g. the mean): `count` missing values in `column`, no more. */
  | { kind: 'fillMissing'; column: string; value: number; count: number }
  /** Several reshapes, applied in turn. */
  | { kind: 'steps'; steps: Reshape[] };

export type RemoteData =
  /** An Mplus User's Guide example (e.g. '6.19'): its input exN.M.inp and the .dat it names, from statmodel.com. */
  | { kind: 'mplus'; example: string; reshape?: Reshape }
  /** A whitespace-separated file without a header, at a pinned URL that allows cross-origin requests. */
  | { kind: 'url'; url: string; names: string[]; file: string; page: string; reshape?: Reshape }
  /**
   * One version of one file of an OSF project, pinned by its SHA-256 (OSF_FILES): an SPSS (.sav) or Stata (.dta)
   * file, read as an opened one is (R's haven). OSF sends no CORS header on its download redirects, so the PLS Studio server passes it through.
   */
  | {
      kind: 'osf';
      key: string;
      fileName: string;
      sha256: string;
      download: string;
      file: string;
      page: string;
      reshape?: Reshape;
    }
  /**
   * A zip archive at a pinned URL (size and SHA-256 pinned: PINNED_FILES on the server, which passes it through
   * because the host sends no CORS header) holding two whitespace-separated tables with a header line: a person-level
   * table and a cluster-level one, merged by the column `by` (each person given their cluster's values). Rows whose
   * `by` is in `drop` are left out.
   */
  | {
      kind: 'pinnedZip';
      key: string;
      url: string;
      bytes: number;
      sha256: string;
      level1: string;
      level2: string;
      by: string;
      drop?: string[];
      file: string;
      page: string;
      reshape?: Reshape;
    }
  /**
   * One data file inside a zip archive at a pinned URL (size and SHA-256 pinned: PINNED_FILES on the server, which
   * passes it through because the host sends no CORS header), read as Mplus reads it: with the input's FORMAT
   * (fixed format, convert.ts fixedFormatCsv) or, without one, as free format; NAMES as given, `missing` the input's
   * MISSING codes. A book's companion archive: each example names its own member. `spss`: the member is an SPSS
   * .sav file, read by R as an opened .sav is (ps_read_data; `names` empty, the file's own).
   */
  | {
      kind: 'pinnedFile';
      key: string;
      url: string;
      bytes: number;
      sha256: string;
      member: string;
      names: string[];
      spss?: true;
      format?: string;
      missing?: number[];
      /** The columns `missing` applies to (free format only), as Mplus's MISSING = x-y (codes); absent: all. */
      missingIn?: string[];
      /** One file per group (Mplus FILE (g) IS …): these members, `member` first, stacked with `column` the group's code. */
      groups?: { column: string; members: { member: string; value: number }[] };
      file: string;
      page: string;
      reshape?: Reshape;
    };

/** The Mplus User's Guide files (statmodel.com/usersguide/...): the only paths the server and the helper pass through. */
export const STATMODEL_PATH = /^chap(\d{1,2})\/ex(\d{1,2})\.\d{1,2}[a-z0-9]*\.(dat|inp)$/;
export const STATMODEL_BASE = 'https://www.statmodel.com/usersguide/';

/** A path under statmodel.com/usersguide/ when it is one of the guide's example files (its chapter's own), else null. */
export function statmodelPath(path: string): string | null {
  const m = STATMODEL_PATH.exec(path);
  return m && m[1] === m[2] ? path : null;
}
/** An Mplus example's chapter (key '6.19' → '6'). */
export const mplusChapter = (key: string) => key.split('.')[0];
/** The input of an Mplus example, e.g. chap6/ex6.19.inp. */
export const mplusInputPath = (key: string) => `chap${mplusChapter(key)}/ex${key}.inp`;
/** The guide's page of the example: where a person can download the data themselves. */
export const mplusPage = (key: string) =>
  `https://www.statmodel.com/usersguide/chap${mplusChapter(key)}/ex${key}.html`;

/** The page to send a person to when the download fails. */
export const remotePage = (r: RemoteData) => (r.kind === 'mplus' ? mplusPage(r.example) : r.page);
/** Who the data are downloaded from, for messages. */
export const remoteHost = (r: RemoteData) =>
  r.kind === 'mplus' ? 'statmodel.com' : r.kind === 'osf' ? 'osf.io' : new URL(r.url).host;
/**
 * The file in the test cache (.cache/) that scripts/validation/fetch_example_data.mjs writes: the converted CSV,
 * before any reshape; for an OSF file, what R's reader (ps_read_data) returns for it, as JSON.
 */
export const remoteCacheFile = (r: RemoteData) =>
  r.kind === 'mplus' ? `mplus/ex${r.example}.csv` : r.file;

/**
 * The RI-CLPM tutorial's simulated data (Mulder & Hamaker 2021): github.com/JeroenDMulder/RI-CLPM states no licence,
 * so the file is read from the repository at a pinned commit (raw.githubusercontent.com allows cross-origin requests).
 * The tutorial reads it with read.table(..., col.names = c(x1..x5, y1..y5)).
 */
export const RICLPM_DATA: RemoteData = {
  kind: 'url',
  url: 'https://raw.githubusercontent.com/JeroenDMulder/RI-CLPM/170dd576247c63f628af56a01828bdd92e417139/data/RICLPM.dat',
  names: ['x1', 'x2', 'x3', 'x4', 'x5', 'y1', 'y2', 'y3', 'y4', 'y5'],
  file: 'riclpm/RICLPM.csv',
  page: 'https://github.com/JeroenDMulder/RI-CLPM',
};

const RICLPM_REPO =
  'https://raw.githubusercontent.com/JeroenDMulder/RI-CLPM/170dd576247c63f628af56a01828bdd92e417139/data/';
const WAVES = ['x1', 'x2', 'x3', 'x4', 'x5', 'y1', 'y2', 'y3', 'y4', 'y5'];
/** The same tutorial's data for its Extension 1 (a time-invariant predictor z1 and outcome z2; col.names as there). */
export const RICLPM_Z_DATA: RemoteData = {
  kind: 'url',
  url: `${RICLPM_REPO}RICLPM-Z.dat`,
  names: [...WAVES, 'z2', 'z1'],
  file: 'riclpm/RICLPM-Z.csv',
  page: 'https://github.com/JeroenDMulder/RI-CLPM',
};
/** Extension 2: two groups (G). */
export const RICLPM_MG_DATA: RemoteData = {
  kind: 'url',
  url: `${RICLPM_REPO}RICLPM-MG.dat`,
  names: [...WAVES, 'G'],
  file: 'riclpm/RICLPM-MG.csv',
  page: 'https://github.com/JeroenDMulder/RI-CLPM',
};

/** Extension 3: three indicators of X and of Y at each of five waves (x11, x12, x13, x21, …). */
export const RICLPM_MI_DATA: RemoteData = {
  kind: 'url',
  url: `${RICLPM_REPO}RICLPM-MI.dat`,
  names: [1, 2, 3, 4, 5]
    .flatMap((t) => [1, 2, 3].map((j) => `x${t}${j}`))
    .concat([1, 2, 3, 4, 5].flatMap((t) => [1, 2, 3].map((j) => `y${t}${j}`))),
  file: 'riclpm/RICLPM-MI.csv',
  page: 'https://github.com/JeroenDMulder/RI-CLPM',
};

/** Every remote source that is not an Mplus example (those the cache script finds as mplusData('...') in src/examples). */
export const URL_SOURCES: RemoteData[] = [
  RICLPM_DATA,
  RICLPM_Z_DATA,
  RICLPM_MG_DATA,
  RICLPM_MI_DATA,
];

/**
 * Burgoyne, Hambrick & Altmann (2019), placekeeping ability and fluid intelligence: OSF project ndquz states no
 * licence, so its one file (version 1, pinned by its SHA-256) is downloaded when the example opens. Henseler, Yu,
 * Schamberger, Hancock & Schuberth's composite specifications use it.
 */
export const BURGOYNE_DATA: RemoteData = {
  kind: 'osf',
  key: 'burgoyne2019',
  fileName: 'Data for Placekeeping Ability as a Component of Fluid Intelligence.sav',
  sha256: '1bdc4caead73c5f13d854365aed17ecd41c1cbb9ae60677b889a83b7481bd541',
  download: 'https://osf.io/download/65gw9/?version=1',
  file: 'osf/burgoyne2019.json',
  page: 'https://osf.io/ndquz/',
};

/**
 * Evans, Leckie, Subramanian, Bell & Merlo's (2024) MAIHDA tutorial data (SSM - Population Health 26, 101664): 33,000
 * simulated people, HbA1c and diabetes by gender, race, education and income. OSF project dtvc3 states no licence, so
 * its file (version 1, pinned by its SHA-256) is downloaded when the example opens.
 */
export const EVANS_MAIHDA_DATA: RemoteData = {
  kind: 'osf',
  key: 'evans2024-maihda',
  fileName: 'TutorialData.dta',
  sha256: '6f91597fed946f36e9ccfe732e30d5040110b1d8f7aa02830b068612e47378b8',
  download: 'https://osf.io/download/rc7yu/?version=1',
  file: 'osf/evans2024-maihda.json',
  page: 'https://osf.io/dtvc3/',
};

/** The OSF files the server passes through (the same keys, files and hashes as server/src/routes/exampleData.ts). */
export const OSF_SOURCES: RemoteData[] = [BURGOYNE_DATA, EVANS_MAIHDA_DATA];

/** How R reads an OSF file (ps_read_data's format): by its extension, .dta as Stata, anything else as SPSS. */
export const osfFormat = (r: Extract<RemoteData, { kind: 'osf' }>): 'dta' | 'sav' =>
  r.fileName.toLowerCase().endsWith('.dta') ? 'dta' : 'sav';

/**
 * Snijders & Bosker's (2012) religious attendance data (Ruiter & van Tubergen 2009; World Values Survey and European
 * Values Study), from the book's site, which states no licence: downloaded when the example opens. McNeish,
 * Stapleton & Silverman (2017) analyse 135,508 people in 59 countries, which is these data without Turkey's 1,103,
 * with the predictors grand-mean centred over the people (that reproduces their GEE intercept, −1.46).
 */
export const RELIGION_DATA: RemoteData = {
  kind: 'pinnedZip',
  key: 'snijders-religion',
  url: 'https://www.stats.ox.ac.uk/~snijders/rel_level12.zip',
  bytes: 718522,
  sha256: '27612fe55dae21849b3b4253b038098a0974d492eee2237a80811f095dab4051',
  level1: 'rel_level1.txt',
  level2: 'rel_level2.txt',
  by: 'COUNTRY',
  drop: ['Turkey'],
  file: 'snijders/religion.csv',
  page: 'https://www.stats.ox.ac.uk/~snijders/mlbook.htm',
  reshape: {
    kind: 'centre',
    columns: ['educationallevel', 'gini', 'tertiaryschoolenrollment', 'urbanization'],
    suffix: '_c',
  },
};
/** Byrne (2012), Structural Equation Modeling with Mplus: the publisher's companion archive of the book's data files. */
export const BYRNE_ZIP = {
  key: 'byrne-mplus',
  url: 'https://asset.routledge.com/rt-media/pp/resources/mplus/9781848728394.zip',
  bytes: 203196,
  sha256: 'f3b994fcf1540f3fa4f3f8a382d7956829458ee2ce0cb96609b167105db4c176',
  page: 'https://www.routledge.com/Structural-Equation-Modeling-with-Mplus-Basic-Concepts-Applications-and-Programming/Byrne/p/book/9781848728394',
} as const;

/**
 * One of Byrne's (2012) data files, read with the book's DATA and VARIABLE commands (its FORMAT, NAMES and MISSING),
 * downloaded from the publisher when the example opens: Routledge states no licence for redistribution.
 */
export const byrneData = (
  member: string,
  names: string[],
  opts: {
    format?: string;
    missing?: number[];
    reshape?: Reshape;
    groups?: { column: string; members: { member: string; value: number }[]; file: string };
  } = {},
): RemoteData => ({
  kind: 'pinnedFile',
  key: BYRNE_ZIP.key,
  url: BYRNE_ZIP.url,
  bytes: BYRNE_ZIP.bytes,
  sha256: BYRNE_ZIP.sha256,
  member,
  names,
  ...(opts.format ? { format: opts.format } : {}),
  ...(opts.missing ? { missing: opts.missing } : {}),
  ...(opts.groups ? { groups: { column: opts.groups.column, members: opts.groups.members } } : {}),
  file: `byrne/${opts.groups?.file ?? member.replace(/\.dat$/i, '').toLowerCase()}.csv`,
  page: BYRNE_ZIP.page,
  ...(opts.reshape ? { reshape: opts.reshape } : {}),
});

/** Byrne's chapter 3 data: 265 grade-7 students, the 16 SDQ-II academic self-concept items among 46 columns. */
export const BYRNE_ASC7 = byrneData(
  'asc7indm.dat',
  [
    ...['08', '18', '28', '38', '48', '58', '01', '11', '21', '31', '41', '51'],
    ...['06', '16', '26', '36', '46', '56', '03', '13', '23', '33', '43', '53'],
  ]
    .map((n) => `SPPCN${n}`)
    .concat(
      [
        '01',
        '13',
        '25',
        '37',
        '04',
        '16',
        '28',
        '40',
        '10',
        '22',
        '34',
        '46',
        '07',
        '19',
        '31',
        '43',
      ].map((n) => `SDQ2N${n}`),
      ['MASTENG1', 'MASTMAT1', 'TENG1', 'TMAT1', 'SENG1', 'SMAT1'],
    ),
  { format: '40F1.0,X,6F2.0' },
);

/** Byrne's chapter 4 data: 372 male elementary teachers (the calibration group), the 22 Maslach Burnout Inventory items. */
export const BYRNE_ELEMM1 = byrneData(
  'ELEMM1.DAT',
  Array.from({ length: 22 }, (_, i) => `ITEM${i + 1}`),
  { format: '22F1.0' },
);

/**
 * Byrne's chapter 7 data: the 22 MBI items of 580 elementary (group 1) and 692 secondary teachers (group 2), one file
 * per group as the book's input reads them (FILE (Elem) IS mbielm1.dat; FILE (Sec) IS mbisec1.dat).
 */
export const BYRNE_MBI_GROUPS = byrneData(
  'mbielm1.DAT',
  Array.from({ length: 22 }, (_, i) => `ITEM${i + 1}`),
  {
    groups: {
      column: 'school',
      members: [
        { member: 'mbielm1.DAT', value: 1 },
        { member: 'mbisec1.DAT', value: 2 },
      ],
      file: 'mbi-elem-sec',
    },
  },
);

/** Chapter 8: the 32 SDQ-I items of 497 Australian (country 1) and 463 Nigerian adolescents (country 2), one file per
 *  country (free format, missing values coded *). */
export const BYRNE_SDQ_GROUPS = byrneData(
  'austr32.DAT',
  [
    ...['SDQ1', 'SDQ3', 'SDQ5', 'SDQ7', 'SDQ8', 'SDQ10', 'SDQ14', 'SDQ15', 'SDQ19', 'SDQ22'],
    ...['SDQ24', 'SDQ26', 'SDQ28', 'SDQ32', 'SDQ34', 'SDQ36', 'SDQ38', 'SDQ40', 'SDQ42', 'SDQ44'],
    ...['SDQ46', 'SDQ48', 'SDQ50', 'SDQ52', 'SDQ54', 'SDQ56', 'SDQ58', 'SDQ60', 'SDQ62', 'SDQ64'],
    ...['SDQ66', 'SDQ69'],
  ],
  {
    groups: {
      column: 'country',
      members: [
        { member: 'austr32.DAT', value: 1 },
        { member: 'niger32.dat', value: 2 },
      ],
      file: 'sdq-austr-niger',
    },
  },
);

/** Chapter 9: 1,203 elementary teachers split at random into a calibration (sample 1, 602) and a validation sample
 *  (sample 2, 601), one file each, the 32 indicators of chapter 6 in two records per case (FORMAT 19F4.2/13F4.2). */
export const BYRNE_ELEMIND_GROUPS = byrneData(
  'ELEMIND1.DAT',
  [
    ...['ROLEA1', 'ROLEA2', 'ROLEC1', 'ROLEC2', 'WORK1', 'WORK2', 'CCLIM1', 'CCLIM2', 'CCLIM3'],
    ...['CCLIM4', 'DEC1', 'DEC2', 'SSUP1', 'SSUP2', 'PSUP1', 'PSUP2', 'SELF1', 'SELF2', 'SELF3'],
    ...['ELC1', 'ELC2', 'ELC3', 'ELC4', 'ELC5', 'EE1', 'EE2', 'EE3', 'DP1', 'DP2', 'PA1', 'PA2'],
    'PA3',
  ],
  {
    format: '19F4.2/13F4.2',
    groups: {
      column: 'sample',
      members: [
        { member: 'ELEMIND1.DAT', value: 1 },
        { member: 'ELEMIND2.DAT', value: 2 },
      ],
      file: 'elemind-calib-valid',
    },
  },
);

/** Chapter 10: 193 grade-7 students, four self-concept traits (social, academic, English, mathematics) each rated by
 *  four methods (self, teacher, parent, peer): free format. */
export const BYRNE_IND7MT = byrneData(
  'ind7mt.DAT',
  ['SC', 'AC', 'EC', 'MC'].flatMap((t) => ['SELF', 'TCH', 'PAR', 'PEER'].map((m) => `${t}${m}`)),
);

/** Byrne's chapter 12 data: 5,482 respondents in 27 countries, the 18 items of the Family Values (FV) Scale. */
export const BYRNE_FVSCALE = byrneData('FVScale.DAT', [
  'COUNTRY',
  ...Array.from({ length: 18 }, (_, j) => `FV${j + 1}`),
]);

/** Byrne's chapter 6 data: 1,430 secondary teachers, 32 indicators of 12 constructs of burnout and its organisational causes. */
export const BYRNE_ALLSEC = byrneData('allsecondary.DAT', [
  ...['ROLEA1', 'ROLEA2', 'ROLEC1', 'ROLEC2', 'WORK1', 'WORK2', 'CCLIM1', 'CCLIM2', 'CCLIM3'],
  ...['CCLIM4', 'DEC1', 'DEC2', 'SSUP1', 'SSUP2', 'PSUP1', 'PSUP2', 'SELF1', 'SELF2', 'SELF3'],
  ...[
    'ELC1',
    'ELC2',
    'ELC3',
    'ELC4',
    'ELC5',
    'EE1',
    'EE2',
    'EE3',
    'DP1',
    'DP2',
    'PA1',
    'PA2',
    'PA3',
  ],
]);

/**
 * Tabachnick & Fidell, Using Multivariate Statistics: the data sets of the book's examples (SPSS files, the 7th
 * edition's set; each example's test checks its file against the 6th edition's printed output), shared by a reader of the book on Dropbox (the publisher's companion site
 * is gone). Not redistributed (the book is in print): downloaded when an example opens, pinned by size and SHA-256.
 * Dropbox's content host, which answers without a redirect (www.dropbox.com redirects to it).
 */
export const TABACHNICK_ZIP = {
  key: 'tabachnick-spss',
  url: 'https://dl.dropboxusercontent.com/scl/fi/z7uuls87uhowpa8uqzp7v/SPSS7.zip?rlkey=rbxuq7t2if4o7tct0krv0exj8&dl=1',
  bytes: 105681,
  sha256: '9d3c2904bcbfb8784ffb99a1d58eb1b17bbba7a41dd73982dbbd703b8fbd15e0',
  page: 'https://www.dropbox.com/scl/fi/z7uuls87uhowpa8uqzp7v/SPSS7.zip?rlkey=rbxuq7t2if4o7tct0krv0exj8&dl=0',
} as const;

/** One of Tabachnick & Fidell's SPSS data files, read by R. */
export const tabachnickData = (member: string, reshape?: Reshape): RemoteData => ({
  kind: 'pinnedFile',
  key: TABACHNICK_ZIP.key,
  url: TABACHNICK_ZIP.url,
  bytes: TABACHNICK_ZIP.bytes,
  sha256: TABACHNICK_ZIP.sha256,
  member,
  names: [],
  spss: true,
  file: `tabachnick/${member.replace(/\.sav$/i, '').toLowerCase()}.json`,
  page: TABACHNICK_ZIP.page,
  ...(reshape ? { reshape } : {}),
});

/** Tabachnick & Fidell (2013), section 14.6.1: the WISC-R subtests of 175 children referred for a learning disability. */
export const TABACHNICK_WISC = tabachnickData('wiscsem.sav');

/**
 * Tabachnick & Fidell (2013), section 9.7: work status and four attitudes of 465 women, without the two multivariate
 * outliers the book deletes (cases 346 and 407; section 9.7.1.4).
 */
export const TABACHNICK_DISCRIM = tabachnickData('discrim.sav', {
  kind: 'dropRows',
  column: 'CASESEQ',
  values: [346, 407],
});

/**
 * Tabachnick & Fidell (2013), section 12.6: attitudes and health of 465 women, with the book's log transforms of
 * attitude to marital status, visits to health professionals, physical health symptoms and drug use (Table 12.9).
 */
export const TABACHNICK_CANON = tabachnickData('canon.sav', {
  kind: 'log10',
  columns: [
    { from: 'timedrs', to: 'ltimedrs', add: 1 },
    { from: 'phyheal', to: 'lphyheal', add: 0 },
    { from: 'attmar', to: 'lattmar', add: 0 },
    { from: 'druguse', to: 'ldruguse', add: 1 },
  ],
});

/** Tabachnick & Fidell (2013), section 16.6: five yes/no questions to 434 therapists about attraction to clients. */
export const TABACHNICK_MFA = tabachnickData('mfa.sav');

/** Tabachnick & Fidell (2013), section 5.7: visits to health professionals and health and stress of 465 women. */
export const TABACHNICK_REGRESS = tabachnickData('regress.sav');

/** The Tabachnick & Fidell data files the examples use (each from the one pinned archive). */
/**
 * Tabachnick & Fidell (2013), section 13.7: the 44 Bem Sex Role Inventory items of 351 women with complete
 * responses, without the 11 multivariate outliers the book deletes (coded 1 in the file's DUMMY; section 13.7.1.4).
 */
export const TABACHNICK_FACTOR = tabachnickData('factorlev.sav', {
  kind: 'dropRows',
  column: 'DUMMY',
  values: [1],
  count: 11,
});

/**
 * Tabachnick & Fidell (2013), section 4.2.1: health and attitudes of 465 women, as the book screens them: the two
 * univariate outliers on attitude to housework deleted (cases 346 and 407) and its one missing value replaced by the
 * mean, 23.63 (Table 4.6).
 */
export const TABACHNICK_SCREEN = tabachnickData('screen.sav', {
  kind: 'steps',
  steps: [
    { kind: 'dropRows', column: 'subno', values: [346, 407] },
    { kind: 'fillMissing', column: 'atthouse', value: 23.63, count: 1 },
    { kind: 'log10', columns: [{ from: 'timedrs', to: 'ltimedrs', add: 1 }] },
  ],
});

/** Tabachnick & Fidell (2013), section 15.7: nightly annoyance by aircraft noise of 50 people in 24 houses (747 nights). */
export const TABACHNICK_MLM = tabachnickData('mlm.sav');

export const TABACHNICK_SOURCES: RemoteData[] = [
  TABACHNICK_WISC,
  TABACHNICK_DISCRIM,
  TABACHNICK_CANON,
  TABACHNICK_MFA,
  TABACHNICK_REGRESS,
  TABACHNICK_MLM,
  TABACHNICK_FACTOR,
  TABACHNICK_SCREEN,
];

/**
 * Keith (2019), Multiple Regression and Beyond, 3rd ed.: the data for the appendices, from the author's companion site
 * (tzkeith.com, “Data Files–Third Edition”). Not redistributed: downloaded when needed, pinned by size and SHA-256.
 */
export const KEITH_APPENDICES_ZIP = {
  key: 'keith-appendices',
  url: 'https://tzkeith.com/wp-content/uploads/2019/01/Data-for-appendices.zip',
  bytes: 1642544,
  sha256: 'e62fc93a7f98c5572f65c84370607909a449ca9bb6dbd55010926593223f760b',
  page: 'https://tzkeith.com/data-files-2/',
} as const;

/** One of Keith's SPSS data files for the appendices, read by R. */
export const keithData = (member: string): RemoteData => ({
  kind: 'pinnedFile',
  key: KEITH_APPENDICES_ZIP.key,
  url: KEITH_APPENDICES_ZIP.url,
  bytes: KEITH_APPENDICES_ZIP.bytes,
  sha256: KEITH_APPENDICES_ZIP.sha256,
  member,
  names: [],
  spss: true,
  file: `keith/${member
    .replace(/\.sav$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}.json`,
  page: KEITH_APPENDICES_ZIP.page,
});

/** Keith (2019), Appendix C: optimism, locus of control, parent involvement, SES and grades of 801 NELS students. */
export const KEITH_OPTIMISM = keithData('nels optimism partial 11 item.sav');

export const KEITH_SOURCES: RemoteData[] = [KEITH_OPTIMISM];

/**
 * Asparouhov & Muthén (2014), Multiple-group factor analysis alignment: the authors' data and Mplus files for the
 * 26 ESS countries (Mplus web note 18, statmodel.com). Not redistributed: downloaded when needed, pinned.
 */
export const ALIGNMENT_ESS = {
  kind: 'pinnedFile',
  key: 'mplus-webnote18',
  url: 'https://www.statmodel.com/examples/webnote18data.zip',
  bytes: 243825,
  sha256: 'bd1b0ffad320839110599560f067eb1d9f448b24e071ae28a1e8dcd3ab5b01a7',
  member: 'ess05Traco.dat',
  names: ['country', 'essround', 'ipfrule', 'ipmodst', 'ipbhprp', 'imptrad'],
  // MISSING = ipfrule-imptrad (7-9): the country codes 7, 8 and 9 are countries
  missing: [7, 8, 9],
  missingIn: ['ipfrule', 'ipmodst', 'ipbhprp', 'imptrad'],
  file: 'mplus/webnote18-ess05traco.csv',
  page: 'https://www.statmodel.com/Alignment.shtml',
} as const satisfies RemoteData;

/** The Byrne data files the examples use (each from the one pinned archive). */
/** Chapter 5: the Chinese Beck Depression Inventory II of 486 Hong Kong adolescents (free format, ordinal 0–3). */
export const BYRNE_BDI = byrneData('bdihk2c2.dat', [
  'LINKVAR',
  'GENDER',
  'AGE',
  ...Array.from({ length: 20 }, (_, i) => `CBDI2_${i + 1}`),
]);

/** Chapter 11: mood and social adjustment of 405 Hong Kong women after breast cancer surgery, three occasions (free format,
 *  missing values coded *). */
export const BYRNE_HKCANCER = byrneData('hkcancer_red2.dat', [
  ...['AGE_GP', 'SURG_TX', 'MOOD2', 'MOOD3', 'MOOD4', 'SOCADJ2', 'SOCADJ3', 'SOCADJ4'],
  ...['AGE', 'AGE2', 'SURG_TX2'],
]);

export const BYRNE_SOURCES: RemoteData[] = [
  BYRNE_ASC7,
  BYRNE_ELEMM1,
  BYRNE_BDI,
  BYRNE_ALLSEC,
  BYRNE_HKCANCER,
  BYRNE_MBI_GROUPS,
  BYRNE_SDQ_GROUPS,
  BYRNE_ELEMIND_GROUPS,
  BYRNE_IND7MT,
  BYRNE_FVSCALE,
];

/** The pinned zip archives the server passes through (the same keys, URLs and hashes as server/src/routes/exampleData.ts). */
export const PINNED_SOURCES: RemoteData[] = [
  RELIGION_DATA,
  ...BYRNE_SOURCES,
  ...TABACHNICK_SOURCES,
  ...KEITH_SOURCES,
  ALIGNMENT_ESS,
];
