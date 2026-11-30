// Example data that is downloaded from its source each time the example is opened, because its licence does not let
// PLS Studio distribute it (or states none): where each comes from and how it is read. Pure, with no imports: the
// cache script (scripts/validation/fetch_example_data.mjs) reads it with Node directly.

/** A reshape applied after loading, as the example's source does it in its own software. */
export type Reshape =
  /** Discrete-time survival: one row per person and period at risk (until the event or the first missing period). */
  | { kind: 'personPeriod'; events: string[]; id: string; period: string; event: string }
  /** Mplus's DATA WIDETOLONG: each set of wide columns becomes one long column, a row per id and repetition (0, 1, ...). */
  | { kind: 'wideToLong'; wide: string[][]; long: string[]; id: string; repetition: string };

export type RemoteData =
  /** An Mplus User's Guide example (e.g. '6.19'): its input exN.M.inp and the .dat it names, from statmodel.com. */
  | { kind: 'mplus'; example: string; reshape?: Reshape }
  /** A whitespace-separated file without a header, at a pinned URL that allows cross-origin requests. */
  | { kind: 'url'; url: string; names: string[]; file: string; page: string; reshape?: Reshape }
  /**
   * One version of one file of an OSF project, pinned by its SHA-256 (OSF_FILES): an SPSS file, read as an opened
   * .sav is (R's haven). OSF sends no CORS header on its download redirects, so the PLS Studio server passes it through.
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

/** Every remote source that is not an Mplus example (those the cache script finds as mplusData('...') in src/examples). */
export const URL_SOURCES: RemoteData[] = [RICLPM_DATA];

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

/** The OSF files the server passes through (the same keys, files and hashes as server/src/routes/exampleData.ts). */
export const OSF_SOURCES: RemoteData[] = [BURGOYNE_DATA];
