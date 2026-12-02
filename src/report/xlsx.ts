// Results tables as an Excel workbook (.xlsx, Office Open XML SpreadsheetML), written in the browser with
// the app's own ZIP writer: one worksheet per table, its title in the first row, the column headers in
// the second (bold, frozen), then the rows and the table's note. Numbers are real numbers, formatted with
// the decimals the app shows, so they can be computed with; text is always an inline string and never a
// formula, so nothing in a table (a column name such as "=1+1") is evaluated when the file is opened.

import { makeZip } from '../replication/zip';
import { numericColumns, type ReportCell, type ReportDoc, type TableBlock } from './blocks';

/** One worksheet: its name (see sheetName) and the table it shows. */
export interface WorkbookSheet {
  name: string;
  table: TableBlock;
}

const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const MAX_DIGITS = 10;
const STYLE_BOLD = 1;

/** The cell style of a number with d decimals (bold or not): two styles per number of decimals after the first two. */
const numberStyle = (digits: number, bold: boolean) =>
  2 + 2 * Math.min(Math.max(Math.round(digits), 0), MAX_DIGITS) + (bold ? 1 : 0);
/** Numbers of no stated precision: Excel's General format. */
const generalStyle = (bold: boolean) => (bold ? STYLE_BOLD : 0);

/** Text safe inside XML: escaped, and without the characters XML 1.0 does not allow (control characters, lone surrogates). */
export function xmlText(s: string): string {
  return s
    .replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The column letters of a 0-based column index (0 → A, 25 → Z, 26 → AA). */
export function columnLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * A valid, unique worksheet name from a table title: at most 31 characters, none of : \ / ? * [ ], not
 * starting or ending with an apostrophe, not "History" (reserved), unique ignoring case (a number added).
 */
export function sheetName(title: string, taken: Set<string>): string {
  let base = title
    .replace(/[:\\/?*[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^'+|'+$/g, '')
    .trim();
  if (!base || base.toLowerCase() === 'history') base = 'Table';
  let name = base.slice(0, 31).trim();
  for (let k = 2; taken.has(name.toLowerCase()); k++) {
    const suffix = ` (${k})`;
    name = `${base.slice(0, 31 - suffix.length).trim()}${suffix}`;
  }
  taken.add(name.toLowerCase());
  return name;
}

/** The number a cell shows, or null when it is text (or a placeholder). */
function cellNumber(cell: ReportCell): number | null {
  if (!cell.numeric) return null;
  if (cell.value !== undefined) return Number.isFinite(cell.value) ? cell.value : null;
  if (cell.text.trim() === '') return null;
  const parsed = Number(cell.text);
  return Number.isFinite(parsed) ? parsed : null;
}

function cellXml(ref: string, cell: ReportCell): string {
  const bold = !!cell.bold;
  const number = cellNumber(cell);
  if (number !== null) {
    const style = cell.digits === undefined ? generalStyle(bold) : numberStyle(cell.digits, bold);
    return `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${number}</v></c>`;
  }
  if (cell.text === '') return '';
  const style = bold ? ` s="${STYLE_BOLD}"` : '';
  return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xmlText(cell.text)}</t></is></c>`;
}

const textCell = (text: string, bold = false): ReportCell => ({ text, numeric: false, bold });

function rowXml(r: number, cells: ReportCell[]): string {
  const inner = cells.map((cell, j) => cellXml(`${columnLetters(j)}${r}`, cell)).join('');
  return `<row r="${r}">${inner}</row>`;
}

/** A worksheet: title, headers (frozen below them), rows, then the note after a blank row. */
function sheetXml(t: TableBlock): string {
  const numeric = numericColumns(t);
  const header = t.columns.map((h) => textCell(h, true));
  const rows = [rowXml(1, [textCell(t.title, true)]), rowXml(2, header)];
  t.rows.forEach((row, i) => rows.push(rowXml(i + 3, row)));
  if (t.note) rows.push(rowXml(t.rows.length + 4, [textCell(t.note)]));
  // Column widths from the longest header or value (the title and note overflow into empty cells).
  const ncol = Math.max(t.columns.length, ...t.rows.map((r) => r.length), 1);
  const widths = Array.from({ length: ncol }, (_, j) => {
    const lengths = [t.columns[j] ?? '', ...t.rows.map((r) => r[j]?.text ?? '')].map(
      (s) => s.length,
    );
    const chars = Math.max(...lengths, numeric[j] ? 8 : 4);
    return Math.min(chars + 2, 60);
  });
  const cols = widths
    .map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`)
    .join('');
  const frozen =
    '<sheetViews><sheetView workbookViewId="0">' +
    '<pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/>' +
    '</sheetView></sheetViews>';
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${MAIN_NS}">` +
    `${frozen}<cols>${cols}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`
  );
}

/** Styles: 0 plain, 1 bold, then for 0 to MAX_DIGITS decimals a plain and a bold number format. */
function stylesXml(): string {
  const digits = Array.from({ length: MAX_DIGITS + 1 }, (_, d) => d);
  // (0 decimals: Excel's built-in format 1, "0"; others custom, from id 164)
  const fmtId = (d: number) => (d === 0 ? 1 : 163 + d);
  const numFmts = digits
    .filter((d) => d > 0)
    .map((d) => `<numFmt numFmtId="${fmtId(d)}" formatCode="0.${'0'.repeat(d)}"/>`)
    .join('');
  const numberXf = (d: number, font: number) => {
    const bold = font ? ' applyFont="1"' : '';
    return `<xf numFmtId="${fmtId(d)}" fontId="${font}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"${bold}/>`;
  };
  const numberXfs = digits.flatMap((d) => [numberXf(d, 0), numberXf(d, 1)]).join('');
  const xfs =
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    numberXfs;
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="${MAIN_NS}">` +
    `<numFmts count="${MAX_DIGITS}">${numFmts}</numFmts>` +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="${2 + 2 * (MAX_DIGITS + 1)}">${xfs}</cellXfs>` +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>'
  );
}

/** The workbook: one worksheet per table, in order. Throws when there are no tables. */
export async function workbookXlsx(sheets: WorkbookSheet[], when = new Date()): Promise<Blob> {
  if (!sheets.length) throw new Error('There are no tables to export.');
  const sheetEntries = sheets.map(
    (s, i) => `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
  );
  const workbook =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">` +
    `<sheets>${sheetEntries.join('')}</sheets></workbook>`;
  const sheetRels = sheets.map(
    (_, i) =>
      `<Relationship Id="rId${i + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
  );
  const workbookRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${PKG_REL_NS}">` +
    sheetRels.join('') +
    `<Relationship Id="rId${sheets.length + 1}" Type="${REL_NS}/styles" Target="styles.xml"/>` +
    '</Relationships>';
  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${PKG_REL_NS}">` +
    `<Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/>` +
    '</Relationships>';
  const sheetTypes = sheets.map(
    (_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  );
  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheetTypes.join('') +
    '</Types>';
  const zip = await makeZip(
    [
      { path: '[Content_Types].xml', data: contentTypes },
      { path: '_rels/.rels', data: rootRels },
      { path: 'xl/workbook.xml', data: workbook },
      { path: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { path: 'xl/styles.xml', data: stylesXml() },
      ...sheets.map((s, i) => ({
        path: `xl/worksheets/sheet${i + 1}.xml`,
        data: sheetXml(s.table),
      })),
    ],
    when,
  );
  return new Blob([zip], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/**
 * The report's tables as a workbook: a contents sheet first (the report's title and date, then each table's
 * sheet, the section and card it belongs to, and its title), then one sheet per table. Text, figures and
 * lists stay in the HTML and Word reports.
 */
export async function reportWorkbook(doc: ReportDoc, when = new Date()): Promise<Blob> {
  const taken = new Set<string>(['contents']);
  const sheets: WorkbookSheet[] = [];
  const index: ReportCell[][] = [];
  let section = '';
  let card = '';
  for (const block of doc.blocks) {
    if (block.kind === 'heading' && block.level === 2) {
      section = block.text;
      card = '';
    } else if (block.kind === 'heading' && block.level === 3) {
      card = block.text;
    } else if (block.kind === 'table') {
      const name = sheetName(block.title, taken);
      sheets.push({ name, table: block });
      index.push([textCell(name), textCell(section), textCell(card), textCell(block.title)]);
    }
  }
  if (!sheets.length) throw new Error('The report has no tables to put in a workbook.');
  const contents: TableBlock = {
    kind: 'table',
    title: `${doc.title} (${doc.date})`,
    columns: ['Sheet', 'Section', 'Card', 'Table'],
    rows: index,
    note: 'Text, figures and lists of the report are in its HTML and Word versions.',
  };
  return workbookXlsx([{ name: 'Contents', table: contents }, ...sheets], when);
}
