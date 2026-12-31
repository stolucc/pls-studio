// Generalized linear mixed models as an analysis card: count (Poisson, negative binomial, zero-inflated) and
// binomial outcomes with random intercepts and slopes, by adaptive Gauss-Hermite quadrature (GLMMadaptive), or by
// the Laplace approximation (lme4's glmer, or glmmTMB with a model for the negative binomial's dispersion).

import { useState } from 'react';
import { fmt } from '../format';
import { glmmMplusBlocked } from '../rengine/glmmMplus';
import {
  GLMM_FAMILIES,
  glmmColumns,
  zeroInflated,
  hasDispersion,
  TMB_ONLY,
  type GlmmCoef,
  type GlmmFamily,
  type GlmmInput,
  type GlmmResult,
} from '../rengine/glmm';
import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table } from '../components/results/Table';
import {
  Choice,
  ColumnSelect,
  clampNum,
  columnsFingerprint,
  isObj,
  missingColumns,
  name,
  names,
  oneOf,
  rawData,
} from './common';
import type { AnalysisType, OptionsProps } from './types';
import { regressionPicture } from './cardPictures';
import { CardPictureView } from './CardPictureView';
import { GlmmCharts } from './cardCharts';

export type GlmmOptions = GlmmInput;

const FAMILIES: { id: GlmmFamily; label: string; hint: string }[] = [
  { id: 'poisson', label: 'Poisson (counts)', hint: 'Counts 0, 1, 2, … with a log link.' },
  {
    id: 'negbin',
    label: 'Negative binomial (overdispersed counts)',
    hint: 'Counts whose variance exceeds the mean: μ + μ²/θ.',
  },
  {
    id: 'zip',
    label: 'Zero-inflated Poisson',
    hint: 'Counts with extra zeros: a zero part (logit of a structural zero) with its own predictors and random intercept.',
  },
  {
    id: 'zinb',
    label: 'Zero-inflated negative binomial',
    hint: 'Overdispersed counts with extra zeros.',
  },
  {
    id: 'binomial',
    label: 'Binomial (binary or successes of trials)',
    hint: 'A binary outcome, or the number of successes out of a trials column, with a logit link.',
  },
  {
    id: 'nbinom1',
    label: 'Negative binomial, NB1 (glmmTMB)',
    hint: 'Overdispersed counts whose variance grows linearly with the mean, μ(1 + α) (nbinom1). Fitted by glmmTMB.',
  },
  {
    id: 'compois',
    label: 'Conway–Maxwell–Poisson (glmmTMB)',
    hint: 'Counts over- or underdispersed relative to the Poisson, by a dispersion 1/ν (1: Poisson). Fitted by glmmTMB.',
  },
];

/** The dispersion parameter's name and definition, by family. */
const DISPERSION: Partial<Record<GlmmFamily, { name: string; note: string }>> = {
  negbin: {
    name: 'θ',
    note: 'Negative binomial: variance μ + μ²/θ; a large θ is close to Poisson.',
  },
  zinb: { name: 'θ', note: 'Negative binomial: variance μ + μ²/θ; a large θ is close to Poisson.' },
  nbinom1: { name: 'α', note: 'nbinom1: variance μ(1 + α); α near 0 is close to Poisson.' },
  compois: {
    name: '1/ν',
    note: 'Conway–Maxwell–Poisson: glmmTMB’s dispersion 1/ν; 1 is the Poisson, above 1 overdispersion, below 1 underdispersion.',
  },
};

const coefRows = (rows: GlmmCoef[]) =>
  rows.map((f) => [c(f.term), c(f.est), c(f.se), c(f.z, undefined, 2), pCell(f.p)]);

export function GlmmView({ r }: { r: GlmmResult }) {
  const disp = DISPERSION[r.family] ?? DISPERSION.negbin!;
  const lab = (x: string, zero: boolean) => `${x}${zero ? ' (zero part)' : ''}`;
  const link = r.family === 'binomial' ? 'logit' : 'log';
  return (
    <div className="tables">
      <div className="stat-cards">
        {(
          [
            ['Observations', r.n, 0],
            [r.layout === 'wide' ? 'Persons' : 'Clusters', r.clusters, 0],
            ['Log-likelihood', r.logLik, 3],
            ['Parameters', r.npar, 0],
            ['AIC', r.aic, 2],
            ['BIC', r.bic, 2],
          ] as const
        ).map(([k, v, d]) => (
          <div className="stat-card" key={k}>
            <div className="k">{k}</div>
            <div className="v">{fmt(v, d)}</div>
          </div>
        ))}
      </div>
      <Table
        title={`Fixed effects (${link} scale)`}
        file="glmm-fixed"
        columns={['Term', 'Estimate', r.robust ? 'Robust SE' : 'Std. error', 'z', 'p']}
        rows={coefRows(r.fixed)}
        note={`${r.layout === 'wide' ? 'The intercept is the mean of the random intercept (Mplus’s i), time that of the random slope (s). ' : ''}${r.robust ? 'Robust (sandwich) standard errors over the clusters, as Mplus’s MLR.' : 'Standard errors from the inverse Hessian.'}`}
      />
      {r.zero && (
        <Table
          title="Zero part (logit of a structural zero)"
          file="glmm-zero"
          columns={['Term', 'Estimate', r.robust ? 'Robust SE' : 'Std. error', 'z', 'p']}
          rows={coefRows(r.zero)}
          note="The probability that an observation is an excess zero, whatever the count part predicts (Mplus’s u#1 intercepts and the slope of its zero-inflation growth factor)."
        />
      )}
      <Table
        title="Random effects"
        file="glmm-random"
        columns={['Component', 'Estimate', r.robust ? 'Robust SE' : 'Std. error']}
        rows={r.random.map((x) => [
          c(
            x.b
              ? `${lab(x.a, x.zeroA)} ↔ ${lab(x.b, x.zeroB)} (covariance)`
              : `${lab(x.a, x.zeroA)} (variance)`,
          ),
          c(x.est),
          c(x.se),
        ])}
        note={`Variances and covariances of the random effects across ${r.layout === 'wide' ? 'persons' : 'clusters'}; ${r.laplace ? `${r.tmb ? 'glmmTMB' : 'lme4'} gives no standard errors for them.` : 'standard errors by the delta method from GLMMadaptive’s log-Cholesky parameters.'}`}
      />
      {r.logPhi && (
        <Table
          title="Dispersion"
          file="glmm-dispersion"
          columns={['Parameter', 'Estimate', 'Std. error']}
          rows={[
            [c(`log ${disp.name}`), c(r.logPhi.est), c(r.logPhi.se)],
            [c(disp.name), c(Math.exp(r.logPhi.est)), c(null)],
          ]}
          note={disp.note}
        />
      )}
      {r.dispersion && (
        <Table
          title={`Dispersion model (log ${disp.name})`}
          file="glmm-dispersion-model"
          columns={['Term', 'Estimate', 'Std. error', 'z', 'p']}
          rows={coefRows(r.dispersion)}
          note={`log ${disp.name} by the predictors (glmmTMB’s dispformula). ${disp.note}`}
        />
      )}
      <div className="hint">
        {r.integration === 'mplus' ? (
          <>
            Maximum likelihood with Mplus’s integration rule: {r.quadrature} rectangular points per
            dimension, adaptive (the integration card’s engine, base R), so the estimates and
            log-likelihood are those Mplus prints for its growth model.
          </>
        ) : r.tmb ? (
          <>
            Maximum likelihood with the Laplace approximation (glmmTMB: TMB’s automatic
            differentiation, nlminb).
          </>
        ) : r.laplace && r.quadrature > 1 ? (
          <>
            Maximum likelihood by adaptive Gauss-Hermite quadrature, {r.quadrature} points (lme4’s
            glmer, the bobyqa optimizer).
          </>
        ) : r.laplace ? (
          <>
            Maximum likelihood with the Laplace approximation (lme4’s glmer, the bobyqa optimizer).
          </>
        ) : (
          <>
            Maximum likelihood by adaptive Gauss-Hermite quadrature, {r.quadrature} points per
            random effect (GLMMadaptive).
          </>
        )}
        {r.converged ? '' : ' The optimiser did not report convergence.'}
        {r.singular
          ? ' The fit is singular (lme4’s isSingular): a random-effect variance is estimated at 0 or a correlation at ±1, a maximum on the boundary; consider a simpler random part.'
          : ''}
      </div>
    </div>
  );
}

function Checks({
  label,
  items,
  value,
  onChange,
  hint,
}: {
  label: string;
  items: string[];
  value: string[];
  onChange: (v: string[]) => void;
  hint?: string;
}) {
  if (!items.length) return null;
  return (
    <div className="field">
      <label>{label}</label>
      {items.map((p) => (
        <label key={p} className="check" style={{ marginBottom: 4 }}>
          <input
            type="checkbox"
            checked={value.includes(p)}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, p] : value.filter((x) => x !== p))
            }
          />
          <span>{p}</span>
        </label>
      ))}
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

/** Interaction terms: the chosen terms with a Remove button each, and checkboxes to add a new one. */
function TermPicker({
  label,
  items,
  terms,
  onChange,
  hint,
}: {
  label: string;
  items: string[];
  terms: string[][];
  onChange: (t: string[][]) => void;
  hint: string;
}) {
  const [ia, setIa] = useState<string[]>([]);
  const dup = terms.some((t) => t.length === ia.length && t.every((x) => ia.includes(x)));
  return (
    <div className="field">
      <label>{label}</label>
      {terms.map((t, i) => (
        <div key={i} className="chips" style={{ alignItems: 'center' }}>
          <span>{t.join(' × ')}</span>
          <button
            className="btn sm ghost"
            onClick={() => onChange(terms.filter((_, k) => k !== i))}
            aria-label={`Remove ${t.join(' × ')}`}
          >
            Remove
          </button>
        </div>
      ))}
      <div className="chips" style={{ alignItems: 'center' }}>
        {items.map((n) => (
          <label key={n} className="check">
            <input
              type="checkbox"
              checked={ia.includes(n)}
              onChange={(e) => setIa(e.target.checked ? [...ia, n] : ia.filter((x) => x !== n))}
            />{' '}
            {n}
          </label>
        ))}
        <button
          className="btn sm"
          disabled={ia.length < 2 || dup}
          onClick={() => {
            onChange([...terms, items.filter((n) => ia.includes(n))]);
            setIa([]);
          }}
        >
          Add term
        </button>
      </div>
      <div className="hint">{hint}</div>
    </div>
  );
}

function GlmmOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<GlmmOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  if (!columns.length)
    return (
      <div className="empty-results">
        Import raw data first: one row per observation (long) or per person with a column per
        occasion (wide).
      </div>
    );
  const wide = o.layout === 'wide';
  const fixed = wide ? ['time', ...o.predictors] : o.predictors;
  const numeric = wide ? fixed : o.predictors.filter((p) => !o.categorical.includes(p));
  const interactions = o.interactions ?? [];
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Choice
        label="Data layout"
        value={o.layout}
        onChange={(layout) => set({ ...o, layout, slopes: [], ziPredictors: [] })}
        options={[
          ['long', 'Long (a row per observation)'],
          ['wide', 'Wide (a column per occasion)'],
        ]}
        hint="Wide: repeated measures in columns, each with a time score (Mplus’s growth models for counts, i s | u1@0 u2@1 …); the person is the cluster."
      />
      <div className="field">
        <label htmlFor="glmm-family">Outcome distribution</label>
        <select
          id="glmm-family"
          className="select"
          value={o.family}
          onChange={(e) => {
            const family = e.target.value as GlmmFamily;
            // (nbinom1 and Conway–Maxwell–Poisson: glmmTMB in long data only)
            const tmb = TMB_ONLY.includes(family);
            set({
              ...o,
              family,
              ...(tmb
                ? { engine: 'glmmTMB' as const, robust: false, layout: 'long' as const }
                : {}),
            });
          }}
        >
          {FAMILIES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        <div className="hint">{FAMILIES.find((f) => f.id === o.family)!.hint}</div>
      </div>
      {wide ? (
        <>
          <OrderedPicker
            label="Occasions (in time order)"
            columns={columns.filter((n) => !o.predictors.includes(n))}
            value={o.occasions}
            onChange={(occasions) => set({ ...o, occasions })}
          />
          <div className="field">
            <label htmlFor="glmm-times">Time scores</label>
            <input
              id="glmm-times"
              className="input"
              defaultValue={o.times.join(', ')}
              placeholder={o.occasions.map((_, i) => i).join(', ') || '0, 1, 2, 3'}
              onChange={(e) => {
                const v = e.target.value.trim()
                  ? e.target.value
                      .split(/[,\s]+/)
                      .filter(Boolean)
                      .map(Number)
                  : [];
                if (v.every(Number.isFinite)) set({ ...o, times: v });
              }}
            />
            <div className="hint">One per occasion; empty: 0, 1, 2, …</div>
          </div>
        </>
      ) : (
        <>
          <ColumnSelect
            id="glmm-y"
            label="Outcome"
            value={o.outcome}
            columns={columns}
            exclude={[o.cluster, ...o.predictors]}
            onChange={(outcome) => set({ ...o, outcome })}
          />
          <ColumnSelect
            id="glmm-g"
            label="Clusters (e.g. school, person)"
            value={o.cluster}
            columns={columns}
            exclude={[o.outcome, ...o.predictors]}
            onChange={(cluster) => set({ ...o, cluster })}
          />
          {o.family === 'binomial' && (
            <ColumnSelect
              id="glmm-trials"
              label="Trials (optional)"
              value={o.trials ?? ''}
              columns={columns}
              exclude={[o.outcome, o.cluster, ...o.predictors]}
              optional="None: a binary outcome"
              onChange={(trials) => set({ ...o, trials: trials || undefined })}
            />
          )}
        </>
      )}
      <OrderedPicker
        label={wide ? 'Covariates (time-invariant)' : 'Predictors'}
        columns={columns.filter(
          (n) => n !== o.outcome && n !== o.cluster && n !== o.trials && !o.occasions.includes(n),
        )}
        value={o.predictors}
        onChange={(predictors) =>
          set({
            ...o,
            predictors,
            categorical: o.categorical.filter((x) => predictors.includes(x)),
            interactions: interactions.filter((t) => t.every((x) => predictors.includes(x))),
            slopes: o.slopes.filter((x) => x === 'time' || predictors.includes(x)),
            ziPredictors: o.ziPredictors.filter((x) => x === 'time' || predictors.includes(x)),
            ziInteractions: o.ziInteractions?.filter((t) => t.every((x) => predictors.includes(x))),
          })
        }
      />
      {!wide && (
        <Checks
          label="Categorical predictors"
          items={o.predictors}
          value={o.categorical}
          onChange={(categorical) =>
            set({
              ...o,
              categorical,
              slopes: o.slopes.filter((x) => !categorical.includes(x)),
            })
          }
          hint="Entered as dummies against the first category."
        />
      )}
      {!wide && o.predictors.length >= 2 && (
        <TermPicker
          label="Interaction terms"
          items={o.predictors}
          terms={interactions}
          onChange={(t) => set({ ...o, interactions: t.length ? t : undefined })}
          hint="Tick two or more predictors and add their interaction (a:b in R): the product of numeric ones, or one per dummy of a categorical one; for example a cross-level interaction of a person’s and a cluster’s variable."
        />
      )}
      <Checks
        label="Random slopes"
        items={numeric}
        value={o.slopes}
        onChange={(slopes) => set({ ...o, slopes })}
        hint={`Every ${wide ? 'person' : 'cluster'} has its own intercept; a random slope also gives it its own effect of that predictor (${o.uncorrelated ? 'uncorrelated with the others' : 'correlated with the intercept'}).`}
      />
      {o.slopes.length > 0 && (
        <label className="check">
          <input
            type="checkbox"
            checked={o.uncorrelated === true}
            onChange={(e) => set({ ...o, uncorrelated: e.target.checked || undefined })}
          />
          <span>
            Uncorrelated random effects (a diagonal covariance matrix, only their variances
            estimated: R’s ||, SAS’s TYPE = VC)
          </span>
        </label>
      )}
      {zeroInflated(o.family) && (
        <>
          <Checks
            label="Predictors of the zero part"
            items={fixed}
            value={o.ziPredictors}
            onChange={(ziPredictors) =>
              set({
                ...o,
                ziPredictors,
                ziInteractions: o.ziInteractions?.filter((t) =>
                  t.every((x) => ziPredictors.includes(x)),
                ),
              })
            }
          />
          {!wide && o.ziPredictors.length >= 2 && (
            <TermPicker
              label="Interaction terms of the zero part"
              items={o.ziPredictors}
              terms={o.ziInteractions ?? []}
              onChange={(t) => set({ ...o, ziInteractions: t.length ? t : undefined })}
              hint="Tick two or more predictors of the zero part and add their interaction (a:b in R)."
            />
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={o.ziRandom}
              onChange={(e) => set({ ...o, ziRandom: e.target.checked })}
            />
            <span>
              Random intercept in the zero part (correlated with the count part’s random effects)
            </span>
          </label>
        </>
      )}
      {!wide && (
        <div className="field">
          <label htmlFor="glmm-engine">Estimation</label>
          <select
            id="glmm-engine"
            className="select"
            value={o.engine ?? 'GLMMadaptive'}
            onChange={(e) => {
              const v = e.target.value;
              const engine = v === 'glmer' || v === 'glmmTMB' ? v : undefined;
              set({ ...o, engine, robust: engine ? false : o.robust, dispPredictors: undefined });
            }}
          >
            <option value="GLMMadaptive">Adaptive quadrature (GLMMadaptive)</option>
            {(o.family === 'binomial' || o.family === 'poisson' || o.engine === 'glmer') && (
              <option value="glmer">lme4’s glmer</option>
            )}
            <option value="glmmTMB">Laplace approximation (glmmTMB)</option>
          </select>
          <div className="hint">
            lme4’s glmer uses the Laplace approximation, or adaptive quadrature for a single random
            intercept. The Laplace approximations are fast with many random effects and large data,
            where quadrature’s work grows as points^(random effects); they give no standard errors
            for the random effects. glmmTMB fits every family here and can model the negative
            binomial’s dispersion.
          </div>
        </div>
      )}
      {o.engine === 'glmmTMB' && hasDispersion(o.family) && (
        <Checks
          label={`Predictors of the dispersion (log ${DISPERSION[o.family]!.name})`}
          items={columns.filter(
            (x) =>
              x !== o.outcome &&
              x !== o.cluster &&
              !o.categorical.includes(x) &&
              !rawData(ctx)?.categories?.[x],
          )}
          hint={`Numeric columns, in the count part or not (glmmTMB’s dispformula); none: one ${DISPERSION[o.family]!.name}.`}
          value={o.dispPredictors ?? []}
          onChange={(dispPredictors) =>
            set({ ...o, dispPredictors: dispPredictors.length ? dispPredictors : undefined })
          }
        />
      )}
      {o.engine === 'glmer' && (
        <div className="field">
          <label htmlFor="glmm-glmer-quad">Quadrature points (lme4’s nAGQ)</label>
          <input
            id="glmm-glmer-quad"
            className="input num"
            type="number"
            min={1}
            max={25}
            value={o.glmerPoints ?? 1}
            onChange={(e) => {
              const k = Math.max(1, Math.min(25, Math.round(Number(e.target.value)) || 1));
              set({ ...o, glmerPoints: k > 1 ? k : undefined });
            }}
          />
          <div className="hint">
            1 is the Laplace approximation (lme4’s default). More points: adaptive Gauss-Hermite
            quadrature, for one random intercept (no slopes), as SAS PROC NLMIXED computes it.
          </div>
        </div>
      )}
      {!o.engine && (
        <div className="field">
          <label htmlFor="glmm-quad">Quadrature points</label>
          <input
            id="glmm-quad"
            className="input num"
            type="number"
            min={1}
            max={51}
            value={o.quadrature}
            onChange={(e) =>
              set({
                ...o,
                quadrature: Math.max(1, Math.min(51, Math.round(Number(e.target.value)) || 11)),
              })
            }
          />
          <div className="hint">
            Adaptive Gauss-Hermite points per random effect (GLMMadaptive’s default 11; 1 is the
            Laplace approximation). The work grows as points^(random effects); check that more
            points leave the log-likelihood unchanged.
          </div>
        </div>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={o.robust}
          disabled={!!o.engine}
          onChange={(e) => set({ ...o, robust: e.target.checked })}
        />
        <span>Robust standard errors (sandwich; Mplus’s MLR)</span>
      </label>
      {wide && (
        <label className="check">
          <input
            type="checkbox"
            checked={o.integration === 'mplus'}
            onChange={(e) => set({ ...o, integration: e.target.checked ? 'mplus' : undefined })}
          />
          <span>
            Mplus’s integration rule (rectangular, adaptive, the quadrature points per dimension:
            Mplus’s INTEGRATION; reproduces Mplus’s output where its few points move the estimates)
          </span>
        </label>
      )}
    </fieldset>
  );
}

const DEFAULTS: GlmmOptions = {
  layout: 'long',
  outcome: '',
  cluster: '',
  occasions: [],
  times: [],
  predictors: [],
  categorical: [],
  slopes: [],
  family: 'poisson',
  ziPredictors: [],
  ziRandom: false,
  quadrature: 11,
  robust: false,
};

export const glmmAnalysis: AnalysisType<GlmmOptions, GlmmResult> = {
  id: 'glmm',
  title: 'Generalized linear mixed model',
  sub: 'count and binary outcomes with random effects (GLMMadaptive, lme4, glmmTMB)',
  group: 'Regression and causal inference',
  defaults: () => ({ ...DEFAULTS }),
  parseOptions: (raw) => {
    if (!isObj(raw)) return null;
    const predictors = names(raw.predictors);
    const layout = oneOf(raw.layout, ['long', 'wide'] as const, 'long');
    const okSlope = (x: string) => predictors.includes(x) || (layout === 'wide' && x === 'time');
    const o: GlmmOptions = {
      layout,
      outcome: name(raw.outcome),
      cluster: name(raw.cluster),
      occasions: names(raw.occasions),
      times: Array.isArray(raw.times)
        ? raw.times.slice(0, 500).map(Number).filter(Number.isFinite)
        : [],
      predictors,
      categorical: names(raw.categorical).filter((x) => predictors.includes(x)),
      slopes: names(raw.slopes).filter(okSlope),
      family: oneOf(raw.family, GLMM_FAMILIES, 'poisson'),
      ziPredictors: names(raw.ziPredictors).filter(okSlope),
      ziRandom: raw.ziRandom === true,
      quadrature: clampNum(raw.quadrature, 1, 51, 11, true),
      robust: raw.robust === true,
    };
    if (raw.integration === 'mplus') o.integration = 'mplus';
    if (raw.uncorrelated === true) o.uncorrelated = true;
    if (
      raw.engine === 'glmer' &&
      layout === 'long' &&
      (o.family === 'binomial' || o.family === 'poisson')
    )
      o.engine = 'glmer';
    if (o.engine === 'glmer') {
      const k = clampNum(raw.glmerPoints, 1, 25, 1, true);
      if (k > 1) o.glmerPoints = k;
    }
    if (raw.engine === 'glmmTMB' && layout === 'long') {
      o.engine = 'glmmTMB';
      o.robust = false;
      const disp = names(raw.dispPredictors).filter(
        (x) => x !== o.outcome && x !== o.cluster && !o.categorical.includes(x),
      );
      if (disp.length && hasDispersion(o.family)) o.dispPredictors = disp;
    }
    // (nbinom1 and Conway–Maxwell–Poisson: glmmTMB in long data only)
    if (TMB_ONLY.includes(o.family) && (layout !== 'long' || o.engine !== 'glmmTMB'))
      o.family = 'poisson';
    const terms = (raw: unknown, allowed: string[]) =>
      Array.isArray(raw)
        ? raw
            .slice(0, 50)
            .map((t) => names(t))
            .filter(
              (t) =>
                t.length >= 2 &&
                new Set(t).size === t.length &&
                t.every((x) => allowed.includes(x)),
            )
        : [];
    if (layout === 'long') {
      const ints = terms(raw.interactions, predictors);
      if (ints.length) o.interactions = ints;
      const zints = zeroInflated(o.family) ? terms(raw.ziInteractions, o.ziPredictors) : [];
      if (zints.length) o.ziInteractions = zints;
    }
    if (raw.trials !== undefined && name(raw.trials)) o.trials = name(raw.trials);
    return o;
  },
  Options: GlmmOptionsForm,
  ModelView: ({ options }) => (
    <CardPictureView
      pic={regressionPicture({
        outcome: options.outcome || 'outcome',
        predictors:
          options.layout === 'wide' ? ['time', ...options.predictors] : options.predictors,
        interactions: options.interactions,
        cluster: options.layout === 'wide' ? 'person' : options.cluster,
        slopes: options.slopes,
        family: options.family,
      })}
      idPrefix="glmm"
      empty="Choose the outcome and at least one predictor."
      shapes="Boxes: the outcome and predictors; the circle u: the random intercept of the clusters; a dot on an arrow: a random slope."
    />
  ),
  View: ({ result }) => (
    <>
      <GlmmCharts r={result} />
      <GlmmView r={result} />
    </>
  ),
  blocked: (o, ctx) => {
    if (o.layout === 'wide') {
      if (o.occasions.length < 2) return 'Choose at least two occasions.';
      if (o.times.length && o.times.length !== o.occasions.length)
        return 'Give one time score per occasion.';
      if (o.predictors.some((p) => o.occasions.includes(p)))
        return 'A covariate cannot be one of the occasions.';
      if (o.predictors.some((p) => ['id', 'time', 'y'].includes(p)))
        return 'In wide data a covariate cannot be named id, time or y.';
      if (o.categorical.length) return 'Categorical covariates are available with long data.';
    } else {
      if (!o.outcome || !o.cluster) return 'Choose the outcome and the cluster column.';
      if (
        o.outcome === o.cluster ||
        o.predictors.includes(o.outcome) ||
        o.predictors.includes(o.cluster)
      )
        return 'The outcome, the clusters and the predictors must be different columns.';
      if (o.slopes.some((s) => o.categorical.includes(s)))
        return 'A random slope needs a numeric predictor.';
    }
    if (o.engine === 'glmer') {
      if (o.layout !== 'long' || !['binomial', 'poisson'].includes(o.family))
        return 'lme4’s Laplace approximation is available for binomial and Poisson outcomes in long data.';
      if (o.robust) return 'Robust standard errors are available with GLMMadaptive.';
      if ((o.glmerPoints ?? 1) > 1 && o.slopes.length)
        return 'lme4’s adaptive quadrature is for a random intercept only: remove the random slopes, choose 1 point (Laplace), or use GLMMadaptive.';
    }
    if (TMB_ONLY.includes(o.family) && o.engine !== 'glmmTMB')
      return 'The nbinom1 and Conway–Maxwell–Poisson families are fitted by glmmTMB: choose it under Estimation.';
    if (o.engine === 'glmmTMB') {
      if (o.layout !== 'long') return 'glmmTMB is available with long data.';
      if (o.robust) return 'Robust standard errors are available with GLMMadaptive.';
    }
    if (o.integration === 'mplus') {
      const b = glmmMplusBlocked(o);
      if (b) return b;
    }
    return missingColumns(ctx, glmmColumns(o), 'Generalized linear mixed model');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(
      ctx,
      glmmColumns(o),
      o.integration
        ? [o.integration]
        : o.engine === 'glmer' && (o.glmerPoints ?? 1) > 1
          ? [o.engine, o.glmerPoints!]
          : o.engine
            ? [o.engine]
            : undefined,
    ),
  run: async (o, ctx) =>
    o.integration === 'mplus'
      ? (await import('../rengine/glmmMplus')).glmmMplusR(rawData(ctx)!, o)
      : (await import('../rengine/glmm')).glmmR(rawData(ctx)!, o),
  script: async (o, ctx) =>
    o.integration === 'mplus'
      ? (await import('../rengine/glmmMplus')).glmmMplusScriptR(rawData(ctx)!, o)
      : (await import('../rengine/glmm')).glmmScriptR(rawData(ctx)!, o),
  summary: (o) => {
    const f = FAMILIES.find((x) => x.id === o.family)!.label.replace(/ \(.*\)$/, '');
    if (o.layout === 'wide')
      return o.occasions.length
        ? `${f} growth over ${o.occasions.length} occasions${o.slopes.length ? ' (random slope)' : ''}`
        : 'not set up yet';
    return o.outcome
      ? `${f}: ${o.predictors.join(', ') || 'intercept only'} → ${o.outcome} | ${o.cluster || '…'}${o.slopes.length ? ' (random slopes)' : ''}`
      : 'not set up yet';
  },
};
