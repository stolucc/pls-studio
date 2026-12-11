// The method names live in a module of their own: runs.tsx and the report builder take them from there, not from
// the run card (a component that renders a snapshot, and so the results tabs), which made import cycles
// (runs -> runCard -> snapshot -> CbTabs -> ... -> report/build -> runCard).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { METHOD_LABEL } from './methodLabel';

const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

it('names every method, and runs and the report do not import the run card', () => {
  expect(Object.keys(METHOD_LABEL).sort()).toEqual(['cbsem', 'pls', 'process']);
  expect(src('analyses/runs.tsx')).not.toMatch(/from '\.\/runCard'/);
  expect(src('report/build.tsx')).not.toMatch(/from '\.\.\/analyses\/runCard'/);
});
