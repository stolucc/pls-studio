// The R sessions (the browser's webR and the desktop helper's workers) serve every calculation in turn, so a package
// attached by one calculation stays attached for the next. A package that exports a plain function under a base-R
// generic's name then replaces the generic for later code: cSEM's predict (a function of cSEM results, not a
// generic) made metafor's predict(res) fail with "non-numeric argument to mathematical function" once a PLS model
// had run. The R bridge therefore calls such names with their package. The plain (non-generic) replacements among
// the packages the app attaches, found by scanning their exports: cSEM predict and savePlot; mice cbind, rbind and
// version (mice's cbind and rbind pass other objects on to base R's, so they are not listed here).

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = join(__dirname, 'R');
const MASKED = ['predict', 'savePlot', 'version'];

describe('the R bridge does not depend on what earlier calculations attached', () => {
  it('calls every name an attached package replaces with a plain function through its package', () => {
    const found: string[] = [];
    for (const f of readdirSync(DIR).filter((x) => x.endsWith('.R'))) {
      readFileSync(join(DIR, f), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          const code = line.replace(/^\s*#.*$/, '');
          for (const name of MASKED) {
            // (a call or a value use, not part of a longer name, not after :: or $, not an argument name)
            const re = new RegExp(`(^|[^A-Za-z0-9._:$])${name}(\\s*\\(|\\$|\\[\\[)`, 'g');
            if (re.test(code)) found.push(`${f}:${i + 1}: ${line.trim()}`);
          }
        });
    }
    expect(found).toEqual([]);
  });
});
