// The Data tab's pager: which rows of how many are shown, and how to see the others
// (rows per page; previous and next disabled at the ends).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PAGE_SIZES, RowPager } from './DataViewer';

const html = (page: number, size: number, rows: number) =>
  renderToStaticMarkup(
    <RowPager
      page={page}
      pages={Math.max(1, Math.ceil(rows / size))}
      size={size}
      rows={rows}
      setPage={() => {}}
      setSize={() => {}}
    />,
  );

describe('Data tab pager', () => {
  it('says which rows are shown out of all of them', () => {
    expect(html(0, 100, 500)).toContain('Rows 1–100 of 500');
    expect(html(4, 100, 500)).toContain('Rows 401–500 of 500');
    expect(html(0, 500, 500)).toContain('Rows 1–500 of 500');
    expect(html(0, 100, 0)).toContain('Rows 0–0 of 0');
  });

  it('labels the buttons and disables them at the ends', () => {
    const first = html(0, 100, 500);
    expect(first).toMatch(/<button[^>]*disabled=""[^>]*>‹ Previous/);
    expect(first).not.toMatch(/<button[^>]*disabled=""[^>]*>Next/);
    expect(html(4, 100, 500)).toMatch(/<button[^>]*disabled=""[^>]*>Next ›/);
  });

  it('offers the rows-per-page sizes, the current one selected', () => {
    const h = html(0, 500, 2000);
    for (const n of PAGE_SIZES) expect(h).toContain(`${n} per page`);
    expect(h).toMatch(/<option value="500" selected="">500 per page/);
  });
});
