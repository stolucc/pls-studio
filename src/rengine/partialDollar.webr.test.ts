// Partial $ matches in the bridge's own code, at run time (partialMatch.test.ts checks the requests' fields without
// R). R's `$` matches a name partially, so a read of a package's result can return another element: cobalt's
// bal.tab has no Balance under subclassification and bal$Balance returned Balance.Across.Subclass; boot.ci's
// result has percent, read as $perc. scripts/mcdc/r/partial-dollar.R runs requests with warnPartialMatchDollar and
// prints each matched call whose text is in src/rengine/R (matches inside packages are theirs). Desktop R only.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { rCall } from './bridge';
import { helperLibrary } from './nativeR';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const root = join(__dirname, '..', '..');
const corpus = readFileSync(join(root, 'scripts', 'security', 'corpus.jsonl'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l) as { call: string; req: string });

/** The bridge's own partial $ matches over these requests. */
function partialMatches(requests: { call: string; req: string }[]): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'ps-partial-'));
  try {
    const file = join(dir, 'requests.jsonl');
    writeFileSync(file, requests.map((r) => JSON.stringify(r)).join('\n') + '\n');
    const libs = [helperLibrary(), process.env.R_LIBS].filter(Boolean).join(':');
    const out = execFileSync('Rscript', ['--vanilla', 'scripts/mcdc/r/partial-dollar.R', file], {
      cwd: root,
      env: { ...process.env, R_LIBS: libs },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024,
    });
    return out.split('\n').filter(Boolean);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// (the corpus keeps 30 to 60 rows of lalonde, all treated: the full data, so subclassification runs)
it.runIf(process.env.PS_NATIVE_R)(
  'matching by subclassification and the conditional process percentile intervals read their results by exact name',
  async () => {
    const lalonde = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'MatchIt', name: 'lalonde', na: [] },
      'MatchIt',
    );
    const match = corpus.find((c) => c.call === 'ps_match(req)')!;
    const req = JSON.parse(match.req) as Record<string, unknown>;
    const subclass = {
      call: match.call,
      req: JSON.stringify({
        ...req,
        method: 'subclass',
        data: { names: lalonde.names, cols: lalonde.cols },
      }),
    };
    const cpa = corpus.filter((c) => c.call === 'ps_cpa(req)');
    expect(partialMatches([subclass, ...cpa])).toEqual([]);
  },
  900_000,
);

// One recorded request of every bridge function (on the corpus's few rows; the long-running simulations left out).
it.runIf(process.env.PS_NATIVE_R)(
  'one recorded request of every bridge function: no partial $ match in the bridge’s code',
  () => {
    const slow = new Set([
      'ps_bsem',
      'ps_dsem',
      'ps_mc',
      'ps_semtree',
      'ps_dfi',
      'ps_cb_boot',
      'ps_cb_bollen_stine',
    ]);
    const seen = new Set<string>();
    const first = corpus.filter((c) => {
      const fn = c.call.replace(/\(req\)$/, '');
      if (seen.has(fn) || slow.has(fn)) return false;
      seen.add(fn);
      return true;
    });
    expect(first.length).toBeGreaterThan(100);
    expect(partialMatches(first)).toEqual([]);
  },
  1_800_000,
);
