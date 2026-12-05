// Moderated nonlinear factor analysis of continuous items (Bauer & Hussong 2009; Bauer 2017), with the steps of
// Kolbe, Molenaar, Jak & Jorgensen (2024): on the diagram's factors, moderators (continuous or 0/1) may shift each
// item's intercept and loading (DIF) and residual variance, and each factor's mean, variance and the factors'
// correlations (impact). The likelihood is exact (normal items need no integration); the tests are likelihood ratios.

import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import { pnorm } from '../engine/stats';
import { fmt } from '../format';
import type {
  MnlfacFit,
  MnlfacInput,
  MnlfacParameter,
  MnlfacResult,
} from '../rengine/mnlfaContinuous';
import {
  Choice,
  clampNum,
  columnsFingerprint,
  isObj,
  missingColumns,
  names,
  NumField,
  oneOf,
  rawData,
} from './common';
import { chosen, FactorPicker, factorsBlocked } from './invariance';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';

export interface MnlfacOptions {
  constructs: string[];
  moderators: string[];
  procedure: MnlfacInput['procedure'];
  anchors: string[];
  dif: string[];
  adjust: MnlfacInput['adjust'];
  alpha: number;
}

export const MAX_MNLFAC_FACTORS = 4;
export const MAX_MNLFAC_MODERATORS = 4;

export const mnlfacInput = (o: MnlfacOptions, ctx: AnalysisCtx): MnlfacInput => {
  const factors = chosen(o.constructs, ctx);
  const items = new Set(factors.flatMap((f) => f.indicators));
  return {
    factors,
    moderators: o.moderators,
    procedure: o.procedure,
    // (items no longer in the chosen factors are dropped)
    anchors: o.procedure === 'steps' ? o.anchors.filter((x) => items.has(x)) : [],
    dif: o.procedure === 'model' ? o.dif.filter((x) => items.has(x)) : [],
    adjust: o.adjust,
    alpha: o.alpha,
  };
};

/** Ticks for the chosen factors' items. */
function ItemTicks({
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
  hint: string;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <div>
        {items.map((it) => (
          <label key={it} className="check" style={{ display: 'inline-flex', marginRight: 10 }}>
            <input
              type="checkbox"
              checked={value.includes(it)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? items.filter((x) => x === it || value.includes(x))
                    : value.filter((x) => x !== it),
                )
              }
            />
            <span>{it}</span>
          </label>
        ))}
      </div>
      <div className="hint">{hint}</div>
    </div>
  );
}

function MnlfacForm({ options: o, set, ctx, disabled }: OptionsProps<MnlfacOptions>) {
  const d = rawData(ctx);
  if (!d) return <div className="empty-results">Import raw data first.</div>;
  const items = chosen(o.constructs, ctx).flatMap((f) => f.indicators);
  return (
    <fieldset className="card-options" disabled={disabled}>
      <p className="hint" style={{ marginTop: 0 }}>
        Each item’s intercept, loading and residual variance, and each factor’s mean and variance,
        may change with the moderators: differential item functioning (DIF) and impact, for
        continuous moderators as well as groups. Items are treated as continuous (normal); for
        binary items use the binary MNLFA card.
      </p>
      <FactorPicker
        value={o.constructs}
        onChange={(constructs) => set({ ...o, constructs })}
        ctx={ctx}
      />
      <OrderedPicker
        label={`Moderators (1–${MAX_MNLFAC_MODERATORS})`}
        columns={d.names.filter((n) => !items.includes(n) && !d.categories?.[n])}
        value={o.moderators}
        onChange={(moderators) => set({ ...o, moderators })}
      />
      <div className="hint">
        Code groups 0/1 and centre or standardise continuous moderators: the reference person (every
        moderator 0) has factor means 0 and variances 1.
      </div>
      <Choice
        label="Procedure"
        value={o.procedure}
        options={[
          ['steps', 'Find the DIF (Kolbe et al.)'],
          ['model', 'One model'],
        ]}
        onChange={(procedure) => set({ ...o, procedure })}
        hint={
          o.procedure === 'steps'
            ? 'Configural against scalar; each item moderated alone (all-but-one) to choose anchors; each other item tested against the anchors-only model; the final model moderates the items flagged.'
            : 'The model with the DIF items ticked below (their intercepts and loadings moderated); the others are anchors.'
        }
      />
      {o.procedure === 'steps' ? (
        <>
          <ItemTicks
            label="Anchors (none ticked: chosen by the tests)"
            items={items}
            value={o.anchors}
            onChange={(anchors) => set({ ...o, anchors })}
            hint="Items assumed free of DIF. By default the two items per factor with the smallest all-but-one statistics."
          />
          <div className="row2">
            <Choice
              label="Adjust the p-values"
              value={o.adjust}
              options={[
                ['BH', 'Benjamini–Hochberg'],
                ['bonferroni', 'Bonferroni'],
                ['none', 'None'],
              ]}
              onChange={(adjust) => set({ ...o, adjust })}
            />
            <NumField
              id="mnlfac-alpha"
              label="α"
              value={o.alpha}
              lo={0.001}
              hi={0.2}
              step={0.01}
              onChange={(alpha) => set({ ...o, alpha })}
            />
          </div>
        </>
      ) : (
        <ItemTicks
          label="Items with DIF"
          items={items}
          value={o.dif}
          onChange={(dif) => set({ ...o, dif })}
          hint="Leave at least one item per factor unticked: the anchors identify the factor’s mean and variance."
        />
      )}
    </fieldset>
  );
}

/** Two-sided p of a Wald z. */
export const waldP = (est: number, se: number | null) =>
  se === null || !(se > 0) ? null : 2 * (1 - pnorm(Math.abs(est / se)));

const paramRow = (label: string, p: MnlfacParameter | undefined, ...extra: Row): Row =>
  p
    ? [
        c(label),
        ...extra,
        c(p.est),
        c(p.se),
        c(p.se ? p.est / p.se : null),
        pCell(waldP(p.est, p.se)),
      ]
    : [c(label), ...extra, c(null), c(null), c(null), c(null)];

/** The final model's parameters of a kind, by item or factor and moderator. */
export function find(
  r: MnlfacResult,
  kind: MnlfacParameter['kind'],
  key: { item?: string; factor?: string; moderator?: string | null },
): MnlfacParameter | undefined {
  return r.final.parameters.find(
    (p) =>
      p.kind === kind &&
      (key.item === undefined || p.item === key.item) &&
      (key.factor === undefined ||
        (Array.isArray(p.factor) ? p.factor.join(' ↔ ') : p.factor) === key.factor) &&
      (key.moderator === undefined || p.moderator === key.moderator),
  );
}

const fitCells = (f: MnlfacFit | null): Row =>
  f ? [c(f.logLik, '', 3), c(f.npar, '', 0), c(f.aic, '', 2), c(f.bic, '', 2)] : [];

function MnlfacView({ r }: { r: MnlfacResult }) {
  const factorOf = (it: string) => r.factors[r.factorOf[r.items.indexOf(it)] - 1];
  const mods = r.moderators;
  const sig = (p: number) => (p < r.alpha ? 'yes' : '');
  const adjusted = (t: MnlfacResult['anchorsPlusOne'][number]) =>
    r.adjust === 'BH' ? t.BH : r.adjust === 'bonferroni' ? t.bonferroni : t.p;
  const pairs = r.final.parameters
    .filter((p) => p.kind === 'correlation' && p.moderator === null)
    .map((p) => (p.factor as string[]).join(' ↔ '));
  const df = 2 * mods.length;
  return (
    <div className="tables">
      <p className="hint" style={{ marginTop: 0 }}>
        {r.items.length} items on {r.factors.join(', ')}, moderated by {mods.join(', ')}; N = {r.n}{' '}
        (maximum likelihood, missing items left out person by person; R {r.engine.version}).
        {!r.final.converged && ' The final model did NOT converge: read with care.'}
      </p>
      {r.steps && r.omnibus && r.configural && (
        <Table
          title="Step 1: is there DIF at all? Configural against scalar"
          file="mnlfa-omnibus"
          columns={['Model', 'Log-likelihood', 'Parameters', 'AIC', 'BIC', 'χ²', 'df', 'p']}
          rows={[
            [
              c('Configural (every item moderated, no impact)'),
              ...fitCells(r.configural),
              c(r.omnibus.chisq),
              c(r.omnibus.df, '', 0),
              pCell(r.omnibus.p),
            ],
            [
              c('Scalar (no item moderated, impact free)'),
              ...fitCells(r.scalar),
              c(''),
              c(''),
              c(''),
            ],
          ]}
          note="The configural model lets every item’s intercept and loading depend on the moderators but holds the factors’ means and variances fixed; the scalar model does the opposite. A significant χ² says that at least some items function differently."
        />
      )}
      {r.steps && (
        <Table
          title="Step 2: choosing anchors (each item moderated alone)"
          file="mnlfa-all-but-one"
          columns={['Item', 'Factor', 'χ²', 'df', 'p', 'Anchor']}
          rows={r.allButOne.map((t) => [
            c(t.item),
            c(factorOf(t.item)),
            c(t.chisq),
            c(t.df, '', 0),
            pCell(t.p),
            c(r.anchors.includes(t.item) ? 'yes' : ''),
          ])}
          note={`Each item’s intercept and loading moderated (${df} df) against the scalar model, which uses all the other items as anchors. The items with the smallest χ² per factor are the likeliest to be free of DIF: they become the anchors (Woods 2009; Kolbe et al. 2024).`}
        />
      )}
      {r.steps && (
        <Table
          title="Step 3: which items have DIF? (against the anchors-only model)"
          file="mnlfa-anchors-plus-one"
          columns={['Item', 'Factor', 'χ²', 'df', 'p', 'Bonferroni p', 'BH p', 'DIF']}
          rows={r.anchorsPlusOne.map((t) => [
            c(t.item),
            c(factorOf(t.item)),
            c(t.chisq),
            c(t.df, '', 0),
            pCell(t.p),
            pCell(t.bonferroni),
            pCell(t.BH),
            c(sig(adjusted(t))),
          ])}
          note={`The anchors-only model moderates every item but the anchors (${r.anchors.join(', ')}); each item in turn is made invariant, and the loss in fit tested (${df} df). DIF: ${r.adjust === 'none' ? 'p' : `the ${r.adjust === 'BH' ? 'Benjamini–Hochberg' : 'Bonferroni'}-adjusted p`} below ${r.alpha}.`}
        />
      )}
      <div className="stat-cards">
        {(
          [
            ['Log-likelihood', fmt(r.final.logLik, 3)],
            ['Parameters', fmt(r.final.npar, 0)],
            ['AIC', fmt(r.final.aic, 2)],
            ['BIC', fmt(r.final.bic, 2)],
          ] as const
        ).map(([k, v]) => (
          <div className="stat-card" key={k}>
            <div className="k">{k}</div>
            <div className="v">{v}</div>
          </div>
        ))}
      </div>
      <p className="hint">
        Final model: {r.dif.length ? `DIF in ${r.dif.join(', ')}` : 'no item with DIF'}. (Mplus,
        with the moderators among its variables, adds their own normal log-likelihood to these
        figures.)
      </p>
      <Table
        title="Items at the reference (every moderator 0)"
        file="mnlfa-items"
        columns={['Item', 'Factor', 'Intercept', 'SE', 'Loading', 'SE', 'Residual variance', 'SE']}
        rows={r.items.map((it) => {
          const nu = find(r, 'intercept', { item: it, moderator: null });
          const lam = find(r, 'loading', { item: it, moderator: null });
          const th = find(r, 'residual', { item: it, moderator: null });
          return [
            c(it),
            c(factorOf(it)),
            c(nu?.est ?? null),
            c(nu?.se ?? null),
            c(lam?.est ?? null),
            c(lam?.se ?? null),
            c(th?.est ?? null),
            c(th?.se ?? null),
          ];
        })}
        note="Standard errors from the observed information. The residual variance’s SE by the delta method (it is estimated on the log scale)."
      />
      {r.dif.length > 0 && (
        <Table
          title="DIF: how the moderators shift the items"
          file="mnlfa-dif"
          columns={['Item', 'Parameter', 'Moderator', 'Estimate', 'SE', 'z', 'p']}
          rows={r.dif.flatMap((it) =>
            (['intercept', 'loading'] as const).flatMap((kind) =>
              mods.map((m) =>
                paramRow(it, find(r, kind, { item: it, moderator: m }), c(kind), c(m)),
              ),
            ),
          )}
          note="Per unit of the moderator (for a 0/1 moderator: the group coded 1 against 0), at the same factor level: a shift in the intercept is uniform DIF (the item is easier or harder to endorse for everyone), one in the loading non-uniform DIF (the item tells people apart more or less well)."
        />
      )}
      <Table
        title="Residual variances by the moderators"
        file="mnlfa-residuals"
        columns={['Item', 'Moderator', 'Log ratio', 'SE', 'z', 'p']}
        rows={r.items.flatMap((it) =>
          mods.map((m) => paramRow(it, find(r, 'residual', { item: it, moderator: m }), c(m))),
        )}
        note="The residual variance is multiplied by exp(estimate) per unit of the moderator, as Kolbe et al. moderate every item’s residual variance."
      />
      <Table
        title="Impact: the factors’ means and variances by the moderators"
        file="mnlfa-impact"
        columns={[
          'Factor',
          'Moderator',
          'Mean shift',
          'SE',
          'p',
          'Log variance ratio',
          'SE',
          'p',
          'Variance ratio',
        ]}
        rows={r.factors.flatMap((f) =>
          mods.map((m): Row => {
            const a = find(r, 'mean', { factor: f, moderator: m });
            const b = find(r, 'variance', { factor: f, moderator: m });
            return [
              c(f),
              c(m),
              c(a?.est ?? null),
              c(a?.se ?? null),
              pCell(a ? waldP(a.est, a.se) : null),
              c(b?.est ?? null),
              c(b?.se ?? null),
              pCell(b ? waldP(b.est, b.se) : null),
              c(b ? Math.exp(b.est) : null),
            ];
          }),
        )}
        note="True differences in the factors, after the DIF is accounted for: the mean’s change per unit of the moderator (in SDs of the reference person’s factor), and the variance’s multiplication by the variance ratio."
      />
      {pairs.length > 0 && (
        <Table
          title="Factor correlations by the moderators"
          file="mnlfa-correlations"
          columns={['Factors', 'Term', 'Estimate (Fisher z)', 'SE', 'z', 'p']}
          rows={pairs.flatMap((pr) => [
            paramRow(pr, find(r, 'correlation', { factor: pr, moderator: null }), c('reference')),
            ...mods.map((m) =>
              paramRow(pr, find(r, 'correlation', { factor: pr, moderator: m }), c(m)),
            ),
          ])}
          note={`The correlation is tanh(reference + Σ effect × moderator): ${pairs
            .map((pr) => {
              const p = find(r, 'correlation', { factor: pr, moderator: null });
              return p ? `${pr} ${Math.tanh(p.est).toFixed(3)} for the reference person` : '';
            })
            .join('; ')}.`}
        />
      )}
    </div>
  );
}

function mnlfacBlocked(o: MnlfacOptions, ctx: AnalysisCtx): string | null {
  const fs = chosen(o.constructs, ctx);
  const b = factorsBlocked(fs, o.constructs, ctx, 'MNLFA');
  if (b) return b;
  if (fs.length > MAX_MNLFAC_FACTORS) return `Choose at most ${MAX_MNLFAC_FACTORS} factors.`;
  if (!o.moderators.length) return 'Choose at least one moderator.';
  if (o.moderators.length > MAX_MNLFAC_MODERATORS)
    return `Choose at most ${MAX_MNLFAC_MODERATORS} moderators.`;
  const items = fs.flatMap((f) => f.indicators);
  const both = o.moderators.find((m) => items.includes(m));
  if (both) return `${both} is an item of the factors: it cannot also be a moderator.`;
  const missing = missingColumns(ctx, [...items, ...o.moderators], 'MNLFA');
  if (missing) return missing;
  const i = mnlfacInput(o, ctx);
  const without = (set: string[]) => fs.find((f) => f.indicators.every((x) => set.includes(x)));
  if (o.procedure === 'model') {
    const f = without(i.dif);
    if (f) return `Leave at least one item of ${f.name} without DIF: it anchors the factor.`;
  } else if (i.anchors.length) {
    const f = fs.find((x) => !x.indicators.some((it) => i.anchors.includes(it)));
    if (f) return `Tick at least one anchor of ${f.name}, or none at all (chosen by the tests).`;
    const g = fs.find((x) => x.indicators.every((it) => i.anchors.includes(it)));
    if (g) return `Every item of ${g.name} is an anchor: leave some to test.`;
  }
  return null;
}

export const mnlfacAnalysis: AnalysisType<MnlfacOptions, MnlfacResult> = {
  id: 'mnlfacont',
  title: 'MNLFA, continuous items',
  sub: 'DIF and impact by continuous or group moderators, with anchor selection (Kolbe et al. 2024)',
  group: 'Measurement',
  defaults: () => ({
    constructs: [],
    moderators: [],
    procedure: 'steps',
    anchors: [],
    dif: [],
    adjust: 'BH',
    alpha: 0.05,
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          constructs: names(raw.constructs),
          moderators: names(raw.moderators),
          procedure: oneOf(raw.procedure, ['steps', 'model'] as const, 'steps'),
          anchors: names(raw.anchors),
          dif: names(raw.dif),
          adjust: oneOf(raw.adjust, ['BH', 'bonferroni', 'none'] as const, 'BH'),
          alpha: clampNum(raw.alpha, 0.001, 0.2, 0.05),
        }
      : null,
  Options: MnlfacForm,
  View: ({ result }) => <MnlfacView r={result} />,
  blocked: mnlfacBlocked,
  fingerprint: (o, ctx) => {
    const i = mnlfacInput(o, ctx);
    return columnsFingerprint(
      ctx,
      [...i.factors.flatMap((f) => f.indicators), ...i.moderators],
      [JSON.stringify(i)],
    );
  },
  run: async (o, ctx) =>
    (await import('../rengine/mnlfaContinuous')).mnlfacR(rawData(ctx)!, mnlfacInput(o, ctx)),
  script: async (o, ctx) =>
    (await import('../rengine/mnlfaContinuous')).mnlfacScriptR(rawData(ctx)!, mnlfacInput(o, ctx)),
  summary: (o) =>
    `${o.constructs.length ? o.constructs.join(', ') : 'all factors'} · by ${o.moderators.join(', ') || '…'}`,
};
