// MC/DC instrumentation (modified condition/decision coverage) for the unit tests: a Babel plugin that records, for
// every decision in the files it is given, which value each of its conditions had and what the decision came to, and
// a Vite plugin that applies it under vitest (vitest.mcdc.config.ts; npm run test:mcdc). scripts/mcdc/analyse.mjs
// turns the records into coverage.
//
// A decision is the test of an if, ?:, while, do-while or for, and any other && / || expression that is not part of a
// larger one (`const ok = a && b`, `return a || b`). Its conditions are the operands left after taking apart &&, ||
// and !: `if (!(a && b) || c)` has three, a, b and c. ?? is not a decision (it tests for null, not truth).
//
// Each decision is rewritten so that it records one evaluation into a record of its own (no shared stack, so an await
// inside a condition or a condition that calls instrumented code cannot mix evaluations up):
//   if (a && b)   ->   if ((_t = __mcdcB(file, 3, 2), __mcdcE(_t, __mcdcC(_t, 0, a) && __mcdcC(_t, 1, b))))
// (3: the decision's number in the file; 2: its number of conditions)
// __mcdcC records the truth of a condition and returns its value unchanged; a condition that short-circuiting left
// unevaluated stays unrecorded. _t is a variable of the enclosing function (one per decision and invocation). The
// file's decisions are registered when it loads (__mcdcReg), so a decision that never ran is counted too.
//
// Not instrumented: decisions in parameter defaults (a function's own variables are not visible there) and in
// class field initialisers outside any function, which are rare and would need another place for _t.

import { transformAsync, transformSync } from '@babel/core';
import { matchesGlob, relative, sep } from 'node:path';

/** The operators that make up a decision. */
const LOGICAL = new Set(['&&', '||']);

/**
 * The Babel plugin. Options: `file`, the name the records use for the file (relative to the repository), and
 * `collect`, an array that receives each decision's description instead of instrumenting (for the report's list of
 * every decision, run or not).
 */
export function mcdcBabelPlugin({ types: t }) {
  /** The conditions of a decision, left to right: its subexpressions that are not &&, || or !. */
  function conditionPaths(path) {
    if (path.isLogicalExpression() && LOGICAL.has(path.node.operator)) {
      return [...conditionPaths(path.get('left')), ...conditionPaths(path.get('right'))];
    }
    if (path.isUnaryExpression({ operator: '!' })) return conditionPaths(path.get('argument'));
    return [path];
  }

  /** Marks the &&, || and ! nodes of a decision, so that they are not taken for decisions of their own. */
  function markParts(path) {
    if (path.isLogicalExpression() && LOGICAL.has(path.node.operator)) {
      path.node._mcdcPart = true;
      markParts(path.get('left'));
      markParts(path.get('right'));
    } else if (path.isUnaryExpression({ operator: '!' })) {
      path.node._mcdcPart = true;
      markParts(path.get('argument'));
    }
  }

  /** Whether the expression sits where the enclosing function's variables are not visible (a parameter default). */
  function inParameters(path) {
    return Boolean(path.findParent((p) => p.listKey === 'params' && p.parentPath?.isFunction()));
  }

  function instrument(testPath, state) {
    if (!testPath?.node || testPath.node._mcdcDone) return;
    if (inParameters(testPath)) return;
    const holder = testPath.scope.getFunctionParent() ?? testPath.scope.getProgramParent();
    if (!holder.path.isFunction() && !holder.path.isProgram()) return;
    if (!testPath.scope.getFunctionParent() && testPath.findParent((p) => p.isClassProperty()))
      return;

    markParts(testPath);
    const conditions = conditionPaths(testPath);
    const id = state.decisions.length;
    const loc = testPath.node.loc?.start ?? { line: 0, column: 0 };
    const source = state.code.slice(testPath.node.start, testPath.node.end);
    state.decisions.push({
      line: loc.line,
      column: loc.column + 1,
      conditions: conditions.length,
      source: source.length > 160 ? `${source.slice(0, 157)}...` : source,
      kinds: conditions.map((c) => state.code.slice(c.node.start, c.node.end).slice(0, 80)),
    });
    if (state.collect) return;

    const token = holder.generateUidIdentifier('mcdc');
    holder.push({ id: token, kind: 'var' });
    conditions.forEach((c, k) => {
      c.replaceWith(
        t.callExpression(t.identifier('__mcdcC'), [token, t.numericLiteral(k), c.node]),
      );
      c.node._mcdcDone = true;
    });
    const begin = t.assignmentExpression(
      '=',
      token,
      t.callExpression(t.identifier('__mcdcB'), [
        t.stringLiteral(state.file),
        t.numericLiteral(id),
        t.numericLiteral(conditions.length),
      ]),
    );
    const end = t.callExpression(t.identifier('__mcdcE'), [token, testPath.node]);
    const wrapped = t.sequenceExpression([begin, end]);
    wrapped._mcdcDone = true;
    testPath.replaceWith(wrapped);
  }

  return {
    name: 'mcdc',
    visitor: {
      Program: {
        enter(path, state) {
          state.file = state.opts.file;
          state.collect = Array.isArray(state.opts.collect) ? state.opts.collect : null;
          state.decisions = state.collect ?? [];
          state.code = path.hub.file.code;
        },
        exit(path, state) {
          if (state.collect || !state.decisions.length) return;
          const table = t.valueToNode(state.decisions);
          path.unshiftContainer(
            'body',
            t.expressionStatement(
              t.callExpression(t.identifier('__mcdcReg'), [t.stringLiteral(state.file), table]),
            ),
          );
        },
      },
      'IfStatement|WhileStatement|DoWhileStatement|ForStatement|ConditionalExpression'(
        path,
        state,
      ) {
        instrument(path.get('test'), state);
      },
      LogicalExpression(path, state) {
        if (!LOGICAL.has(path.node.operator) || path.node._mcdcPart || path.node._mcdcDone) return;
        instrument(path, state);
      },
    },
  };
}

/** Babel options shared by instrumenting and collecting: TypeScript and JSX are parsed and written back as they are. */
export const babelOptions = (file, pluginOptions) => ({
  filename: file,
  babelrc: false,
  configFile: false,
  sourceMaps: true,
  parserOpts: { plugins: ['typescript', 'jsx'] },
  plugins: [[mcdcBabelPlugin, { file, ...pluginOptions }]],
});

/** Whether a repository-relative path is held to MC/DC (scripts/mcdc/scope.mjs). */
export function inScope(relative, include, exclude) {
  return (
    include.some((g) => matchesGlob(relative, g)) && !exclude.some((g) => matchesGlob(relative, g))
  );
}

/** The Vite plugin for vitest: instruments the files in scope before esbuild strips their types. */
export function mcdcVitePlugin({ root, include, exclude }) {
  return {
    name: 'mcdc-instrument',
    enforce: 'pre',
    async transform(code, id) {
      const path = id.split('?')[0];
      if (!/\.(ts|tsx)$/.test(path)) return null;
      const file = relative(root, path).split(sep).join('/');
      if (file.startsWith('..') || !inScope(file, include, exclude)) return null;
      const out = await transformAsync(code, babelOptions(file, {}));
      return out ? { code: out.code, map: out.map } : null;
    },
  };
}

/** Every decision of a file, run or not (for the report), without instrumenting it. */
export function collectDecisions(code, file) {
  const collect = [];
  transformSync(code, { ...babelOptions(file, { collect }), sourceMaps: false, code: false });
  return collect;
}
