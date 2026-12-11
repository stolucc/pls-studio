// The unit tests with MC/DC instrumentation (scripts/mcdc; npm run test:mcdc): the app's vitest configuration, with
// the files in scope (scripts/mcdc/scope.mjs) instrumented and the recorder loaded first. The records go to MCDC_DIR
// (default reports/mcdc/records), and scripts/mcdc/report.mjs turns them into the report.

import { mergeConfig } from 'vite';
import base from './vite.config';
import { mcdcVitePlugin } from './scripts/mcdc/plugin.mjs';
import { MCDC_EXCLUDE, MCDC_INCLUDE } from './scripts/mcdc/scope.mjs';

process.env.MCDC_DIR ??= 'reports/mcdc/records';

const config = mergeConfig(base, {
  plugins: [mcdcVitePlugin({ root: __dirname, include: MCDC_INCLUDE, exclude: MCDC_EXCLUDE })],
});
// (the recorder first: the other setup files may import instrumented modules)
config.test.setupFiles = ['scripts/mcdc/runtime.mjs', ...base.test.setupFiles];

export default config;
