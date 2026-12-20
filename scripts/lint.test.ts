// The lint step (oxlint, .oxlintrc.json) still enforces the rules the project relies on: React's rules of hooks,
// unused variables (with the "_" escape), no explicit any, and the eslint-disable comments already in the code.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const bin = join(
  root,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'oxlint.cmd' : 'oxlint',
);
const dir = mkdtempSync(join(tmpdir(), 'ps-lint-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

interface Finding {
  code: string;
  severity: string;
  filename: string;
}

/** The findings oxlint reports for one file, under the project's configuration. */
function lint(name: string, source: string): Finding[] {
  writeFileSync(join(dir, name), source);
  const r = spawnSync(bin, ['-c', join(root, '.oxlintrc.json'), '--format=json', join(dir, name)], {
    encoding: 'utf8',
  });
  const out = JSON.parse(r.stdout) as { diagnostics: Finding[] };
  return out.diagnostics;
}

const codes = (f: Finding[]) => f.map((d) => `${d.severity}:${d.code}`).sort();

describe('lint configuration', () => {
  it('flags a hook called conditionally as an error', () => {
    const f = lint(
      'hooks.tsx',
      `import { useState } from 'react';
export function C({ on }: { on: boolean }) {
  if (on) {
    const [v] = useState(0);
    return v;
  }
  return 0;
}
`,
    );
    expect(codes(f)).toContain('error:react-hooks(rules-of-hooks)');
  });

  it('warns about a missing effect dependency', () => {
    const f = lint(
      'deps.tsx',
      `import { useEffect } from 'react';
export function C({ n }: { n: number }) {
  useEffect(() => {
    console.log(n);
  }, []);
  return null;
}
`,
    );
    expect(codes(f)).toEqual(['warning:react-hooks(exhaustive-deps)']);
  });

  it('flags unused variables, but not ones named with a leading underscore', () => {
    const f = lint(
      'unused.ts',
      `export function f(a: number, _b: number) {
  const unused = 1;
  const _kept = 2;
  return a;
}
`,
    );
    expect(codes(f)).toEqual(['error:eslint(no-unused-vars)']);
  });

  it('flags explicit any, and honours the eslint-disable comments the code uses', () => {
    expect(codes(lint('any.ts', 'export const x = 1 as any;\n'))).toEqual([
      'error:typescript(no-explicit-any)',
    ]);
    expect(
      lint(
        'disabled.ts',
        '// eslint-disable-next-line @typescript-eslint/no-explicit-any\nexport const x = 1 as any;\n',
      ),
    ).toEqual([]);
  });
});
