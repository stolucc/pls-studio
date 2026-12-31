// The mixture model card's guided form (analyses/mixtureGuided.ts): the controls a latent class or mixture modeller
// expects, in the order of building the model: the latent class variables, the measurement model (indicators by
// scale, what differs between classes, values fixed per class), class membership on covariates, regressions within
// classes, associations between class variables, local dependence, and the estimation choices.

import { useState } from 'react';
import { OrderedPicker } from '../components/OrderedPicker';
import {
  SCALES,
  latentNames,
  type GuidedIndicator,
  type GuidedLatent,
  type GuidedMixture,
  type IndicatorScale,
} from './mixtureGuided';

const CLASS_NAME = /^[a-z_]\w{0,7}$/;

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

const parseValues = (s: string) =>
  s
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number)
    .filter(Number.isFinite);

export function MixtureGuidedForm({
  g,
  columns,
  set,
}: {
  g: GuidedMixture;
  columns: string[];
  set: (g: GuidedMixture) => void;
}) {
  const classNames = g.classes.map((c) => c.name);
  const knownCols = g.classes.flatMap((c) => (c.known ? [c.known.column] : []));
  const free = columns.filter((n) => n !== g.weight && !knownCols.includes(n));
  const indicatorCols = g.indicators.map((i) => i.column);
  // (regressions: columns, and the model's factors and growth factors)
  const regVars = [...latentNames(g), ...free];
  // (values fixed per class are rare: their column is shown on request, or when the model has some)
  const [fixOpen, setFixOpen] = useState(false);
  const showFixed = fixOpen || g.indicators.some((i) => i.fixed);
  const showVariance = g.indicators.some(
    (i) => i.scale === 'continuous' || i.scale.startsWith('censored'),
  );
  const setIndicator = (k: number, patch: Partial<GuidedIndicator>) =>
    set({ ...g, indicators: g.indicators.map((x, i) => (i === k ? { ...x, ...patch } : x)) });
  const renameClass = (from: string, to: string) => {
    const sw = (s: string) => (s === from ? to : s);
    set({
      ...g,
      classes: g.classes.map((c) => {
        const out = c.name === from ? { ...c, name: to } : c;
        return out.sameAs ? { ...out, sameAs: sw(out.sameAs) } : out;
      }),
      indicators: g.indicators.map((i) => ({
        ...i,
        by: sw(i.by),
        varianceBy: i.varianceBy && sw(i.varianceBy),
      })),
      covariates: g.covariates.map((c) => ({
        ...c,
        classVar: sw(c.classVar),
        ...(c.by ? { by: sw(c.by) } : {}),
      })),
      regressions: g.regressions.map((r) => ({ ...r, by: sw(r.by) })),
      associations: g.associations.map((a) => ({
        from: sw(a.from),
        to: sw(a.to),
        ...(a.by ? { by: sw(a.by) } : {}),
      })),
    });
  };
  const removeClass = (name: string) => {
    // (a class variable measured like the removed one is measured freely)
    const rest = g.classes
      .filter((c) => c.name !== name)
      .map((c) => {
        if (c.sameAs !== name) return c;
        const { sameAs: _gone, ...free } = c;
        return free;
      });
    const first = rest[0].name;
    set({
      ...g,
      classes: rest,
      indicators: g.indicators.map((i) => ({
        ...i,
        by: i.by === name ? first : i.by,
        varianceBy: i.varianceBy === name ? undefined : i.varianceBy,
        fixed: i.by === name ? undefined : i.fixed,
      })),
      covariates: g.covariates
        .filter((c) => c.classVar !== name)
        .map((c) => (c.by === name ? { classVar: c.classVar, columns: c.columns } : c)),
      regressions: g.regressions.map((r) => (r.by === name ? { ...r, by: first, varying: [] } : r)),
      associations: g.associations
        .filter((a) => a.from !== name && a.to !== name)
        .map((a) => (a.by === name ? { from: a.from, to: a.to } : a)),
    });
  };
  // Factors: their indicators join the indicator table (continuous unless chosen otherwise there).
  const setLatents = (latents: GuidedLatent[]) => {
    const want = latents.flatMap((l) => l.indicators.map((c) => [c, l.by] as const));
    const indicators = [...g.indicators];
    for (const [c, by] of want)
      if (!indicators.some((i) => i.column === c))
        indicators.push({ column: c, scale: 'continuous', by });
    set({ ...g, latents: latents.length ? latents : undefined, indicators });
  };
  const addLatent = (kind: GuidedLatent['kind']) => {
    const taken = new Set([
      ...(g.latents ?? []).flatMap((l) => l.names),
      ...classNames,
      ...columns.map((c) => c.toLowerCase()),
    ]);
    const fresh = (base: string) => {
      for (let i = 0; ; i++) if (!taken.has(`${base}${i || ''}`)) return `${base}${i || ''}`;
    };
    const names = kind === 'factor' ? [fresh('f')] : [fresh('i'), fresh('s')];
    setLatents([
      ...(g.latents ?? []),
      {
        kind,
        names,
        indicators: [],
        by: classNames[0],
        ...(kind === 'growth' ? { times: [] } : {}),
      },
    ]);
  };
  const nextName = () => {
    for (let i = 1; ; i++) if (!classNames.includes(`c${i}`)) return `c${i}`;
  };
  return (
    <div className="mix-guided">
      <Section
        title="Latent class variables"
        hint="One for a latent class or profile analysis; several for models of their association (e.g. a loglinear model of a table, latent transitions). A known class is an observed grouping (Mplus KNOWNCLASS)."
      >
        {g.classes.map((c, k) => (
          <div className="mix-row" key={k}>
            <input
              className="input"
              aria-label="Name of the latent class variable"
              style={{ width: 70 }}
              defaultValue={c.name}
              onBlur={(e) => {
                const v = e.target.value.trim().toLowerCase();
                if (
                  v !== c.name &&
                  CLASS_NAME.test(v) &&
                  !classNames.includes(v) &&
                  !columns.includes(v)
                )
                  renameClass(c.name, v);
                else e.target.value = c.name;
              }}
            />
            <label className="mix-inline">
              classes
              <input
                className="input num"
                type="number"
                min={2}
                max={12}
                style={{ width: 56 }}
                value={c.k}
                disabled={!!c.known}
                onChange={(e) => {
                  const kk = Math.max(2, Math.min(12, Math.round(Number(e.target.value)) || 2));
                  set({
                    ...g,
                    classes: g.classes.map((x, i) => (i === k ? { ...x, k: kk } : x)),
                    indicators: g.indicators.map((i) =>
                      i.by === c.name && i.fixed ? { ...i, fixed: undefined } : i,
                    ),
                  });
                }}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={!!c.known}
                onChange={(e) =>
                  set({
                    ...g,
                    classes: g.classes.map((x, i) =>
                      i !== k
                        ? x
                        : e.target.checked
                          ? { ...x, known: { column: '', values: [] } }
                          : { name: x.name, k: x.k },
                    ),
                  })
                }
              />
              <span>known</span>
            </label>
            {c.known && (
              <>
                <select
                  className="select"
                  aria-label="Column of the known classes"
                  value={c.known.column}
                  onChange={(e) =>
                    set({
                      ...g,
                      classes: g.classes.map((x, i) =>
                        i === k ? { ...x, known: { ...x.known!, column: e.target.value } } : x,
                      ),
                    })
                  }
                >
                  <option value="">column…</option>
                  {columns
                    .filter((n) => !indicatorCols.includes(n))
                    .map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                </select>
                <input
                  className="input"
                  aria-label="Values of the known classes, in class order"
                  placeholder="values, e.g. 0 1"
                  style={{ width: 110 }}
                  defaultValue={c.known.values.join(' ')}
                  onBlur={(e) => {
                    const values = parseValues(e.target.value);
                    set({
                      ...g,
                      classes: g.classes.map((x, i) =>
                        i === k
                          ? { ...x, k: Math.max(2, values.length), known: { ...x.known!, values } }
                          : x,
                      ),
                    });
                  }}
                />
              </>
            )}
            {g.classes.length > 1 && (
              <button
                className="btn sm ghost"
                onClick={() => removeClass(c.name)}
                aria-label={`Remove ${c.name}`}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        {g.classes.length < 4 && (
          <button
            className="btn sm"
            onClick={() => set({ ...g, classes: [...g.classes, { name: nextName(), k: 2 }] })}
          >
            + Latent class variable
          </button>
        )}
      </Section>

      <Section
        title="Factors and growth within classes"
        hint="Continuous latent variables: a factor measured by indicators (factor mixture), or growth factors of repeated measures with their time scores (growth mixture). Their means differ between classes (fixed at 0 in the last class for a factor); their indicators’ intercepts are equal unless chosen in the indicator table."
      >
        {(g.latents ?? []).map((l, k) => (
          <LatentRow
            key={k}
            l={l}
            classNames={classNames}
            columns={free}
            set={(next) => setLatents((g.latents ?? []).map((x, i) => (i === k ? next : x)))}
            remove={() => setLatents((g.latents ?? []).filter((_, i) => i !== k))}
          />
        ))}
        <div className="mix-row">
          <button className="btn sm" onClick={() => addLatent('factor')}>
            + Factor
          </button>
          <button className="btn sm" onClick={() => addLatent('growth')}>
            + Growth factors
          </button>
        </div>
      </Section>

      <Section
        title="Indicators"
        hint="The observed variables the classes are defined by, with their scale. Means and thresholds differ between classes; a continuous indicator’s variance is equal in all classes unless chosen here (Mplus’s defaults)."
      >
        <OrderedPicker
          label="Indicators"
          columns={free.filter((n) => !g.covariates.some((c) => c.columns.includes(n)))}
          value={indicatorCols}
          onChange={(cols) =>
            set({
              ...g,
              indicators: cols.map(
                (col) =>
                  g.indicators.find((i) => i.column === col) ?? {
                    column: col,
                    scale: 'continuous' as IndicatorScale,
                    by: classNames[0],
                  },
              ),
            })
          }
        />
        {g.indicators.length > 0 && (
          <table className="mix-table">
            <thead>
              <tr>
                <th>Indicator</th>
                <th>Scale</th>
                {g.classes.length > 1 && <th>Measures</th>}
                {showVariance && <th>Variance</th>}
                {showFixed && (
                  <th title="Fix the mean (continuous) or the threshold (binary) at a value in each class; leave a class empty to estimate it">
                    Fixed per class
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {g.indicators.map((ind, k) => {
                const cl = g.classes.find((c) => c.name === ind.by) ?? g.classes[0];
                const canVar = ind.scale === 'continuous' || ind.scale.startsWith('censored');
                const canFix = ind.scale === 'continuous' || ind.scale === 'categorical';
                return (
                  <tr key={ind.column}>
                    <td>
                      {ind.column}
                      {(g.latents ?? []).some((l) => l.indicators.includes(ind.column)) && (
                        <label
                          className="check"
                          title="The intercept of this indicator of a factor differs between classes"
                        >
                          <input
                            type="checkbox"
                            checked={!!ind.interceptVaries}
                            onChange={(e) =>
                              setIndicator(k, { interceptVaries: e.target.checked || undefined })
                            }
                          />
                          <span>intercept differs</span>
                        </label>
                      )}
                    </td>
                    <td>
                      <select
                        className="select"
                        aria-label={`Scale of ${ind.column}`}
                        value={ind.scale}
                        onChange={(e) => {
                          const scale = e.target.value as IndicatorScale;
                          setIndicator(k, {
                            scale,
                            varianceBy:
                              scale === 'continuous' || scale.startsWith('censored')
                                ? ind.varianceBy
                                : undefined,
                            fixed:
                              scale === 'continuous' || scale === 'categorical'
                                ? ind.fixed
                                : undefined,
                          });
                        }}
                      >
                        {SCALES.map((s) => (
                          <option key={s.id} value={s.id} title={s.hint}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    {g.classes.length > 1 && (
                      <td>
                        <select
                          className="select"
                          aria-label={`Latent class variable ${ind.column} measures`}
                          value={ind.by}
                          onChange={(e) =>
                            setIndicator(k, { by: e.target.value, fixed: undefined })
                          }
                        >
                          {classNames.map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      </td>
                    )}
                    {showVariance && (
                      <td>
                        {canVar ? (
                          <select
                            className="select"
                            aria-label={`Classes ${ind.column}’s variance differs between`}
                            value={ind.varianceBy ?? ''}
                            onChange={(e) =>
                              setIndicator(k, { varianceBy: e.target.value || undefined })
                            }
                          >
                            <option value="">equal</option>
                            {classNames.map((n) => (
                              <option key={n} value={n}>
                                by {n}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    )}
                    {showFixed && (
                      <td>
                        {canFix ? (
                          <div className="mix-fixed">
                            {Array.from({ length: cl.k }, (_, j) => (
                              <input
                                key={j}
                                className="input num"
                                aria-label={`${ind.column} fixed in ${cl.name}#${j + 1}`}
                                title={`${cl.name}#${j + 1}: empty = estimated`}
                                placeholder={`#${j + 1}`}
                                style={{ width: 46 }}
                                defaultValue={ind.fixed?.[j] ?? ''}
                                onBlur={(e) => {
                                  const v =
                                    e.target.value.trim() === '' ? null : Number(e.target.value);
                                  const fixed = Array.from({ length: cl.k }, (_, i) =>
                                    i === j
                                      ? v !== null && Number.isFinite(v)
                                        ? v
                                        : null
                                      : (ind.fixed?.[i] ?? null),
                                  );
                                  setIndicator(k, {
                                    fixed: fixed.some((x) => x !== null) ? fixed : undefined,
                                  });
                                }}
                              />
                            ))}
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {g.indicators.length > 0 && !g.indicators.some((i) => i.fixed) && (
          <label className="check">
            <input
              type="checkbox"
              checked={fixOpen}
              onChange={(e) => setFixOpen(e.target.checked)}
            />
            <span>
              Fix means or thresholds in some classes (e.g. ±15: a class that is an observed
              category)
            </span>
          </label>
        )}
      </Section>

      <Section
        title="Class membership predicted by"
        hint="Covariates of the latent class variables: a multinomial logit of each class against the last (Mplus: c ON x)."
      >
        {!free.some((n) => !indicatorCols.includes(n)) && (
          <div className="hint">
            No column is left to be a covariate (every column is an indicator or the weight).
          </div>
        )}
        {free.some((n) => !indicatorCols.includes(n)) &&
          g.classes
            .filter((c) => !c.known)
            .map((c) => (
              <OrderedPicker
                key={c.name}
                label={`Covariates of ${c.name}`}
                columns={free.filter((n) => !indicatorCols.includes(n))}
                value={g.covariates.find((x) => x.classVar === c.name)?.columns ?? []}
                onChange={(cols) => {
                  const by = g.covariates.find((x) => x.classVar === c.name)?.by;
                  set({
                    ...g,
                    covariates: [
                      ...g.covariates.filter((x) => x.classVar !== c.name),
                      ...(cols.length
                        ? [{ classVar: c.name, columns: cols, ...(by ? { by } : {}) }]
                        : []),
                    ],
                  });
                }}
              />
            ))}
        {g.classes.length > 1 &&
          g.covariates
            .filter((cv) => cv.columns.length)
            .map((cv) => (
              <div className="mix-row" key={`by-${cv.classVar}`}>
                <span className="muted">Effects on {cv.classVar}:</span>
                <select
                  className="select"
                  aria-label={`Effects of the covariates of ${cv.classVar} differ between the classes of`}
                  value={cv.by ?? ''}
                  onChange={(e) =>
                    set({
                      ...g,
                      covariates: g.covariates.map((x) =>
                        x.classVar !== cv.classVar
                          ? x
                          : e.target.value
                            ? { ...x, by: e.target.value }
                            : { classVar: x.classVar, columns: x.columns },
                      ),
                    })
                  }
                >
                  <option value="">equal in all classes</option>
                  {classNames
                    .filter((n) => n !== cv.classVar)
                    .map((n) => (
                      <option key={n} value={n}>
                        differ by {n}
                      </option>
                    ))}
                </select>
              </div>
            ))}
      </Section>

      <Section
        title="Regressions within classes"
        hint="A distal outcome, an indicator or a factor regressed on observed variables or factors (an indicator on a covariate is a direct effect; growth factors on a covariate explain differences in the curves within classes). Slopes are equal in all classes unless ticked."
      >
        {g.regressions.map((r, k) => {
          const setR = (patch: Partial<typeof r>) =>
            set({
              ...g,
              regressions: g.regressions.map((x, i) => (i === k ? { ...x, ...patch } : x)),
            });
          return (
            <div className="mix-reg" key={k}>
              <div className="mix-row">
                <select
                  className="select"
                  aria-label="Outcome"
                  value={r.outcome}
                  onChange={(e) => setR({ outcome: e.target.value })}
                >
                  {regVars.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <span className="muted">on</span>
                {g.classes.length > 1 && (
                  <select
                    className="select"
                    aria-label="Slopes differ between the classes of"
                    value={r.by}
                    onChange={(e) => setR({ by: e.target.value })}
                  >
                    {classNames.map((n) => (
                      <option key={n} value={n}>
                        slopes by {n}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  className="btn sm ghost"
                  onClick={() =>
                    set({ ...g, regressions: g.regressions.filter((_, i) => i !== k) })
                  }
                >
                  Remove
                </button>
              </div>
              <OrderedPicker
                label="Predictors"
                columns={regVars.filter((n) => n !== r.outcome)}
                value={r.predictors}
                onChange={(predictors) =>
                  setR({ predictors, varying: r.varying.filter((x) => predictors.includes(x)) })
                }
              />
              {r.predictors.length > 0 && (
                <div className="mix-row">
                  <span className="muted">Slope differs between classes:</span>
                  {r.predictors.map((x) => (
                    <label className="check" key={x}>
                      <input
                        type="checkbox"
                        checked={r.varying.includes(x)}
                        onChange={(e) =>
                          setR({
                            varying: e.target.checked
                              ? r.predictors.filter((p) => p === x || r.varying.includes(p))
                              : r.varying.filter((p) => p !== x),
                          })
                        }
                      />
                      <span>{x}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <button
          className="btn sm"
          disabled={!regVars.length}
          onClick={() =>
            set({
              ...g,
              regressions: [
                ...g.regressions,
                {
                  outcome: indicatorCols[0] ?? free[0],
                  predictors: [],
                  by: classNames[0],
                  varying: [],
                },
              ],
            })
          }
        >
          + Regression
        </button>
      </Section>

      {g.classes.length > 1 && (
        <Section
          title="Associations between latent class variables"
          hint={
            g.parameterization === 'loglinear'
              ? 'Loglinear associations (Mplus: c1 WITH c2); class variables not associated are independent.'
              : 'The second regressed on the first (Mplus: c2 ON c1), e.g. a transition from one occasion to the next; not associated: independent.'
          }
        >
          {g.associations.map((a, k) => (
            <div className="mix-row" key={k}>
              {(['from', 'to'] as const).map((side) => (
                <select
                  key={side}
                  className="select"
                  aria-label={
                    side === 'from' ? 'First latent class variable' : 'Second latent class variable'
                  }
                  value={a[side]}
                  onChange={(e) =>
                    set({
                      ...g,
                      associations: g.associations.map((x, i) =>
                        i === k ? { ...x, [side]: e.target.value } : x,
                      ),
                    })
                  }
                >
                  {classNames.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              ))}
              {classNames.length > 2 && g.parameterization !== 'loglinear' && (
                <select
                  className="select"
                  aria-label="The association differs between the classes of"
                  value={a.by ?? ''}
                  onChange={(e) =>
                    set({
                      ...g,
                      associations: g.associations.map((x, i) =>
                        i !== k
                          ? x
                          : e.target.value
                            ? { ...x, by: e.target.value }
                            : { from: x.from, to: x.to },
                      ),
                    })
                  }
                >
                  <option value="">same in all classes</option>
                  {classNames
                    .filter((n) => n !== a.from && n !== a.to)
                    .map((n) => (
                      <option key={n} value={n}>
                        differs by {n}
                      </option>
                    ))}
                </select>
              )}
              <button
                className="btn sm ghost"
                onClick={() =>
                  set({ ...g, associations: g.associations.filter((_, i) => i !== k) })
                }
              >
                Remove
              </button>
            </div>
          ))}
          <button
            className="btn sm"
            onClick={() =>
              set({
                ...g,
                associations: [...g.associations, { from: classNames[0], to: classNames[1] }],
              })
            }
          >
            + Association
          </button>
          <SameMeasurement g={g} set={set} />
        </Section>
      )}

      <Section
        title="Local dependence"
        hint="Residual covariances of continuous indicators within classes, equal in all classes (Mplus: y1 WITH y2); without them the indicators are independent given the class."
      >
        {g.within.map(([a, b], k) => (
          <div className="mix-row" key={k}>
            <span>
              {a} with {b}
            </span>
            <button
              className="btn sm ghost"
              onClick={() => set({ ...g, within: g.within.filter((_, i) => i !== k) })}
            >
              Remove
            </button>
          </div>
        ))}
        <WithinAdder
          options={g.indicators.filter((i) => i.scale === 'continuous').map((i) => i.column)}
          taken={g.within}
          add={(p) => set({ ...g, within: [...g.within, p] })}
        />
      </Section>

      <Section title="Estimation">
        <div className="row2">
          <div className="field">
            <label htmlFor="mix-param">Class probabilities as</label>
            <select
              id="mix-param"
              className="select"
              value={g.parameterization}
              onChange={(e) =>
                set({ ...g, parameterization: e.target.value as GuidedMixture['parameterization'] })
              }
            >
              <option value="logit">multinomial logits (Mplus default)</option>
              <option value="loglinear">a loglinear model</option>
              <option value="probability">probabilities</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="mix-weight">Frequency weight</label>
            <select
              id="mix-weight"
              className="select"
              value={g.weight ?? ''}
              onChange={(e) => set({ ...g, weight: e.target.value || undefined })}
            >
              <option value="">none (each row one case)</option>
              {columns
                .filter((n) => !indicatorCols.includes(n))
                .map((n) => (
                  <option key={n}>{n}</option>
                ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="mix-missing">Missing-value codes (optional)</label>
          <input
            id="mix-missing"
            className="input"
            placeholder="e.g. ALL (999)"
            defaultValue={g.missing ?? ''}
            onBlur={(e) => set({ ...g, missing: e.target.value.trim() || undefined })}
          />
        </div>
      </Section>
    </div>
  );
}

function WithinAdder({
  options,
  taken,
  add,
}: {
  options: string[];
  taken: [string, string][];
  add: (p: [string, string]) => void;
}) {
  const pairs: [string, string][] = [];
  options.forEach((a, i) =>
    options.slice(i + 1).forEach((b) => {
      if (!taken.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) pairs.push([a, b]);
    }),
  );
  if (!pairs.length) return <div className="hint">Needs two continuous indicators.</div>;
  return (
    <select
      className="select"
      aria-label="Add a residual covariance"
      value=""
      onChange={(e) => {
        const p = pairs[Number(e.target.value)];
        if (p) add(p);
      }}
    >
      <option value="">+ Residual covariance…</option>
      {pairs.map(([a, b], i) => (
        <option key={`${a}-${b}`} value={i}>
          {a} with {b}
        </option>
      ))}
    </select>
  );
}

/** One factor or set of growth factors: its names, indicators (with time scores for growth), what differs by class. */
function LatentRow({
  l,
  classNames,
  columns,
  set,
  remove,
}: {
  l: GuidedLatent;
  classNames: string[];
  columns: string[];
  set: (l: GuidedLatent) => void;
  remove: () => void;
}) {
  const growth = l.kind === 'growth';
  return (
    <div className="mix-reg">
      <div className="mix-row">
        <span className="mix-section-title">{growth ? 'Growth factors' : 'Factor'}</span>
        <input
          className="input"
          aria-label={growth ? 'Names of the growth factors' : 'Name of the factor'}
          style={{ width: growth ? 90 : 60 }}
          defaultValue={l.names.join(' ')}
          onBlur={(e) => {
            const ns = e.target.value
              .trim()
              .toLowerCase()
              .split(/\s+/)
              .filter((x) => /^[a-z_]\w{0,7}$/.test(x));
            const ok = growth ? ns.length === 2 || ns.length === 3 : ns.length === 1;
            if (ok) set({ ...l, names: ns });
            else e.target.value = l.names.join(' ');
          }}
          title={growth ? 'Intercept and slope (i s), or with a quadratic term (i s q)' : undefined}
        />
        {classNames.length > 1 && (
          <select
            className="select"
            aria-label="Latent class variable its parameters differ by"
            value={l.by}
            onChange={(e) => set({ ...l, by: e.target.value })}
          >
            {classNames.map((n) => (
              <option key={n} value={n}>
                differs by {n}
              </option>
            ))}
          </select>
        )}
        <button className="btn sm ghost" onClick={remove}>
          Remove
        </button>
      </div>
      <OrderedPicker
        label={growth ? 'Repeated measures, in time order' : 'Indicators'}
        columns={columns}
        value={l.indicators}
        onChange={(indicators) =>
          set({
            ...l,
            indicators,
            ...(growth ? { times: indicators.map((_, t) => l.times?.[t] ?? t) } : {}),
          })
        }
      />
      {growth && l.indicators.length > 0 && (
        <div className="field">
          <label>Time scores</label>
          <input
            className="input"
            aria-label="Time scores of the repeated measures"
            defaultValue={(l.times ?? []).join(' ')}
            key={l.indicators.join(' ')}
            onBlur={(e) => {
              const t = e.target.value
                .split(/[\s,]+/)
                .filter(Boolean)
                .map(Number);
              if (t.length === l.indicators.length && t.every(Number.isFinite))
                set({ ...l, times: t });
              else e.target.value = (l.times ?? []).join(' ');
            }}
          />
          <div className="hint">
            One per measure (Mplus: y1@0 y2@1 …); the slope’s unit is one time unit.
          </div>
        </div>
      )}
      <div className="mix-row">
        <label className="check">
          <input
            type="checkbox"
            checked={!!l.varianceZero}
            onChange={(e) =>
              set({
                ...l,
                varianceZero: e.target.checked || undefined,
                varianceVaries: e.target.checked ? undefined : l.varianceVaries,
              })
            }
          />
          <span>
            {growth
              ? 'No variation within a class: growth factors’ variances fixed at 0 (latent class growth analysis)'
              : 'No variation within a class: variance fixed at 0 (classes differ only in the factor mean)'}
          </span>
        </label>
      </div>
      <div className="mix-row">
        <span className="muted">Differ between classes, besides the means:</span>
        <label className="check">
          <input
            type="checkbox"
            disabled={!!l.varianceZero}
            checked={!!l.varianceVaries}
            onChange={(e) => set({ ...l, varianceVaries: e.target.checked || undefined })}
          />
          <span>{growth ? 'variances' : 'variance'}</span>
        </label>
        {!growth && (
          <label className="check">
            <input
              type="checkbox"
              checked={!!l.loadingsVary}
              onChange={(e) => set({ ...l, loadingsVary: e.target.checked || undefined })}
            />
            <span>loadings</span>
          </label>
        )}
      </div>
    </div>
  );
}

/**
 * Latent transitions: a latent class variable measured like another (the same items at each occasion, with the same
 * means or thresholds class by class), so its classes mean the same as the other's.
 */
function SameMeasurement({ g, set }: { g: GuidedMixture; set: (g: GuidedMixture) => void }) {
  const latent = g.classes.filter((c) => !c.known);
  if (latent.length < 2) return null;
  const count = (cv: string) => g.indicators.filter((i) => i.by === cv).length;
  return (
    <div className="mix-sub">
      <div className="mix-section-title">Same measurement at each occasion</div>
      <div className="hint">
        Measurement invariance across occasions: a latent class variable measured like an earlier
        one has its indicators (in order) with the same means or thresholds, class by class, so
        class 1 means the same at each occasion (Mplus: equality labels).
      </div>
      {latent.slice(1).map((c) => {
        const can = latent.filter(
          (o) =>
            o.name !== c.name && !o.sameAs && o.k === c.k && latent.indexOf(o) < latent.indexOf(c),
        );
        if (!can.length && !c.sameAs) return null;
        const bad = c.sameAs && count(c.sameAs) !== count(c.name);
        return (
          <div className="mix-row" key={c.name}>
            <span>{c.name}</span>
            <select
              className="select"
              aria-label={`${c.name} measured like`}
              value={c.sameAs ?? ''}
              onChange={(e) =>
                set({
                  ...g,
                  classes: g.classes.map((x) =>
                    x.name !== c.name
                      ? x
                      : e.target.value
                        ? { ...x, sameAs: e.target.value }
                        : { name: x.name, k: x.k, ...(x.known ? { known: x.known } : {}) },
                  ),
                })
              }
            >
              <option value="">measured freely</option>
              {can.map((o) => (
                <option key={o.name} value={o.name}>
                  measured like {o.name}
                </option>
              ))}
            </select>
            {bad && (
              <span className="hint">
                {c.name} has {count(c.name)} indicators, {c.sameAs} {count(c.sameAs!)}: the extra
                ones are measured freely.
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
