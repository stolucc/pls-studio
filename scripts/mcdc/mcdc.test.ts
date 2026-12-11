// The MC/DC tool (scripts/mcdc): the instrumentation keeps what the code does and records each decision's
// conditions as they were evaluated, and the analysis finds the independence pairs of the textbook cases
// (Chilenski & Miller 1994; Hayhurst et al. 2001, NASA/TM-2001-210876).

import { transformSync } from '@babel/core';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyseDecision, mergeRecords, pct, summarise } from './analyse.mjs';
import { babelOptions, collectDecisions, inScope } from './plugin.mjs';

/** Instruments `source` (the body of a function of `params`) and returns the function with its recorder. */
function instrumented(params: string[], source: string) {
  const code = transformSync(`function f(${params.join(', ')}) {\n${source}\n}`, {
    ...babelOptions('t.ts', {}),
    sourceMaps: false,
  })!.code!;
  const seen = new Map<string, Set<string>>();
  let table: { conditions: number; source: string }[] = [];
  const reg = (_file: string, t: typeof table) => (table = t);
  const begin = (file: string, id: number, n: number) => ({
    key: `${file}:${id}`,
    n,
    values: [] as string[],
  });
  const cond = (r: { values: string[] }, k: number, v: unknown) => {
    r.values[k] = v ? '1' : '0';
    return v;
  };
  const end = (r: { key: string; n: number; values: string[] }, v: unknown) => {
    let vector = '';
    for (let k = 0; k < r.n; k++) vector += r.values[k] ?? '-';
    if (!seen.has(r.key)) seen.set(r.key, new Set());
    seen.get(r.key)!.add(`${vector}:${v ? '1' : '0'}`);
    return v;
  };
  const f = new Function('__mcdcReg', '__mcdcB', '__mcdcC', '__mcdcE', `${code}\nreturn f;`)(
    reg,
    begin,
    cond,
    end,
  ) as (...args: unknown[]) => unknown;
  const evals = (id: number) => [...(seen.get(`t.ts:${id}`) ?? [])].sort();
  return { f, evals, table: () => table, code };
}

describe('the instrumentation', () => {
  it('keeps the values and short-circuiting of && and ||, and records unevaluated conditions as -', () => {
    const { f, evals } = instrumented(['a', 'b'], 'if (a && b) return 1; return 0;');
    expect([f(true, true), f(true, false), f(false, true)]).toEqual([1, 0, 0]);
    expect(evals(0)).toEqual(['0-:0', '10:0', '11:1']);
  });

  it('returns the operands themselves, not booleans, from a value decision', () => {
    const { f, evals } = instrumented(['a', 'b'], 'return a || b;');
    expect(f(0, 'x')).toBe('x');
    expect(f({ k: 1 }, null)).toEqual({ k: 1 });
    expect(evals(0)).toEqual(['01:1', '1-:1']);
  });

  it('takes conditions apart through ! and nesting: !(a && b) || c has three', () => {
    const { f, table, evals } = instrumented(['a', 'b', 'c'], 'return !(a && b) || c ? 1 : 0;');
    expect(table()[0].conditions).toBe(3);
    expect(f(true, true, false)).toBe(0);
    expect(f(false, true, false)).toBe(1);
    expect(evals(0)).toEqual(['0--:1', '110:0']);
  });

  it('records a decision inside a condition as a decision of its own', () => {
    const { f, table } = instrumented(['a', 'b', 'c'], 'return (a ? b : c) && b;');
    expect(table().map((d) => d.source)).toEqual(['(a ? b : c) && b', 'a']);
    expect(f(true, 1, 0)).toBe(1);
  });

  it('works with await inside a condition, each evaluation in a record of its own', async () => {
    const code = transformSync(
      'async function g(a, p) { if (a && (await p)) return 1; return 0; }',
      { ...babelOptions('t.ts', {}), sourceMaps: false },
    )!.code!;
    const records: string[] = [];
    const g = new Function('__mcdcReg', '__mcdcB', '__mcdcC', '__mcdcE', `${code}\nreturn g;`)(
      () => {},
      (_f: string, _i: number, n: number) => ({ n, values: [] as string[] }),
      (r: { values: string[] }, k: number, v: unknown) => ((r.values[k] = v ? '1' : '0'), v),
      (r: { n: number; values: string[] }, v: unknown) => {
        records.push(`${r.values.join('')}:${v ? 1 : 0}`);
        return v;
      },
    ) as (a: boolean, p: Promise<boolean>) => Promise<number>;
    const slow = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 5));
    const results = await Promise.all([g(true, slow), g(true, Promise.resolve(true))]);
    expect(results).toEqual([0, 1]);
    expect(records.sort()).toEqual(['10:0', '11:1']);
  });

  it('counts loops and ?: and leaves ?? and parameter defaults alone', () => {
    const decisions = collectDecisions(
      [
        'function h(x = a && b) {',
        '  for (let i = 0; i < n && ok; i++) {}',
        '  while (go) {}',
        '  const y = p ?? q;',
        '  return x ? 1 : 2;',
        '}',
      ].join('\n'),
      't.ts',
    );
    expect(decisions.map((d) => [d.source, d.conditions])).toEqual([
      ['i < n && ok', 2],
      ['go', 1],
      ['x', 1],
    ]);
  });

  it('parses TypeScript and leaves it to esbuild', () => {
    const decisions = collectDecisions(
      'export function k(v: number | null): boolean { return v !== null && (v as number) > 0; }',
      't.ts',
    );
    expect(decisions).toHaveLength(1);
    expect(decisions[0].kinds).toEqual(['v !== null', '(v as number) > 0']);
  });
});

describe('the analysis', () => {
  it('a && b: TT, FT and TF show both conditions; TT and FF alone show neither', () => {
    // (with short-circuiting FT is recorded as 0-)
    expect(analyseDecision(2, ['11:1', '0-:0', '10:0']).covered).toBe(2);
    expect(analyseDecision(2, ['11:1', '0-:0']).covered).toBe(1);
    expect(analyseDecision(2, ['11:1']).covered).toBe(0);
  });

  it('a || b: FF, TF (1-) and FT show both', () => {
    expect(analyseDecision(2, ['00:0', '1-:1', '01:1']).covered).toBe(2);
    expect(analyseDecision(2, ['1-:1', '01:1']).covered).toBe(0);
  });

  it('(a && b) || c: four evaluations suffice, and the pair for each condition is found', () => {
    const a = analyseDecision(3, ['11-:1', '0-0:0', '100:0', '0-1:1']);
    expect(a.covered).toBe(3);
    expect(a.pairs.map((p) => p!.map((e) => e.vector).sort())).toEqual([
      ['0-0', '11-'],
      ['100', '11-'],
      ['0-0', '0-1'],
    ]);
  });

  it('a pair in which two evaluated conditions both change shows neither', () => {
    // (every condition differs between the two, so none is shown deciding on its own)
    const a = analyseDecision(3, ['111:1', '000:0']);
    expect(a.covered).toBe(0);
  });

  it('one condition: covered when the decision came out both ways', () => {
    expect(analyseDecision(1, ['1:1', '0:0']).covered).toBe(1);
    expect(analyseDecision(1, ['1:1']).covered).toBe(0);
    const never = analyseDecision(1, undefined);
    expect([never.evaluated, never.covered]).toEqual([false, 0]);
  });

  it('summarises per file, counts decisions never run, and merges records of several processes', () => {
    const decisions = {
      'src/x.ts': [
        { line: 1, column: 1, conditions: 2, source: 'a && b', kinds: ['a', 'b'] },
        { line: 2, column: 1, conditions: 1, source: 'c', kinds: ['c'] },
      ],
    };
    const { evaluations } = mergeRecords([
      { decisions, evaluations: { 'src/x.ts:0': ['11:1', '0-:0'] } },
      { decisions: {}, evaluations: { 'src/x.ts:0': ['10:0', '11:1'] } },
    ]);
    const { files, total } = summarise(decisions, evaluations);
    expect(total).toEqual({
      decisions: 2,
      decisionsCovered: 1,
      conditions: 3,
      conditionsCovered: 2,
      mcdcDecisions: 1,
    });
    expect(files['src/x.ts'].gaps).toEqual([
      { line: 2, column: 1, source: 'c', evaluated: false, outcomes: '', missing: ['c'] },
    ]);
    expect([pct(2, 3), pct(0, 0)]).toEqual([66.6, 100]);
  });

  it('the scope takes the engine and leaves out tests and fixtures', () => {
    const inc = ['src/engine/**/*.ts'];
    const exc = ['**/*.test.ts', '**/__fixtures__/**'];
    expect(inScope('src/engine/pls.ts', inc, exc)).toBe(true);
    expect(inScope('src/engine/pls.test.ts', inc, exc)).toBe(false);
    expect(inScope('src/engine/__fixtures__/x.ts', inc, exc)).toBe(false);
    expect(inScope('src/components/App.tsx', inc, exc)).toBe(false);
  });
});

// The R side (scripts/mcdc/r/runtime.R), run in desktop R when there is one: the same records for the same code.
const hasR = spawnSync('Rscript', ['--version']).status === 0;

/** Runs `body` in R after loading the R recorder; returns what it printed. */
function inR(body: string): string {
  const runtime = JSON.stringify(join(__dirname, 'r', 'runtime.R'));
  const r = spawnSync('Rscript', ['--vanilla', '-e', `source(${runtime})\n${body}`], {
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout;
}
const printEvaluations =
  'for (k in sort(ls(.mcdc$evaluations))) cat(k, sort(.mcdc$evaluations[[k]]), "\\n")';

describe.runIf(hasR)('the R instrumentation', () => {
  it('keeps the results and short-circuiting, records conditions under &&, || and !, and counts while loops', () => {
    const out = inR(
      [
        'f <- tempfile(fileext = ".R")',
        'writeLines(c(',
        '  "f <- function(a, b, c = NULL) {",',
        '  "  m <- matrix(1:4, 2); x <- m[, 1]",',
        "  \"  if (a && (b || !is.null(c))) 'yes' else 'no'\",",
        '  "}",',
        '  "g <- function(n) { i <- 0; while (i < n && i < 3) i <- i + 1; q <- quote(a && b); fm <- y ~ a; list(i, q) }"',
        '), f)',
        'mcdc_source(f, "t.R")',
        'cat(f(TRUE, TRUE), f(TRUE, FALSE), f(FALSE, TRUE), f(TRUE, FALSE, 1), "\\n")',
        'r <- g(5); cat(r[[1]], deparse(r[[2]]), "\\n")',
        'cat(vapply(.mcdc$decisions[["t.R"]], function(d) paste(d$line, d$conditions, d$source), ""), sep = "\\n")',
        printEvaluations,
      ].join('\n'),
    );
    expect(out.trim().split('\n')).toEqual([
      'yes no no yes ',
      // (quoted code is left as written)
      '3 a && b ',
      '3 3 a && (b || !is.null(c))',
      '5 2 i < n && i < 3',
      't.R:0 0--:0 100:1 101:0 11-:1 ',
      // (i < n never false for g(5): the loop ends on i < 3)
      't.R:1 10:0 11:1',
    ]);
  });

  it("records code kept as text when ps_run runs it, in the script's own environment", () => {
    const out = inR(
      [
        'PS_T_FUNCTIONS <- c("t_pos <- function(x) {", "  if (x > k || is.na(x)) 1 else 0", "}")',
        '.mcdc$origin$PS_T_FUNCTIONS <- "src/rengine/R/t.R"',
        'mcdc_text("PS_T_FUNCTIONS", PS_T_FUNCTIONS)',
        'lines <- mcdc_lines(c("k <- 2", PS_T_FUNCTIONS, "r <- c(t_pos(3), t_pos(1))"))',
        'cat(lines, sep = "\\n")',
        'env <- new.env(); eval(parse(text = lines), env); cat(env$r, "\\n")',
        printEvaluations,
      ].join('\n'),
    );
    expect(out.trim().split('\n')).toEqual([
      'k <- 2',
      '.mcdcDefine("PS_T_FUNCTIONS", environment())',
      'r <- c(t_pos(3), t_pos(1))',
      '1 0 ',
      'src/rengine/R/t.R#PS_T_FUNCTIONS:0 00:0 1-:1',
    ]);
  });

  it('keeps functions whose body is NULL (assigning NULL into a call deletes the element)', () => {
    const out = inR(
      [
        'f <- tempfile(fileext = ".R")',
        'writeLines("h <- function(n) lapply(seq_len(n), function(p) NULL)", f)',
        'mcdc_source(f, "t.R")',
        'cat(identical(h(2), list(NULL, NULL)), "\\n")',
      ].join('\n'),
    );
    expect(out.trim()).toBe('TRUE');
  });

  it('leaves alone a vector that is not only function definitions', () => {
    const out = inR('cat(is.null(mcdc_text("PS_X", c("x <- 1", "if (x > 0) print(x)"))), "\\n")');
    expect(out.trim()).toBe('TRUE');
  });
});
