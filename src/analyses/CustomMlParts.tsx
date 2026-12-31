// The custom likelihood card's pieces: its parameters and defined parameters as rows to edit (in place of
// "name = start" lines), and the model written out on the Model tab as the equations it fits, with what each
// expression uses: parameters, and data columns that vary from case to case (definition variables).

import { customMlExpressions, customMlNames, type CustomMlInput } from '../rengine/customml';

type Par = CustomMlInput['parameters'][number];
type Def = CustomMlInput['defined'][number];

export function ParameterRows({ value, onChange }: { value: Par[]; onChange: (v: Par[]) => void }) {
  const at = (i: number, p: Par) => onChange(value.map((x, j) => (j === i ? p : x)));
  return (
    <div className="field">
      <label>Parameters</label>
      <table className="mix-table">
        {value.length > 0 && (
          <thead>
            <tr>
              <th>name</th>
              <th>start value</th>
              <th />
            </tr>
          </thead>
        )}
        <tbody>
          {value.map((p, i) => (
            <tr key={i}>
              <td>
                <input
                  className="input"
                  aria-label={`Name of parameter ${i + 1}`}
                  style={{ width: 110 }}
                  value={p.name}
                  onChange={(e) => at(i, { ...p, name: e.target.value.replace(/[^\w.]/g, '') })}
                />
              </td>
              <td>
                <input
                  className="input num"
                  aria-label={`Start value of ${p.name || `parameter ${i + 1}`}`}
                  type="number"
                  step="any"
                  style={{ width: 80 }}
                  value={p.start}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) at(i, { ...p, start: v });
                  }}
                />
              </td>
              <td>
                <button
                  className="btn sm ghost"
                  aria-label={`Remove ${p.name || `parameter ${i + 1}`}`}
                  onClick={() => onChange(value.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        className="btn sm"
        onClick={() => {
          const taken = new Set(value.map((p) => p.name));
          let k = value.length + 1;
          while (taken.has(`p${k}`)) k++;
          onChange([...value, { name: `p${k}`, start: 0 }]);
        }}
      >
        + Parameter
      </button>
      <div className="hint">
        The names used in the expressions below; each is estimated, starting from its value.
      </div>
    </div>
  );
}

export function DefinedRows({ value, onChange }: { value: Def[]; onChange: (v: Def[]) => void }) {
  const at = (i: number, d: Def) => onChange(value.map((x, j) => (j === i ? d : x)));
  return (
    <div className="field">
      <label>Defined parameters (optional)</label>
      {value.map((d, i) => (
        <div className="mix-row" key={i}>
          <input
            className="input"
            aria-label={`Name of defined parameter ${i + 1}`}
            style={{ width: 90 }}
            value={d.name}
            onChange={(e) => at(i, { ...d, name: e.target.value.replace(/[^\w.]/g, '') })}
          />
          <span>:=</span>
          <input
            className="input"
            aria-label={`Expression of ${d.name || `defined parameter ${i + 1}`}`}
            style={{ flex: 1, minWidth: 120, fontFamily: 'var(--mono, monospace)' }}
            value={d.expr}
            onChange={(e) => at(i, { ...d, expr: e.target.value })}
          />
          <button
            className="btn sm ghost"
            aria-label={`Remove ${d.name || `defined parameter ${i + 1}`}`}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            ×
          </button>
        </div>
      ))}
      <button
        className="btn sm"
        onClick={() => onChange([...value, { name: `d${value.length + 1}`, expr: '' }])}
      >
        + Defined parameter
      </button>
      <div className="hint">
        Functions of the parameters, with delta-method standard errors (Mplus MODEL CONSTRAINT:
        NEW).
      </div>
    </div>
  );
}

/** The model as the equations the card fits. */
export function customMlEquations(o: CustomMlInput): { lhs: string; rhs: string }[] {
  const y = (j: number) => o.outcomes[j] ?? `y${j + 1}`;
  const show = (e: string) => (e.trim() ? e.trim() : '—');
  if (o.type === 'nominal') {
    const u = y(0);
    const K = o.logits.length + 1;
    return o.logits.map((e, k) => ({
      lhs: `log P(${u} = ${k + 1}) / P(${u} = ${K})`,
      rhs: show(e),
    }));
  }
  const pairs = o.outcomes.flatMap((_, a) =>
    o.outcomes.slice(a + 1).map((_, k) => [a, a + k + 1] as const),
  );
  if (o.type === 'probit')
    return [
      ...o.outcomes.map((_, j) => ({ lhs: `threshold of ${y(j)}*`, rhs: show(o.means[j] ?? '') })),
      ...o.outcomes.map((_, j) => ({ lhs: `Var(${y(j)}*)`, rhs: show(o.variances[j] ?? '') })),
      ...pairs.map(([a, b], k) => ({
        lhs: `Cov(${y(a)}*, ${y(b)}*)`,
        rhs: o.covariances[k]?.trim() || '0',
      })),
    ];
  return [
    ...o.outcomes.map((_, j) => ({ lhs: `E(${y(j)})`, rhs: show(o.means[j] ?? '') })),
    ...o.outcomes.map((_, j) => ({ lhs: `Var(${y(j)})`, rhs: show(o.variances[j] ?? '') })),
    ...pairs.map(([a, b], k) => ({
      lhs: `Cov(${y(a)}, ${y(b)})`,
      rhs: o.covariances[k]?.trim() || '0',
    })),
  ];
}

const list = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/** What the model's expressions use: parameters, data columns (definition variables), and names that are neither. */
export function customMlUses(o: CustomMlInput, columns: string[]) {
  const pars = new Set(o.parameters.map((p) => p.name));
  const usedPars = new Set<string>();
  const usedCols = new Set<string>();
  const unknown = new Set<string>();
  for (const [, e] of customMlExpressions(o)) {
    if (!e.trim()) continue;
    let names: string[] = [];
    try {
      names = customMlNames(e);
    } catch {
      continue;
    }
    for (const n of names) {
      if (pars.has(n)) usedPars.add(n);
      else if (columns.includes(n)) usedCols.add(n);
      else unknown.add(n);
    }
  }
  return {
    parameters: o.parameters.map((p) => p.name).filter((n) => usedPars.has(n)),
    unused: o.parameters.map((p) => p.name).filter((n) => n && !usedPars.has(n)),
    columns: [...usedCols],
    unknown: [...unknown],
  };
}

export function CustomMlModelView({ o, columns }: { o: CustomMlInput; columns: string[] }) {
  if (!o.outcomes.length)
    return <div className="hint">Choose the outcome{o.type === 'nominal' ? '' : 's'}.</div>;
  const eqs = customMlEquations(o);
  const uses = customMlUses(o, columns);
  const what =
    o.type === 'nominal'
      ? `${o.outcomes[0]} is a nominal outcome: the probability of each category is its exp(logit) over the sum of them all, the last category’s logit 0.`
      : o.type === 'probit'
        ? `${list(o.outcomes)} ${o.outcomes.length > 1 ? 'are binary outcomes, each' : 'is a binary outcome,'} 1 when a normal latent response (${o.outcomes.map((y) => `${y}*`).join(', ')}, mean 0) is above its threshold${o.outcomes.length > 1 ? '; the two latent responses are bivariate normal' : ''}.`
        : `${list(o.outcomes)} ${o.outcomes.length > 1 ? 'are' : 'is'} multivariate normal with the means, variances and covariances below.`;
  return (
    <div className="mix-picture">
      <div className="mix-section-title">The model</div>
      <p className="hint" style={{ marginTop: 0 }}>
        {what}
      </p>
      <table className="mix-table custom-ml-equations">
        <tbody>
          {eqs.map((q) => (
            <tr key={q.lhs}>
              <td className="lhs">{q.lhs}</td>
              <td>=</td>
              <td className="rhs">{q.rhs}</td>
            </tr>
          ))}
          {o.defined
            .filter((d) => d.name)
            .map((d) => (
              <tr key={`def-${d.name}`}>
                <td className="lhs">{d.name}</td>
                <td>:=</td>
                <td className="rhs">{d.expr || '—'}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <ul className="mix-explain">
        <li>
          Estimated: {uses.parameters.length ? list(uses.parameters) : 'no parameter yet'}
          {o.parameters.length
            ? ` (starting from ${o.parameters
                .filter((p) => uses.parameters.includes(p.name))
                .map((p) => `${p.name} = ${p.start}`)
                .join(', ')})`
            : ''}
          .
        </li>
        {uses.columns.length > 0 && (
          <li>
            Varying from case to case (definition variables, Mplus CONSTRAINT =):{' '}
            {list(uses.columns)}
            {'. '}The parts that use them have a value per case.
          </li>
        )}
        {uses.unused.length > 0 && (
          <li className="warn">Not used in any expression: {list(uses.unused)}.</li>
        )}
        {uses.unknown.length > 0 && (
          <li className="warn">
            Neither a parameter nor a column of the data: {list(uses.unknown)}.
          </li>
        )}
      </ul>
    </div>
  );
}
