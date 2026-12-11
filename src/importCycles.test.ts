// No import cycles among the app's modules (as loaded: type-only imports and dynamic import() are left out, since
// neither runs at load). A cycle makes the load order decide which module sees the other's exports undefined.

import { existsSync, readFileSync, globSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { expect, it } from 'vitest';

const root = __dirname;
const files = globSync('**/*.{ts,tsx}', { cwd: root }).filter(
  (f) => !/\.test\.tsx?$|__fixtures__|\.d\.ts$/.test(f),
);

function resolve(from: string, spec: string): string | null {
  const base = join(dirname(join(root, from)), spec);
  for (const p of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
  ]) {
    if (existsSync(p) && /\.tsx?$/.test(p)) return relative(root, p);
  }
  return null;
}

/** The modules `file` imports at load: import or export ... from, except `import type` and `export type`. */
function imports(file: string): string[] {
  const code = readFileSync(join(root, file), 'utf8');
  const out: string[] = [];
  const re = /^(?:import|export)\s+(?!type\b)(?:[^;'"]*?\s+from\s+)?'(\.[^']+)'/gm;
  for (const m of code.matchAll(re)) {
    // (an import whose every name is marked type is dropped by the compiler)
    const braces = m[0].match(/\{([^}]*)\}/);
    const names =
      braces?.[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean) ?? [];
    if (
      braces &&
      !/^import\s+\w/.test(m[0]) &&
      names.length &&
      names.every((n) => n.startsWith('type '))
    )
      continue;
    const r = resolve(file, m[1]);
    if (r) out.push(r);
  }
  return out;
}

it('the modules import each other without cycles', () => {
  const graph = new Map(files.map((f) => [f, imports(f)]));
  const state = new Map<string, 1 | 2>();
  const cycles: string[] = [];
  const stack: string[] = [];
  const visit = (f: string) => {
    state.set(f, 1);
    stack.push(f);
    for (const g of graph.get(f) ?? []) {
      if (state.get(g) === 1) cycles.push([...stack.slice(stack.indexOf(g)), g].join(' > '));
      else if (!state.has(g)) visit(g);
    }
    stack.pop();
    state.set(f, 2);
  };
  for (const f of files) if (!state.has(f)) visit(f);
  expect(cycles).toEqual([]);
});
