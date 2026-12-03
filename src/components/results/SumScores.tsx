// The sum-score benchmark tab of PLS results (engine/sumScores.ts; Rigdon 2012): the model refitted with plain sum
// scores, side by side with PLS, and how closely each PLS composite follows its sum score.

import { useMemo } from 'react';
import { sumScoreBenchmark } from '../../engine/sumScores';
import type { PlsResult } from '../../engine/types';
import { toSpec } from '../../model/project';
import { plsOptionsOf } from '../../runOptions';
import { useStore } from '../../store';
import { c, Table } from './Table';
import { useFrozenResult } from './frozen';

export function SumScoreBenchmarkView({ pls }: { pls: PlsResult }) {
  const frozen = useFrozenResult();
  const data = useStore((s) => s.data);
  const model = useStore((s) => s.model);
  const settings = useStore((s) => s.settings);
  const out = useMemo(() => {
    if (frozen)
      return {
        error: 'The benchmark is computed for the current model: calculate it again to see it.',
      };
    if (pls.approach && pls.approach !== 'PLS-PM')
      return {
        error:
          'The benchmark compares PLS weights with sum scores: choose PLS path modeling as the weighting approach.',
      };
    if (pls.ordinal?.length) return { error: 'The benchmark is not computed for ordinal PLS.' };
    if (!data || data.cols.length === 0) return { error: 'The benchmark needs the raw data.' };
    try {
      return { b: sumScoreBenchmark(data, toSpec(model), plsOptionsOf(settings), pls) };
    } catch (e) {
      return { error: `The sum scores could not be computed: ${(e as Error).message}` };
    }
  }, [frozen, data, model, settings, pls]);
  if (!out.b) return <div className="empty-results">{out.error}</div>;
  const b = out.b;
  const name = pls.consistent ? 'PLSc' : 'PLS';
  const diffCls = (d: number) => (Math.abs(d) >= 0.1 ? 'bad' : Math.abs(d) >= 0.05 ? 'warn' : '');
  return (
    <div className="tables">
      <p className="hint">
        The same model with every construct a plain sum score: its indicators standardised and added
        up, each with the same weight (Rigdon 2012). Sum scores need no estimation and are hard to
        beat; where they give the same answers as {name}, the weighting adds little, and where they
        part, the weights are doing something worth understanding.
      </p>
      <Table
        title={`Path coefficients: ${name} and sum scores`}
        file="sum-score-paths"
        columns={['Path', name, 'Sum scores', 'Difference']}
        rows={b.paths.map((p) => [
          c(`${p.from} → ${p.to}`),
          c(p.pls),
          c(p.sum),
          c(p.pls - p.sum, diffCls(p.pls - p.sum)),
        ])}
        note={`Standardised. A difference of .05 or more is marked, .10 or more in red.${pls.consistent ? ' PLSc corrects its paths for measurement error and sum scores do not, so part of the difference is that correction.' : ''}`}
      />
      <Table
        title="R²"
        file="sum-score-r2"
        columns={['Construct', name, 'Sum scores']}
        rows={b.r2.map((r) => [c(r.construct), c(r.pls), c(r.sum)])}
      />
      <Table
        title={`How closely each ${name} score follows its sum score`}
        file="sum-score-agreement"
        columns={['Construct', 'Correlation']}
        rows={b.agreement.map((a) => [c(a.construct), c(a.r, a.r < 0.95 ? 'warn' : '')])}
        note={`The correlation of each construct’s ${name} score with its sum score. Near 1 the weights barely matter; below .95 (marked) the weights favour some indicators over others: look at that construct’s weights under Loadings & weights.`}
      />
    </div>
  );
}
