// The integration card's guided form (analyses/quadGuided.ts): factors and growth factors with their indicators,
// latent interactions, regressions, the type of each outcome, covariances fixed at 0, and how the likelihood is
// integrated.

import { OrderedPicker } from '../components/OrderedPicker';
import {
  freshLatent,
  inflated,
  QUAD_SCALES,
  quadColumnsUsed,
  quadLatents,
  type GuidedQuad,
  type QuadGrowth,
  type QuadScale,
} from './quadGuided';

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

const replaceAt = <T,>(xs: T[], i: number, x: T) => xs.map((y, j) => (j === i ? x : y));

export function QuadGuidedForm({
  g,
  columns,
  set,
}: {
  g: GuidedQuad;
  columns: string[];
  set: (g: GuidedQuad) => void;
}) {
  const latents = quadLatents(g);
  const factorsAndGrowth = [...g.factors.map((f) => f.name), ...g.growth.flatMap((x) => x.names)];
  const used = quadColumnsUsed(g, columns);
  const scaleOf = (c: string): QuadScale => g.scales[c] ?? 'continuous';
  const anyCategorical = used.some((c) => scaleOf(c) === 'categorical');
  const setGrowth = (i: number, x: QuadGrowth) => set({ ...g, growth: replaceAt(g.growth, i, x) });
  /** Remove a latent variable and everything that names it. */
  const dropLatents = (gone: string[], next: GuidedQuad): GuidedQuad => {
    const products = next.products.filter((p) => !gone.includes(p.a) && !gone.includes(p.b));
    const all = [...gone, ...next.products.filter((p) => !products.includes(p)).map((p) => p.name)];
    return {
      ...next,
      products,
      regressions: next.regressions
        .filter((r) => !all.includes(r.outcome))
        .map((r) => ({ ...r, predictors: r.predictors.filter((x) => !all.includes(x)) })),
      zeroCovariances: next.zeroCovariances.filter(
        ([a, b]) => !all.includes(a) && !all.includes(b),
      ),
    };
  };
  return (
    <div className="mix-guided">
      <Section
        title="Factors"
        hint="A factor is measured by its indicators, which may be of any type below. Its scale: the first loading fixed at 1 (Mplus’s default), or the factor’s variance fixed at 1 with every loading estimated (as IRT reports discriminations)."
      >
        {g.factors.map((f, i) => (
          <div className="mix-reg" key={i}>
            <div className="mix-row">
              <label className="mix-inline">
                Factor
                <input
                  className="input"
                  style={{ width: 90 }}
                  value={f.name}
                  aria-label="Factor name"
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^\w.]/g, '');
                    if (!v || latents.includes(v) || columns.includes(v)) return;
                    const rename = (x: string) => (x === f.name ? v : x);
                    set({
                      ...g,
                      factors: replaceAt(g.factors, i, { ...f, name: v }),
                      products: g.products.map((p) => ({ ...p, a: rename(p.a), b: rename(p.b) })),
                      regressions: g.regressions.map((r) => ({
                        outcome: rename(r.outcome),
                        predictors: r.predictors.map(rename),
                      })),
                      zeroCovariances: g.zeroCovariances.map(([a, b]) => [rename(a), rename(b)]),
                    });
                  }}
                />
              </label>
              <select
                className="select"
                aria-label={`Scale of ${f.name}`}
                value={f.unitVariance ? 'variance' : 'loading'}
                onChange={(e) => {
                  const { unitVariance: _u, ...rest } = f;
                  void _u;
                  set({
                    ...g,
                    factors: replaceAt(
                      g.factors,
                      i,
                      e.target.value === 'variance' ? { ...rest, unitVariance: true } : rest,
                    ),
                  });
                }}
              >
                <option value="loading">first loading fixed at 1</option>
                <option value="variance">variance fixed at 1, all loadings free</option>
              </select>
              <button
                className="btn sm ghost"
                onClick={() =>
                  set(dropLatents([f.name], { ...g, factors: g.factors.filter((_, j) => j !== i) }))
                }
              >
                Remove
              </button>
            </div>
            <OrderedPicker
              label={`Indicators of ${f.name}`}
              columns={columns}
              value={f.indicators}
              onChange={(v) =>
                set({ ...g, factors: replaceAt(g.factors, i, { ...f, indicators: v }) })
              }
            />
          </div>
        ))}
        <button
          className="btn sm"
          onClick={() =>
            set({
              ...g,
              factors: [...g.factors, { name: freshLatent(g, columns, 'f'), indicators: [] }],
            })
          }
        >
          + Factor
        </button>
      </Section>

      <Section
        title="Growth"
        hint="Growth factors of repeated measures: the intercept, the slope (and a quadratic term), with each occasion’s time score as its loading. For zero-inflated counts or censored-inflated outcomes, the inflation parts (y#1, the chance of a structural zero or of being at the limit) can grow too."
      >
        {g.growth.map((x, i) => {
          const allInflated =
            x.indicators.length > 0 && x.indicators.every((y) => inflated(scaleOf(y)));
          return (
            <div className="mix-reg" key={i}>
              <div className="mix-row">
                <select
                  className="select"
                  aria-label="Shape of the growth"
                  value={x.names.length}
                  onChange={(e) => {
                    const k = Number(e.target.value);
                    if (k === x.names.length) return;
                    if (k < x.names.length) {
                      const gone = x.names.slice(k);
                      set(
                        dropLatents(gone, {
                          ...g,
                          growth: replaceAt(g.growth, i, {
                            ...x,
                            names: x.names.slice(0, k),
                            zeroVariance: x.zeroVariance.filter((v) => !gone.includes(v)),
                          }),
                        }),
                      );
                    } else
                      setGrowth(i, {
                        ...x,
                        names: [...x.names, freshLatent(g, columns, x.inflation ? 'qi' : 'q')],
                      });
                  }}
                >
                  <option value={2}>linear ({x.names.slice(0, 2).join(', ')})</option>
                  <option value={3}>quadratic</option>
                </select>
                <span className="muted">{x.names.join(', ')}</span>
                {(allInflated || x.inflation) && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!x.inflation}
                      onChange={(e) => {
                        const { inflation: _i, ...rest } = x;
                        void _i;
                        setGrowth(i, e.target.checked ? { ...rest, inflation: true } : rest);
                      }}
                    />
                    <span>of the inflation parts (y#1)</span>
                  </label>
                )}
                <button
                  className="btn sm ghost"
                  onClick={() =>
                    set(dropLatents(x.names, { ...g, growth: g.growth.filter((_, j) => j !== i) }))
                  }
                >
                  Remove
                </button>
              </div>
              <OrderedPicker
                label="Repeated measures, in time order"
                columns={columns}
                value={x.indicators}
                onChange={(v) =>
                  setGrowth(i, {
                    ...x,
                    indicators: v,
                    times: v.map((y, k) => x.times[x.indicators.indexOf(y)] ?? k),
                  })
                }
              />
              {x.indicators.length > 0 && (
                <div className="mix-row">
                  <span className="muted">time scores</span>
                  {x.indicators.map((y, k) => (
                    <label className="mix-inline" key={y}>
                      {y}
                      <input
                        className="input num"
                        type="number"
                        step="any"
                        style={{ width: 56 }}
                        value={x.times[k]}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v))
                            setGrowth(i, { ...x, times: replaceAt(x.times, k, v) });
                        }}
                      />
                    </label>
                  ))}
                </div>
              )}
              <div className="mix-row">
                <span className="muted">variance fixed at 0 (no differences between persons):</span>
                {x.names.map((v) => (
                  <label className="check" key={v}>
                    <input
                      type="checkbox"
                      checked={x.zeroVariance.includes(v)}
                      onChange={(e) =>
                        setGrowth(i, {
                          ...x,
                          zeroVariance: e.target.checked
                            ? [...x.zeroVariance, v]
                            : x.zeroVariance.filter((z) => z !== v),
                        })
                      }
                    />
                    <span>{v}</span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
        <button
          className="btn sm"
          onClick={() => {
            const a = freshLatent(g, columns, 'i');
            const b = freshLatent(
              { ...g, factors: [...g.factors, { name: a, indicators: [] }] },
              columns,
              's',
            );
            set({
              ...g,
              growth: [...g.growth, { names: [a, b], indicators: [], times: [], zeroVariance: [] }],
            });
          }}
        >
          + Growth model
        </button>
      </Section>

      {factorsAndGrowth.length > 0 && (
        <Section
          title="Latent interactions (XWITH)"
          hint="The product of two latent variables (the same one twice: its square), a predictor in the regressions below. Its likelihood has no closed form: the card integrates it numerically."
        >
          {g.products.map((p, i) => (
            <div className="mix-row" key={p.name}>
              <span>{p.name} =</span>
              {(['a', 'b'] as const).map((side) => (
                <select
                  key={side}
                  className="select"
                  aria-label={`${side === 'a' ? 'First' : 'Second'} factor of ${p.name}`}
                  value={p[side]}
                  onChange={(e) =>
                    set({
                      ...g,
                      products: replaceAt(g.products, i, { ...p, [side]: e.target.value }),
                    })
                  }
                >
                  {factorsAndGrowth.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              ))}
              <button
                className="btn sm ghost"
                onClick={() =>
                  set(
                    dropLatents([p.name], { ...g, products: g.products.filter((_, j) => j !== i) }),
                  )
                }
              >
                Remove
              </button>
            </div>
          ))}
          <button
            className="btn sm"
            onClick={() => {
              const a = factorsAndGrowth[0];
              set({
                ...g,
                products: [...g.products, { name: freshLatent(g, columns, `${a}x${a}`), a, b: a }],
              });
            }}
          >
            + Interaction
          </button>
        </Section>
      )}

      <Section
        title="Regressions"
        hint="An outcome (a column, a factor or a growth factor) on its predictors: columns, factors, growth factors or interactions. Columns that are only predictors are covariates: the model is conditional on them."
      >
        {g.regressions.map((r, i) => (
          <div className="mix-reg" key={i}>
            <div className="mix-row">
              <select
                className="select"
                aria-label="Outcome"
                value={r.outcome}
                onChange={(e) =>
                  set({
                    ...g,
                    regressions: replaceAt(g.regressions, i, {
                      ...r,
                      outcome: e.target.value,
                      predictors: r.predictors.filter((x) => x !== e.target.value),
                    }),
                  })
                }
              >
                {[...factorsAndGrowth, ...columns].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <span className="muted">on</span>
              <button
                className="btn sm ghost"
                onClick={() => set({ ...g, regressions: g.regressions.filter((_, j) => j !== i) })}
              >
                Remove
              </button>
            </div>
            <OrderedPicker
              label={`Predictors of ${r.outcome}`}
              columns={[...latents, ...columns].filter((c) => c !== r.outcome)}
              value={r.predictors}
              onChange={(v) =>
                set({ ...g, regressions: replaceAt(g.regressions, i, { ...r, predictors: v }) })
              }
            />
          </div>
        ))}
        <button
          className="btn sm"
          onClick={() => {
            const taken = new Set(g.regressions.map((r) => r.outcome));
            const outcome =
              [...factorsAndGrowth, ...columns].find((c) => !taken.has(c)) ?? columns[0];
            set({ ...g, regressions: [...g.regressions, { outcome, predictors: [] }] });
          }}
        >
          + Regression
        </button>
      </Section>

      {used.length > 0 && (
        <Section
          title="Types of the observed variables"
          hint="How each column is modelled given the latent variables: normal; binary or ordinal (thresholds); counts (Poisson, negative binomial for overdispersion, zero-inflated for extra zeros); censored at a floor or ceiling (tobit), inflated: with extra cases at the limit. A covariate’s type is not used."
        >
          <table className="mix-table">
            <tbody>
              {used.map((c) => (
                <tr key={c}>
                  <td>{c}</td>
                  <td>
                    <select
                      className="select"
                      aria-label={`Type of ${c}`}
                      value={scaleOf(c)}
                      onChange={(e) => {
                        const scales = { ...g.scales };
                        if (e.target.value === 'continuous') delete scales[c];
                        else scales[c] = e.target.value as QuadScale;
                        set({ ...g, scales });
                      }}
                    >
                      {QUAD_SCALES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {latents.length > 1 && (
        <Section
          title="Covariances fixed at 0"
          hint="Factors and growth factors covary freely (Mplus’s default); fix a pair’s covariance at 0 here."
        >
          {g.zeroCovariances.map(([a, b], i) => (
            <div className="mix-row" key={i}>
              {[a, b].map((v, side) => (
                <select
                  key={side}
                  className="select"
                  aria-label={side ? 'Second variable' : 'First variable'}
                  value={v}
                  onChange={(e) =>
                    set({
                      ...g,
                      zeroCovariances: replaceAt(
                        g.zeroCovariances,
                        i,
                        side ? [a, e.target.value] : [e.target.value, b],
                      ),
                    })
                  }
                >
                  {factorsAndGrowth.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              ))}
              <button
                className="btn sm ghost"
                onClick={() =>
                  set({ ...g, zeroCovariances: g.zeroCovariances.filter((_, j) => j !== i) })
                }
              >
                Remove
              </button>
            </div>
          ))}
          {factorsAndGrowth.length > 1 && (
            <button
              className="btn sm"
              onClick={() =>
                set({
                  ...g,
                  zeroCovariances: [
                    ...g.zeroCovariances,
                    [factorsAndGrowth[0], factorsAndGrowth[1]],
                  ],
                })
              }
            >
              + Covariance fixed at 0
            </button>
          )}
        </Section>
      )}

      <Section
        title="Estimation"
        hint="Maximum likelihood, integrating over the latent variables. Rectangular (Mplus’s STANDARD) and Gauss–Hermite rules use points per dimension, so the work grows as points^dimensions; Monte Carlo uses the same number of draws whatever the dimension. Adaptive centres the points on each case’s posterior."
      >
        <div className="row2">
          <div className="field">
            <label htmlFor="qg-se">Standard errors</label>
            <select
              id="qg-se"
              className="select"
              value={g.estimator}
              onChange={(e) => set({ ...g, estimator: e.target.value as 'MLR' | 'ML' })}
            >
              <option value="MLR">MLR: robust (Mplus’s default)</option>
              <option value="ML">ML: from the information matrix</option>
            </select>
          </div>
          {anyCategorical && (
            <div className="field">
              <label htmlFor="qg-link">Link of binary and ordinal outcomes</label>
              <select
                id="qg-link"
                className="select"
                value={g.link}
                onChange={(e) => set({ ...g, link: e.target.value as 'logit' | 'probit' })}
              >
                <option value="logit">logit</option>
                <option value="probit">probit</option>
              </select>
            </div>
          )}
        </div>
        <div className="mix-row">
          <select
            className="select"
            aria-label="Integration rule"
            value={g.integration.type}
            onChange={(e) => {
              const type = e.target.value as 'rect' | 'gh' | 'mc';
              const { points: _p, ...rest } = g.integration;
              void _p;
              set({ ...g, integration: { ...rest, type } });
            }}
          >
            <option value="rect">rectangular (STANDARD)</option>
            <option value="gh">Gauss–Hermite</option>
            <option value="mc">Monte Carlo</option>
          </select>
          <label className="mix-inline">
            {g.integration.type === 'mc' ? 'draws' : 'points per dimension'}
            <input
              className="input num"
              type="number"
              min={1}
              max={g.integration.type === 'mc' ? 100000 : 100}
              style={{ width: 80 }}
              placeholder={g.integration.type === 'mc' ? '250 × dims' : '15'}
              value={g.integration.points ?? ''}
              onChange={(e) => {
                const v = Number(e.target.value);
                const { points: _p, ...rest } = g.integration;
                void _p;
                set({
                  ...g,
                  integration:
                    e.target.value && Number.isInteger(v) && v > 0 ? { ...rest, points: v } : rest,
                });
              }}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={g.integration.adaptive}
              onChange={(e) =>
                set({ ...g, integration: { ...g.integration, adaptive: e.target.checked } })
              }
            />
            <span>adaptive</span>
          </label>
        </div>
      </Section>
    </div>
  );
}
