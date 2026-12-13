// The validation manifest covers every webR test file and every plain test file recorded without R, and the reference
// scripts it names exist; the desktop-R evidence run is exactly the files of desktop-only packages.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, it } from 'vitest';
import { DESKTOP_ONLY, type RPackage } from '../rengine/bridge';
import { FEATURES } from './features';
import RUNS from './evidenceRuns.json';

const src = join(__dirname, '..');
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const webrTests = walk(src)
  .filter((p) => /\.webr\.test\.tsx?$/.test(p))
  .map((p) =>
    relative(src, p)
      .replace(/\\/g, '/')
      .replace(/\.webr\.test\.tsx?$/, ''),
  )
  .sort();
const key = (path: string) => path.replace(/^src\//, '').replace(/\.(webr\.)?test\.tsx?$/, '');

it('lists every webR test file and every file recorded without R, and no other', () => {
  expect(Object.keys(FEATURES).sort()).toEqual([...webrTests, ...RUNS.fixture.map(key)].sort());
});

it('records without R only plain test files that exist', () => {
  for (const f of RUNS.fixture) {
    expect(existsSync(join(src, '..', f)), f).toBe(true);
    expect(f, 'a webR file').not.toMatch(/webr\.test/);
  }
});

it('records in desktop R exactly the webR files whose packages are all desktop-only', () => {
  const desktop = Object.entries(FEATURES)
    .filter(
      ([k, f]) =>
        webrTests.includes(k) &&
        typeof f !== 'string' &&
        f.packages.length &&
        f.packages.every((p) => DESKTOP_ONLY.has(p as RPackage)),
    )
    .map(([k]) => k);
  expect(RUNS.desktop.map(key).sort()).toEqual(desktop.sort());
  for (const f of RUNS.desktop) expect(existsSync(join(src, '..', f)), f).toBe(true);
});

it('records in desktop R the Monte Carlo card files too slow for webR, which are webR test files of packages webR has', () => {
  expect(RUNS.desktopSlow.length).toBeGreaterThan(0);
  for (const f of RUNS.desktopSlow) {
    expect(existsSync(join(src, '..', f)), f).toBe(true);
    expect(f, f).toMatch(/^src\/examples\/cards\/model\.\w+\.webr\.test\.ts$/);
    expect(RUNS.desktop, f).not.toContain(f);
  }
});

it('records the slow Monte Carlo files one at a time, each with the cores to itself', () => {
  // Run together, each file starts its own pool of R workers: several pools on the same cores push every
  // simulation past its timeout (the 2026-12-12 desktop record: six files at once, each stopped at the hour).
  const script = JSON.parse(readFileSync(join(src, '..', 'package.json'), 'utf8')).scripts[
    'validate:evidence:desktop'
  ] as string;
  const slow = script.split(';').find((part) => part.includes('.desktopSlow'));
  expect(slow, 'a vitest run of desktopSlow on its own').toBeDefined();
  expect(slow).toContain('--no-file-parallelism');
  expect(slow).toContain('PS_NATIVE_WORKERS=');
  expect(slow).not.toContain('.desktop.');
});

it('names reference scripts that exist', () => {
  for (const [file, f] of Object.entries(FEATURES)) {
    if (typeof f === 'string') continue;
    expect(f.sources.length, file).toBeGreaterThan(0);
    for (const s of f.sources)
      if (s.script)
        expect(existsSync(join(src, '..', s.script)), `${file}: ${s.script}`).toBe(true);
  }
});
