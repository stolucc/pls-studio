// The Excel export: a workbook unzip reads back, one worksheet per table, numbers as numbers with the
// decimals shown in the app, text (even text that looks like a formula) as inline strings, valid and
// unique sheet names, and the report's contents sheet.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cellOf, type ReportDoc, type TableBlock } from './blocks';
import { columnLetters, reportWorkbook, sheetName, workbookXlsx, xmlText } from './xlsx';

/** Unzip a workbook into a new directory and return a reader of its parts. */
async function unpack(blob: Blob): Promise<(part: string) => string> {
  const dir = mkdtempSync(join(tmpdir(), 'xlsx-'));
  const file = join(dir, 'book.xlsx');
  writeFileSync(file, new Uint8Array(await blob.arrayBuffer()));
  expect(execFileSync('unzip', ['-t', file]).toString()).toContain('No errors detected');
  execFileSync('unzip', ['-q', file, '-d', join(dir, 'x')]);
  return (part) => readFileSync(join(dir, 'x', part), 'utf8');
}

const loadings: TableBlock = {
  kind: 'table',
  title: 'Factor loadings',
  columns: ['Indicator', 'Loading', 'p'],
  rows: [
    [cellOf('x1'), cellOf(0.71234, 3), cellOf('< .001 ***')],
    [cellOf('=1+1'), cellOf(-0.5, 2, true), cellOf(null)],
  ],
  note: 'Standardised & rounded <here>.',
};

describe('workbookXlsx', () => {
  it('writes a valid package with numbers as numbers and text as inline strings', async () => {
    const read = await unpack(await workbookXlsx([{ name: 'Loadings', table: loadings }]));
    expect(read('[Content_Types].xml')).toContain('/xl/worksheets/sheet1.xml');
    expect(read('xl/workbook.xml')).toContain('<sheet name="Loadings" sheetId="1" r:id="rId1"/>');
    const sheet = read('xl/worksheets/sheet1.xml');
    // Title and bold headers, frozen below them.
    expect(sheet).toContain(
      '<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Factor loadings</t></is></c>',
    );
    expect(sheet).toContain(
      '<c r="B2" t="inlineStr" s="1"><is><t xml:space="preserve">Loading</t></is></c>',
    );
    expect(sheet).toContain('state="frozen"');
    // 3 decimals: style 2 + 2·3 = 8; bold with 2 decimals: 2 + 2·2 + 1 = 7.
    expect(sheet).toContain('<c r="B3" s="8"><v>0.71234</v></c>');
    expect(sheet).toContain('<c r="B4" s="7"><v>-0.5</v></c>');
    // Text that looks like a formula stays text: no <f> anywhere.
    expect(sheet).toContain('<t xml:space="preserve">=1+1</t>');
    expect(sheet).not.toContain('<f>');
    // A placeholder ("—") is written as the app shows it.
    expect(sheet).toContain('<c r="C4" t="inlineStr"><is><t xml:space="preserve">—</t></is></c>');
    // The note after a blank row, escaped.
    expect(sheet).toContain(
      '<row r="6"><c r="A6" t="inlineStr"><is><t xml:space="preserve">Standardised &amp; rounded &lt;here&gt;.</t></is></c></row>',
    );
    const styles = read('xl/styles.xml');
    expect(styles).toContain('<numFmt numFmtId="166" formatCode="0.000"/>');
  });

  it('refuses an empty workbook', async () => {
    await expect(workbookXlsx([])).rejects.toThrow(/no tables/);
  });
});

describe('helpers', () => {
  it('names columns as Excel does', () => {
    expect([0, 25, 26, 51, 52, 701, 702].map(columnLetters)).toEqual([
      'A',
      'Z',
      'AA',
      'AZ',
      'BA',
      'ZZ',
      'AAA',
    ]);
  });

  it('makes valid, unique sheet names', () => {
    const taken = new Set<string>();
    expect(sheetName('HTMT', taken)).toBe('HTMT');
    expect(sheetName('htmt', taken)).toBe('htmt (2)');
    expect(sheetName('a/b: c*d?[e]', taken)).toBe('a b c d e');
    expect(sheetName("'quoted'", taken)).toBe('quoted');
    expect(sheetName('History', taken)).toBe('Table');
    expect(sheetName('', taken)).toBe('Table (2)');
    const long = sheetName('Indicator error variances and covariances by group', taken);
    expect(long.length).toBeLessThanOrEqual(31);
    const again = sheetName('Indicator error variances and covariances by group', taken);
    expect(again).toMatch(/ \(2\)$/);
    expect(again.length).toBeLessThanOrEqual(31);
  });

  it('keeps only characters XML allows', () => {
    expect(xmlText('a\u0000b\u0007c\td\n"e"')).toBe('abc\td\n&quot;e&quot;');
  });
});

describe('reportWorkbook', () => {
  it('puts a contents sheet first, then one sheet per table with its section and card', async () => {
    const doc: ReportDoc = {
      title: 'My project',
      date: '2 December 2026',
      blocks: [
        { kind: 'heading', level: 1, text: 'My project' },
        { kind: 'heading', level: 2, text: 'Model results' },
        loadings,
        { kind: 'paragraph', text: 'Text stays in the HTML and Word reports.' },
        { kind: 'heading', level: 2, text: 'Analysis log' },
        { kind: 'heading', level: 3, text: 'Bootstrap' },
        { ...loadings, title: 'Factor loadings' },
      ],
    };
    const read = await unpack(await reportWorkbook(doc));
    const book = read('xl/workbook.xml');
    expect(book).toContain('<sheet name="Contents" sheetId="1" r:id="rId1"/>');
    expect(book).toContain('<sheet name="Factor loadings" sheetId="2" r:id="rId2"/>');
    expect(book).toContain('<sheet name="Factor loadings (2)" sheetId="3" r:id="rId3"/>');
    const contents = read('xl/worksheets/sheet1.xml');
    expect(contents).toContain('My project (2 December 2026)');
    expect(contents).toContain('<t xml:space="preserve">Analysis log</t>');
    expect(contents).toContain('<t xml:space="preserve">Bootstrap</t>');
    expect(read('xl/worksheets/sheet3.xml')).toContain('<v>0.71234</v>');
  });

  it('says so when the report has no tables', async () => {
    const doc: ReportDoc = { title: 't', date: 'd', blocks: [{ kind: 'paragraph', text: 'p' }] };
    await expect(reportWorkbook(doc)).rejects.toThrow(/no tables/);
  });
});
