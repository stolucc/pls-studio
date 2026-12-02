// @vitest-environment happy-dom
// A table downloaded as an Excel workbook: one sheet named after the table, numbers as numbers,
// formula-like text kept as text, the note below the table.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { c, Table } from './Table';

const downloads = vi.hoisted(() => [] as { name: string; blob: Blob }[]);
vi.mock('../../format', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../format')>()),
  downloadBlob: (name: string, blob: Blob) => downloads.push({ name, blob }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('downloads one worksheet with numbers as numbers', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      <Table
        title="Outer loadings"
        file="loadings"
        columns={['Indicator', 'Loading']}
        rows={[
          [c('=HYPERLINK("http://x")'), c(0.81234, undefined, 3)],
          [c('x2'), c(-0.5, undefined, 2)],
        ]}
        note="Standardised."
      />,
    ),
  );
  const excel = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Excel'))!;
  await act(async () => excel.click());
  await vi.waitFor(() => expect(downloads).toHaveLength(1));
  expect(downloads[0].name).toMatch(/-loadings\.xlsx$/);

  const dir = mkdtempSync(join(tmpdir(), 'table-xlsx-'));
  const file = join(dir, 'book.xlsx');
  writeFileSync(file, new Uint8Array(await downloads[0].blob.arrayBuffer()));
  execFileSync('unzip', ['-q', file, '-d', join(dir, 'x')]);
  const read = (part: string) => readFileSync(join(dir, 'x', part), 'utf8');
  expect(read('xl/workbook.xml')).toContain('<sheet name="Outer loadings"');
  const sheet = read('xl/worksheets/sheet1.xml');
  expect(sheet).toContain('<v>0.81234</v>');
  expect(sheet).toContain('<v>-0.5</v>');
  expect(sheet).toContain('=HYPERLINK(&quot;http://x&quot;)');
  expect(sheet).not.toContain('<f>');
  expect(sheet).toContain('Standardised.');
  act(() => root.unmount());
  host.remove();
});
