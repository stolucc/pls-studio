// MC/DC from the evaluations scripts/mcdc/runtime.mjs recorded. A condition is covered when two evaluations of its
// decision show it alone deciding the outcome: the outcomes differ, the condition was evaluated in both with
// different values, and every other condition either had the same value in both or was not evaluated in one of them
// (unique-cause MC/DC with short-circuit masking, the form accepted for languages whose && and || short-circuit:
// a condition left unevaluated cannot have influenced the outcome). A decision with one condition is covered when it
// came out both true and false, which is decision coverage.

/** Parses the runtime's evaluation strings ("10-:1") into vectors and outcomes. */
export function parseEvaluations(strings) {
  return strings.map((s) => {
    const [vector, outcome] = s.split(':');
    return { vector, outcome };
  });
}

/** The pair of evaluations that shows condition k deciding the outcome, or null. */
export function independencePair(evaluations, k) {
  for (let i = 0; i < evaluations.length; i++) {
    for (let j = i + 1; j < evaluations.length; j++) {
      const a = evaluations[i];
      const b = evaluations[j];
      if (a.outcome === b.outcome) continue;
      if (a.vector[k] === '-' || b.vector[k] === '-' || a.vector[k] === b.vector[k]) continue;
      let others = true;
      for (let m = 0; m < a.vector.length && others; m++) {
        if (m === k) continue;
        const x = a.vector[m];
        const y = b.vector[m];
        if (x !== y && x !== '-' && y !== '-') others = false;
      }
      if (others) return [a, b];
    }
  }
  return null;
}

/**
 * One decision's coverage: whether it came out true and false (decision coverage), and for each condition the pair
 * that shows its independent effect (null: not shown).
 */
export function analyseDecision(conditions, strings = []) {
  const evaluations = parseEvaluations(strings);
  const pairs = Array.from({ length: conditions }, (_, k) => independencePair(evaluations, k));
  return {
    evaluated: evaluations.length > 0,
    outcomeTrue: evaluations.some((e) => e.outcome === '1'),
    outcomeFalse: evaluations.some((e) => e.outcome === '0'),
    pairs,
    covered: pairs.filter(Boolean).length,
  };
}

/** Merges the runtime's per-process files into one record. */
export function mergeRecords(records) {
  const decisions = {};
  const evaluations = {};
  for (const r of records) {
    Object.assign(decisions, r.decisions);
    for (const [key, list] of Object.entries(r.evaluations)) {
      evaluations[key] = [...new Set([...(evaluations[key] ?? []), ...list])];
    }
  }
  return { decisions, evaluations };
}

/**
 * Coverage of every decision in `decisions` ({file: [{line, column, conditions, source, kinds}]}), with the
 * evaluations recorded for them: per file and in total, decisions with both outcomes, conditions shown independent,
 * and the decisions that fall short (with the conditions not shown).
 */
export function summarise(decisions, evaluations) {
  const files = {};
  const total = {
    decisions: 0,
    decisionsCovered: 0,
    conditions: 0,
    conditionsCovered: 0,
    mcdcDecisions: 0,
  };
  for (const [file, table] of Object.entries(decisions)) {
    const f = {
      decisions: 0,
      decisionsCovered: 0,
      conditions: 0,
      conditionsCovered: 0,
      mcdcDecisions: 0,
      gaps: [],
    };
    table.forEach((d, id) => {
      const a = analyseDecision(d.conditions, evaluations[`${file}:${id}`]);
      const bothWays = a.outcomeTrue && a.outcomeFalse;
      f.decisions++;
      f.conditions += d.conditions;
      f.conditionsCovered += a.covered;
      if (bothWays) f.decisionsCovered++;
      if (a.covered === d.conditions) {
        f.mcdcDecisions++;
      } else {
        f.gaps.push({
          line: d.line,
          column: d.column,
          source: d.source,
          evaluated: a.evaluated,
          outcomes: `${a.outcomeTrue ? 'T' : ''}${a.outcomeFalse ? 'F' : ''}`,
          missing: d.kinds.filter((_, k) => !a.pairs[k]),
        });
      }
    });
    for (const k of Object.keys(total)) total[k] += f[k];
    files[file] = f;
  }
  return { files, total };
}

/** A percentage with one decimal (100 when there is nothing to cover). */
export const pct = (covered, all) => (all === 0 ? 100 : Math.floor((1000 * covered) / all) / 10);
