// The free-format converter (convert.ts) against scripts/validation/mplus_data.py, whose port it is: small inputs
// with the notation it has to read (the expected CSVs are what the Python script writes for them), and every Mplus
// example in the test cache (npm run data:fetch keeps the downloaded .inp and .dat files in .cache/mplus/src),
// converted by both and compared byte for byte.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  expandNames,
  fixedFormatCsv,
  freeFormatCsv,
  latin1,
  mplusCsv,
  mplusInput,
  parseFortranFormat,
} from './convert';
import { testTimeout } from '../../testTimeout';

const SYN1_INP =
  'TITLE:\tsynthetic: a test\r\n  of notation\r\nDATA:\tFILE IS "syn1.dat";  ! a comment; FILE = wrong.dat;\r\n' +
  'VARIABLE:\tNAMES ARE y1-y3 A31-a32\r\n  y1a-y1c X;\r\n\tMISSING = ALL (999, -1.5) u (9);\r\nMODEL:\tf BY y1-y3;\r\n';

describe('the free-format converter (a port of mplus_data.py)', () => {
  it('applies the missing codes only to the columns named, as MISSING = x-y (codes)', () => {
    const dat = '7 1 7\n8 9 2\n';
    expect(freeFormatCsv(dat, ['country', 'a', 'b'], [7, 8, 9]).csv).toBe(
      'country,a,b\n,1,\n,,2\n',
    );
    expect(freeFormatCsv(dat, ['country', 'a', 'b'], [7, 8, 9], 'x', ['a', 'b']).csv).toBe(
      'country,a,b\n7,1,\n8,,2\n',
    );
  });
  it('expands Mplus list notation as the Python script does, in lower case', () => {
    // (A31-a32: the prefixes differ in case, so the token stays; q5-q3 runs backwards and gives nothing)
    expect(expandNames('y1-y3 A31-a32 y1a-y1c X q5-q3 b2-c4')).toEqual([
      'y1',
      'y2',
      'y3',
      'a31-a32',
      'y1a',
      'y1b',
      'y1c',
      'x',
      'b2-c4',
    ]);
    expect(expandNames('a31-a34')).toEqual(['a31', 'a32', 'a33', 'a34']);
  });

  it('reads the file, the names and the missing-value codes from the input, comments and quotes removed', () => {
    expect(mplusInput(SYN1_INP)).toEqual({
      file: 'syn1.dat',
      names: ['y1', 'y2', 'y3', 'a31-a32', 'y1a', 'y1b', 'y1c', 'x'],
      missing: [999, -1.5, 9],
    });
    expect(mplusInput('data: file = a.dat;\nvariable: names = a b;\n')).toEqual({
      file: 'a.dat',
      names: ['a', 'b'],
      missing: [],
    });
    // A Monte Carlo study reads no data.
    expect(
      mplusInput('MONTECARLO: NAMES = y1-y4; NOBSERVATIONS = 500;\nMODEL: f BY y1-y4;'),
    ).toBeNull();
  });

  it('writes what the Python script writes: records across line breaks, *, . and the codes as empty cells, commas as separators', () => {
    const r = mplusCsv('syn1', SYN1_INP, (f) =>
      f === 'syn1.dat' ? '1 2 3 4 5\n6 7 8\n999 10 * . -1.5 1,2\n-1.50\n' : null,
    )!;
    expect(r.csv).toBe('y1,y2,y3,a31-a32,y1a,y1b,y1c,x\n1,2,3,4,5,6,7,8\n,10,,,,1,2,\n');
    expect([r.rows, r.file]).toEqual([2, 'syn1.dat']);
  });

  it('drops trailing columns the input does not name when every line has them (the generating class)', () => {
    expect(freeFormatCsv('1 0 . 7\n0 1 1 8\n\n  * 0 1 9\n', ['u1', 'u2', 'u3']).csv).toBe(
      'u1,u2,u3\n1,0,\n0,1,1\n,0,1\n',
    );
  });

  it('refuses values that do not divide into records', () => {
    expect(() => freeFormatCsv('1 2 3\n4 5\n', ['a', 'b'], [], 'syn3')).toThrow(
      'syn3: 5 values do not divide into records of 2',
    );
  });

  it('decodes bytes as ISO-8859-1, one character per byte', () => {
    expect(latin1(Uint8Array.from([0x31, 0x85, 0xe9, 0x32]))).toBe('1\u0085é2');
    // (\x85 is whitespace to Python, so it separates values as it does there)
    expect(freeFormatCsv('1\u00852\n', ['a', 'b']).csv).toBe('a,b\n1,2\n');
  });
});

const SRC = join(__dirname, '..', '..', '..', '.cache', 'mplus', 'src');
const PY = join(__dirname, '..', '..', '..', 'scripts', 'validation', 'mplus_data.py');
const python = (() => {
  try {
    execFileSync('python3', ['--version']);
    return true;
  } catch {
    return false;
  }
})();
const inputs = existsSync(SRC)
  ? readdirSync(SRC)
      .filter((f) => f.endsWith('.inp'))
      .map((f) => f.slice(0, -4))
      .sort()
  : [];

describe.skipIf(!python || !inputs.length)('every cached Mplus example', () => {
  it(
    'converts to the same bytes as mplus_data.py',
    () => {
      const out = mkdtempSync(join(tmpdir(), 'mplus-py-'));
      try {
        // The Python script's convert(), loaded from its file (python3 -I: nothing else on the path).
        execFileSync('python3', [
          '-I',
          '-c',
          [
            'import importlib.util, sys',
            `spec = importlib.util.spec_from_file_location('md', sys.argv[1]); md = importlib.util.module_from_spec(spec); spec.loader.exec_module(md)`,
            'for ex in sys.argv[4:]:',
            '    try: md.convert(sys.argv[2], ex, sys.argv[3])',
            '    except ValueError: pass',
          ].join('\n'),
          PY,
          SRC,
          out,
          ...inputs,
        ]);
        let compared = 0;
        for (const ex of inputs) {
          const read = (f: string) =>
            existsSync(join(SRC, f)) ? latin1(readFileSync(join(SRC, f))) : null;
          let mine: string | null = null;
          try {
            mine = mplusCsv(ex, read(`${ex}.inp`)!, read)?.csv ?? null;
          } catch {
            /* (the script skips it too) */
          }
          const theirs = existsSync(join(out, `${ex}.csv`))
            ? readFileSync(join(out, `${ex}.csv`), 'utf8')
            : null;
          expect(mine, ex).toBe(theirs);
          if (theirs !== null) compared++;
        }
        expect(compared).toBeGreaterThan(Math.min(100, inputs.length / 2));
      } finally {
        rmSync(out, { recursive: true, force: true });
      }
    },
    testTimeout(120_000),
  );
});

describe('fixed format (Mplus FORMAT IS …)', () => {
  it('reads Byrne’s formats: one column per item, a skipped column, two-column fields', () => {
    // asc7indm.dat's format (Byrne 2012, ch. 3) on its first line
    const line = '3433333413342233233333336546344626156666 3313 4 4 6 9';
    const names = Array.from({ length: 46 }, (_, i) => `v${i + 1}`);
    const { csv, rows } = fixedFormatCsv(line + '\n', '40F1.0,X,6F2.0', names);
    expect(rows).toBe(1);
    const row = csv.split('\n')[1].split(',');
    expect(row.slice(0, 4)).toEqual(['3', '4', '3', '3']);
    expect(row.slice(38, 46)).toEqual(['6', '6', '33', '13', '4', '4', '6', '9']);
  });

  it('reads a case over two lines (/) and fields with their own decimal point', () => {
    // ELEMIND1.DAT's format (Byrne 2012, ch. 9): 19 fields on the first line, 13 on the second
    const dat =
      '1.001.003.673.501.001.003.003.673.674.006.006.006.006.006.006.004.004.004.00    \n' +
      '2.002.253.401.252.801.331.331.671.001.006.806.506.67                            \n';
    const names = Array.from({ length: 32 }, (_, i) => `x${i + 1}`);
    const { csv, rows } = fixedFormatCsv(dat, '(19F4.2/13F4.2)', names);
    expect(rows).toBe(1);
    const row = csv.trim().split('\n')[1].split(',');
    expect(row.length).toBe(32);
    expect(row.slice(0, 3)).toEqual(['1.00', '1.00', '3.67']);
    expect(row.slice(19, 22)).toEqual(['2.00', '2.25', '3.40']);
    expect(row[31]).toBe('6.67');
  });

  it('applies implied decimals to fields written without a point; blanks, * and codes are missing', () => {
    const { csv } = fixedFormatCsv(
      '367 12  9*  \n',
      '2F3.2,F2.0,F1,F2',
      ['a', 'b', 'c', 'd', 'e'],
      [9],
    );
    expect(csv).toBe('a,b,c,d,e\n3.67,0.12,,,\n');
  });

  it('expands repeat counts and groups, and refuses what it does not read', () => {
    expect(parseFortranFormat('2(F1.0,X),I2').map((t) => t.kind)).toEqual([
      'field',
      'skip',
      'field',
      'skip',
      'field',
    ]);
    expect(() => parseFortranFormat('3A1')).toThrow(/not read/);
    expect(() => parseFortranFormat('(F1.0')).toThrow(/without its/);
    expect(() => parseFortranFormat('X')).toThrow(/no fields/);
    expect(() => fixedFormatCsv('12\n', '2F1.0', ['a'])).toThrow(/2 fields, not the 1 names/);
    expect(() => fixedFormatCsv('12\n34\n56\n', '(2F1.0/2F1.0)', ['a', 'b', 'c', 'd'])).toThrow(
      /3 lines do not divide into cases of 2/,
    );
    expect(() => fixedFormatCsv('1x\n', '2F1.0', ['a', 'b'])).toThrow(/“x” in case 1/);
  });
});
