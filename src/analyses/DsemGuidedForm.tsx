// The DSEM card's guided form (analyses/dsemGuided.ts): persons and occasions, the outcomes, their lagged and covariate
// effects within persons (each fixed or random over persons), random residual variances, and the between-person part:
// which person-level columns predict which random effects, whether the random effects covary, person-level outcomes.

import { OrderedPicker } from '../components/OrderedPicker';
import {
  dsemRandomEffects,
  freshName,
  type DsemEffect,
  type DsemOutcome,
  type GuidedDsem,
} from './dsemGuided';

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mix-section">
      <div className="mix-section-title">{title}</div>
      {hint && <div className="hint">{hint}</div>}
      {children}
    </div>
  );
}

const lagWord = (e: Pick<DsemEffect, 'predictor' | 'lag'>) =>
  e.lag > 0 ? `${e.predictor} at t−${e.lag}` : e.predictor;

/** What a random effect is, in words: an outcome's mean, a slope, a log residual variance. */
export function randomEffectWord(g: GuidedDsem, name: string): string {
  const o = g.outcomes.find((x) => x.column === name);
  if (o) return `${name}: the person’s mean of ${name} (random intercept)`;
  const e = g.effects.find((x) => x.random === name);
  if (e) return `${name}: the person’s slope of ${e.outcome} on ${lagWord(e)}`;
  const v = g.outcomes.find((x) => x.logv === name);
  if (v) return `${name}: the person’s log residual variance of ${v.column}`;
  return name;
}

export function DsemGuidedForm({
  g,
  columns,
  set,
}: {
  g: GuidedDsem;
  columns: string[];
  set: (g: GuidedDsem) => void;
}) {
  const outs = g.outcomes.map((o) => o.column);
  const structural = [g.cluster, g.time?.column].filter(Boolean) as string[];
  const free = columns.filter((c) => !structural.includes(c));
  const covariates = free.filter((c) => !outs.includes(c));
  const re = dsemRandomEffects(g);
  const setOutcomes = (cols: string[]) => {
    const keep = new Map(g.outcomes.map((o) => [o.column, o]));
    const outcomes: DsemOutcome[] = cols.map((c) => keep.get(c) ?? { column: c });
    set({
      ...g,
      outcomes,
      // (effects of or on outcomes no longer chosen go)
      effects: g.effects.filter(
        (e) =>
          cols.includes(e.outcome) &&
          (e.lag === 0 ? !cols.includes(e.predictor) : cols.includes(e.predictor)),
      ),
      predicts: g.predicts.filter((p) => !keep.has(p.target) || cols.includes(p.target)),
    });
  };
  const setOutcome = (column: string, patch: Partial<DsemOutcome>) =>
    set({
      ...g,
      outcomes: g.outcomes.map((o) => {
        if (o.column !== column) return o;
        const next = { ...o, ...patch };
        if (!next.binary) delete next.binary;
        if (!next.logv) delete next.logv;
        return next;
      }),
    });
  const setEffects = (effects: DsemEffect[]) => {
    // (random effects that are gone leave the between level too)
    const still = new Set([
      ...outs,
      ...effects.flatMap((e) => (e.random ? [e.random] : [])),
      ...g.outcomes.flatMap((o) => (o.logv ? [o.logv] : [])),
    ]);
    const used = new Set(effects.filter((e) => e.lag === 0).map((e) => e.predictor));
    set({
      ...g,
      effects,
      centred: g.centred.filter((c) => used.has(c)),
      predicts: g.predicts.filter((p) => still.has(p.target)),
      distal: g.distal.map((d) => ({ ...d, predictors: d.predictors.filter((x) => still.has(x)) })),
    });
  };
  // the predictors an outcome can have: every outcome's earlier values, and the covariates
  const options = (y: string) =>
    [
      ...outs.flatMap((o) => [1, 2].map((lag) => ({ predictor: o, lag }))),
      ...covariates.map((c) => ({ predictor: c, lag: 0 })),
    ].filter(
      (p) =>
        !g.effects.some((e) => e.outcome === y && e.predictor === p.predictor && e.lag === p.lag),
    );
  const betweenCols = free.filter(
    (c) => !outs.includes(c) && !g.effects.some((e) => e.lag === 0 && e.predictor === c),
  );
  const predictorsOf = (t: string) => g.predicts.find((p) => p.target === t)?.predictors ?? [];
  const betweenPredictors = [...new Set(g.predicts.flatMap((p) => p.predictors))];
  const setPredicts = (t: string, xs: string[]) =>
    set({
      ...g,
      predicts: [
        ...g.predicts.filter((p) => p.target !== t),
        ...(xs.length ? [{ target: t, predictors: xs }] : []),
      ].sort((a, b) => re.indexOf(a.target) - re.indexOf(b.target)),
    });

  return (
    <div className="mix-guided">
      <Section
        title="Persons and occasions"
        hint="Each row is one occasion. With persons (clusters), every person has a series of occasions and the model has a within-person and a between-person part (two-level DSEM); without, the rows are one time series (N = 1)."
      >
        <div className="row2">
          <div className="field">
            <label htmlFor="dg-cluster">Persons (clusters)</label>
            <select
              id="dg-cluster"
              className="select"
              value={g.cluster ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                const next: GuidedDsem = { ...g };
                if (v) next.cluster = v;
                else {
                  delete next.cluster;
                  next.predicts = [];
                  next.distal = [];
                  next.covary = false;
                }
                set(next);
              }}
            >
              <option value="">none: one time series (N = 1)</option>
              {columns
                .filter((c) => !outs.includes(c))
                .map((c) => (
                  <option key={c}>{c}</option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dg-time">Time of the occasions (optional)</label>
            <div className="mix-row">
              <select
                id="dg-time"
                className="select"
                value={g.time?.column ?? ''}
                onChange={(e) => {
                  const next: GuidedDsem = { ...g };
                  if (e.target.value)
                    next.time = { column: e.target.value, step: g.time?.step ?? 1 };
                  else delete next.time;
                  set(next);
                }}
              >
                <option value="">rows in time order, none skipped</option>
                {columns
                  .filter((c) => !outs.includes(c) && c !== g.cluster)
                  .map((c) => (
                    <option key={c}>{c}</option>
                  ))}
              </select>
              {g.time && (
                <label className="mix-inline">
                  step
                  <input
                    className="input num"
                    type="number"
                    min={0.001}
                    step="any"
                    style={{ width: 70 }}
                    value={g.time.step}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v > 0) set({ ...g, time: { ...g.time!, step: v } });
                    }}
                  />
                </label>
              )}
            </div>
            <div className="hint">
              Occasions a series skips are inserted as missing, so a lag is always one step back
              (Mplus TINTERVAL).
            </div>
          </div>
        </div>
      </Section>

      <Section
        title="Outcomes"
        hint="The variables measured at each occasion. A binary outcome is modelled by probit. Its residual variance can vary over persons (a random log variance: some persons fluctuate more)."
      >
        <OrderedPicker label="Outcomes" columns={free} value={outs} onChange={setOutcomes} />
        {g.outcomes.length > 0 && (
          <table className="mix-table">
            <thead>
              <tr>
                <th>Outcome</th>
                <th>Binary</th>
                {g.cluster && <th>Residual variance varies over persons</th>}
              </tr>
            </thead>
            <tbody>
              {g.outcomes.map((o) => (
                <tr key={o.column}>
                  <td>{o.column}</td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`${o.column} binary`}
                      checked={!!o.binary}
                      onChange={(e) =>
                        setOutcome(o.column, {
                          binary: e.target.checked || undefined,
                          ...(e.target.checked ? { logv: undefined } : {}),
                        })
                      }
                    />
                  </td>
                  {g.cluster && (
                    <td>
                      <label className="check">
                        <input
                          type="checkbox"
                          disabled={!!o.binary}
                          checked={!!o.logv}
                          onChange={(e) =>
                            setOutcome(o.column, {
                              logv: e.target.checked
                                ? freshName(g, `logv${g.outcomes.length > 1 ? o.column : ''}`)
                                : undefined,
                            })
                          }
                        />
                        {o.logv && <span className="muted">as {o.logv}</span>}
                      </label>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      {g.outcomes.length > 0 && (
        <Section
          title={g.cluster ? 'Effects within persons' : 'Effects over time'}
          hint={
            g.cluster
              ? 'Each outcome on earlier values (an autoregression on its own, a cross-lag on another’s) and on occasion-level covariates. A random slope varies over persons: its person-level values are random effects of the between part.'
              : 'Each outcome on earlier values (an autoregression on its own, a cross-lag on another’s) and on covariates.'
          }
        >
          {g.outcomes.map(({ column: y }) => {
            const mine = g.effects.filter((e) => e.outcome === y);
            const opts = options(y);
            return (
              <div className="mix-reg" key={y}>
                <div className="mix-row">
                  <b>{y}</b>
                  <span className="muted">on</span>
                  {mine.length === 0 && <span className="muted">nothing yet</span>}
                </div>
                {mine.map((e) => {
                  const k = g.effects.indexOf(e);
                  const patch = (p: Partial<DsemEffect>) =>
                    setEffects(
                      g.effects.map((x, i) => {
                        if (i !== k) return x;
                        const next = { ...x, ...p };
                        if (!next.random) delete next.random;
                        return next;
                      }),
                    );
                  return (
                    <div className="dg-effect" key={`${e.predictor}&${e.lag}`}>
                      <span>{lagWord(e)}</span>
                      <div className="dg-effect-options">
                        {g.cluster && (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={!!e.random}
                              onChange={(ev) =>
                                patch({
                                  random: ev.target.checked
                                    ? freshName(
                                        g,
                                        e.lag > 0
                                          ? e.predictor === y
                                            ? `a${y}`
                                            : `b${y}${e.predictor}`
                                          : `s${e.predictor}`,
                                      )
                                    : undefined,
                                })
                              }
                            />
                            <span>varies over persons{e.random ? ` (${e.random})` : ''}</span>
                          </label>
                        )}
                        {e.lag === 0 && g.cluster && (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={g.centred.includes(e.predictor)}
                              onChange={(ev) =>
                                set({
                                  ...g,
                                  centred: ev.target.checked
                                    ? [...g.centred, e.predictor]
                                    : g.centred.filter((c) => c !== e.predictor),
                                })
                              }
                            />
                            <span>centred at each person’s mean</span>
                          </label>
                        )}
                      </div>
                      <button
                        className="btn sm ghost"
                        onClick={() => setEffects(g.effects.filter((_, i) => i !== k))}
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
                {opts.length > 0 && (
                  <select
                    className="select"
                    aria-label={`Add a predictor of ${y}`}
                    value=""
                    onChange={(ev) => {
                      const [predictor, lag] = ev.target.value.split('&');
                      if (!predictor) return;
                      setEffects([...g.effects, { outcome: y, predictor, lag: Number(lag) }]);
                    }}
                  >
                    <option value="">+ predictor of {y}…</option>
                    {opts.map((p) => (
                      <option key={`${p.predictor}&${p.lag}`} value={`${p.predictor}&${p.lag}`}>
                        {p.lag > 0
                          ? `${lagWord(p)}${p.predictor === y ? ' (autoregression)' : ' (cross-lag)'}`
                          : `${p.predictor} (covariate)`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            );
          })}
        </Section>
      )}

      {g.cluster && re.length > 0 && (
        <Section
          title="Between persons"
          hint="The random effects: each person’s mean of every outcome, and the random slopes and log variances chosen above. Tick the person-level columns that predict each; without, a random effect has a mean and a variance only."
        >
          <OrderedPicker
            label="Person-level predictors"
            columns={betweenCols.filter((c) => !g.distal.some((d) => d.column === c))}
            value={betweenPredictors}
            onChange={(xs) => {
              // (a new predictor predicts every random effect; untick where it should not)
              const added = xs.filter((x) => !betweenPredictors.includes(x));
              set({
                ...g,
                predicts: re
                  .map((t) => ({
                    target: t,
                    predictors: xs.filter((x) => added.includes(x) || predictorsOf(t).includes(x)),
                  }))
                  .filter((p) => p.predictors.length),
              });
            }}
          />
          <table className="mix-table">
            <thead>
              <tr>
                <th>Random effect</th>
                {betweenPredictors.map((x) => (
                  <th key={x}>on {x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {re.map((t) => (
                <tr key={t}>
                  <td>{randomEffectWord(g, t)}</td>
                  {betweenPredictors.map((x) => (
                    <td key={x}>
                      <input
                        type="checkbox"
                        aria-label={`${t} on ${x}`}
                        checked={predictorsOf(t).includes(x)}
                        onChange={(e) =>
                          setPredicts(
                            t,
                            e.target.checked
                              ? betweenPredictors.filter(
                                  (p) => p === x || predictorsOf(t).includes(p),
                                )
                              : predictorsOf(t).filter((p) => p !== x),
                          )
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {re.length > 1 && (
            <label className="check">
              <input
                type="checkbox"
                checked={g.covary}
                onChange={(e) => set({ ...g, covary: e.target.checked })}
              />
              <span>
                The random effects covary (all pairs; Mplus’s default: uncorrelated), e.g. persons
                with a higher mean have a stronger autoregression
              </span>
            </label>
          )}
          <OrderedPicker
            label="Person-level outcomes, predicted by the random effects"
            columns={betweenCols.filter((c) => !betweenPredictors.includes(c))}
            value={g.distal.map((d) => d.column)}
            onChange={(cols) =>
              set({
                ...g,
                distal: cols.map(
                  (c) => g.distal.find((d) => d.column === c) ?? { column: c, predictors: [...re] },
                ),
              })
            }
          />
          {g.distal.map((d) => (
            <div className="mix-row" key={d.column}>
              <span>{d.column} on</span>
              {re.map((t) => (
                <label className="check" key={t}>
                  <input
                    type="checkbox"
                    checked={d.predictors.includes(t)}
                    onChange={(e) =>
                      set({
                        ...g,
                        distal: g.distal.map((x) =>
                          x.column !== d.column
                            ? x
                            : {
                                ...x,
                                predictors: e.target.checked
                                  ? re.filter((r) => r === t || x.predictors.includes(r))
                                  : x.predictors.filter((r) => r !== t),
                              },
                        ),
                      })
                    }
                  />
                  <span>{t}</span>
                </label>
              ))}
            </div>
          ))}
        </Section>
      )}
    </div>
  );
}
