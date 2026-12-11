// The name of each estimation method, as runs, run cards and the report show it (a module of its own, so that
// they need not import each other).

import type { Settings } from '../model/project';

export const METHOD_LABEL: Record<Settings['method'], string> = {
  pls: 'PLS-SEM',
  cbsem: 'CB-SEM',
  process: 'Conditional process analysis',
};
