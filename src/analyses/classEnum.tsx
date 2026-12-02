// Class enumeration Monte Carlo (engine/classEnum.ts, rengine/R/mixmc.R; Nylund, Asparouhov & Muthén 2007): samples
// from a latent class population, latent class models with a range of numbers of classes fitted to each, and how
// often each information criterion and likelihood ratio test picks each number of classes. No data are needed.

import { c, Table, type Row } from '../components/results/Table';
import {
  classEnumError,
  fittedClasses,
  IC_KEYS,
  IC_LABEL,
  parseClassEnum,
  summariseClassEnum,
  TEST_KEYS,
  TEST_LABEL,
  trueClasses,
  type ClassEnumDesign,
  type GrowthClass,
  CLASS_ENUM_DEFAULTS,
  type ClassEnumSummary,
} from '../engine/classEnum';
import { classEnumScriptR, runClassEnum } from '../rengine/classEnum';
import { fingerprint } from './codec';
import { Choice, Hint, NumField } from './common';
import type { AnalysisType, OptionsProps } from './types';

export type ClassEnumOptions = ClassEnumDesign;
export { CLASS_ENUM_DEFAULTS, NYLUND_8_ITEMS } from '../engine/classEnum';

export interface ClassEnumResult {
  design: ClassEnumDesign;
  summaries: ClassEnumSummary[];
}

/** The item rows as text: one line per item, its value in each class. */
const itemsText = (items: number[][]) => items.map((r) => r.join(' ')).join('\n');
const parseRows = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(/[\s,;]+/).map(Number));
const parseList = (text: string) =>
  text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(Number);

/** Growth classes as text: one line per class, intercept and slope means, Var(i) Cov(i, s) Var(s), residual variances. */
const growthText = (g: GrowthClass[]) =>
  g.map((c) => [...c.alpha, ...c.psi, ...c.theta].join(' ')).join('\n');
const parseGrowth = (text: string): GrowthClass[] =>
  parseRows(text).map((r) => ({
    alpha: [r[0], r[1]],
    psi: [r[2], r[3], r[4]],
    theta: r.slice(5),
  }));

const ACROSS = [
  ['invariant', 'Equal across classes'],
  ['varying', 'By class'],
] as const;

function ClassEnumForm({ options: o, set, disabled }: OptionsProps<ClassEnumOptions>) {
  const error = classEnumError(o);
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Hint>
        How many classes does each criterion pick? Samples from a mixture population, fitted with a
        range of numbers of classes (Nylund, Asparouhov &amp; Muthén 2007; Bauer &amp; Curran 2003).
      </Hint>
      <Choice
        label="Model"
        value={o.model}
        onChange={(model) => set({ ...o, model })}
        options={[
          ['lca', 'Latent classes'],
          ['growth', 'Growth mixture'],
          ['factor', 'Factor mixture'],
        ]}
      />
      {o.model === 'lca' && (
        <Choice
          label="Items"
          value={o.scale}
          onChange={(scale) => set({ ...o, scale })}
          options={[
            ['binary', 'Binary (probabilities)'],
            ['continuous', 'Continuous (means)'],
          ]}
        />
      )}
      <div className="field">
        <label htmlFor="ce-shares">Class shares</label>
        <input
          id="ce-shares"
          className="input"
          defaultValue={o.shares.join(' ')}
          onBlur={(e) => set({ ...o, shares: parseList(e.target.value) })}
        />
      </div>
      {o.model !== 'growth' && (
        <div className="field">
          <label htmlFor="ce-items">
            {o.model === 'factor'
              ? 'Item probabilities at a factor score of 0 (one line per item, one value per class)'
              : o.scale === 'binary'
                ? 'Item probabilities (one line per item, one value per class)'
                : 'Item means (one line per item, one value per class)'}
          </label>
          <textarea
            id="ce-items"
            className="input"
            rows={Math.min(12, o.items.length + 1)}
            defaultValue={itemsText(o.items)}
            onBlur={(e) => {
              const items = parseRows(e.target.value);
              set({
                ...o,
                items,
                variances: items.map((_, j) => o.variances[j] ?? 1),
                loadings: items.map((_, j) => o.loadings[j] ?? 1),
              });
            }}
          />
        </div>
      )}
      {o.model === 'lca' && o.scale === 'continuous' && (
        <div className="field">
          <label htmlFor="ce-var">Item variances (the same in every class)</label>
          <input
            id="ce-var"
            className="input"
            defaultValue={o.variances.join(' ')}
            onBlur={(e) => set({ ...o, variances: parseList(e.target.value) })}
          />
        </div>
      )}
      {o.model === 'factor' && (
        <div className="row2">
          <div className="field">
            <label htmlFor="ce-load">Loadings (logit metric, the same in every class)</label>
            <input
              id="ce-load"
              className="input"
              defaultValue={o.loadings.join(' ')}
              onBlur={(e) => set({ ...o, loadings: parseList(e.target.value) })}
            />
          </div>
          <NumField
            id="ce-fv"
            label="Factor variance"
            value={o.factorVariance}
            lo={0.001}
            hi={100}
            onChange={(factorVariance) => set({ ...o, factorVariance })}
          />
        </div>
      )}
      {o.model === 'growth' && (
        <>
          <div className="field">
            <label htmlFor="ce-times">Time scores</label>
            <input
              id="ce-times"
              className="input"
              defaultValue={o.times.join(' ')}
              onBlur={(e) => set({ ...o, times: parseList(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="ce-growth">
              Classes (one line each: intercept and slope means, Var(i), Cov(i, s), Var(s), residual
              variance at each time)
            </label>
            <textarea
              id="ce-growth"
              className="input"
              rows={Math.min(8, o.growth.length + 1)}
              defaultValue={growthText(o.growth)}
              onBlur={(e) => set({ ...o, growth: parseGrowth(e.target.value) })}
            />
          </div>
          <div className="row2">
            <NumField
              id="ce-skew"
              label="Skew of the repeated measures"
              value={o.skew}
              lo={-3}
              hi={3}
              onChange={(skew) => set({ ...o, skew })}
            />
            <NumField
              id="ce-kurt"
              label="Excess kurtosis"
              value={o.kurtosis}
              lo={-2}
              hi={30}
              onChange={(kurtosis) => set({ ...o, kurtosis })}
            />
          </div>
          <Choice
            label="Fitted: growth factor variances"
            value={o.psiVar}
            onChange={(psiVar) => set({ ...o, psiVar })}
            options={ACROSS}
          />
          <Choice
            label="Fitted: growth factor covariance"
            value={o.psiCov}
            onChange={(psiCov) => set({ ...o, psiCov })}
            options={ACROSS}
          />
          <Choice
            label="Fitted: residual variances"
            value={o.thetaAcross}
            onChange={(thetaAcross) => set({ ...o, thetaAcross })}
            options={ACROSS}
          />
          <Choice
            label="Fitted variances"
            value={o.nonnegative ? 'positive' : 'free'}
            onChange={(v) => set({ ...o, nonnegative: v === 'positive' })}
            options={[
              ['free', 'Free (improper solutions possible)'],
              ['positive', 'Kept positive'],
            ]}
            hint="Kept positive, as an EM algorithm keeps them (Mplus 4, Nylund et al.); free, any values that keep each class’s covariance matrix positive definite (Mplus 2, Bauer & Curran’s improper solutions)."
          />
        </>
      )}
      <div className="field">
        <label htmlFor="ce-n">Sample sizes</label>
        <input
          id="ce-n"
          className="input"
          defaultValue={o.sampleSizes.join(', ')}
          onBlur={(e) =>
            set({
              ...o,
              sampleSizes: [...new Set(parseList(e.target.value).map(Math.round))]
                .filter((n) => n >= 20 && n <= 100000)
                .sort((a, b) => a - b),
            })
          }
        />
      </div>
      <div className="row2">
        <NumField
          id="ce-from"
          label="Classes from"
          value={o.from}
          lo={1}
          hi={9}
          int
          onChange={(from) => set({ ...o, from })}
        />
        <NumField
          id="ce-to"
          label="to"
          value={o.to}
          lo={2}
          hi={10}
          int
          onChange={(to) => set({ ...o, to })}
        />
      </div>
      <div className="row2">
        <NumField
          id="ce-starts"
          label="Random starts"
          value={o.starts}
          lo={1}
          hi={1000}
          int
          onChange={(starts) => set({ ...o, starts })}
        />
        <NumField
          id="ce-final"
          label="Final-stage starts"
          value={o.final}
          lo={1}
          hi={1000}
          int
          onChange={(final) => set({ ...o, final })}
        />
      </div>
      <div className="row2">
        <NumField
          id="ce-reps"
          label="Replications"
          value={o.replications}
          lo={1}
          hi={5000}
          int
          onChange={(replications) => set({ ...o, replications })}
        />
        <NumField
          id="ce-seed"
          label="Seed"
          value={o.seed}
          lo={0}
          hi={2 ** 31 - 1}
          int
          onChange={(seed) => set({ ...o, seed })}
        />
      </div>
      <Choice
        label="Bootstrap likelihood ratio test"
        value={o.blrt ? 'on' : 'off'}
        onChange={(v) => set({ ...o, blrt: v === 'on' })}
        options={[
          ['on', 'On'],
          ['off', 'Off (faster)'],
        ]}
        hint="Mplus's TECH14: bootstrap samples from the fitted model with one class fewer, as many as its sequential stopping rule needs."
      />
      <Choice
        label="A model that does not converge"
        value={o.nonconverged}
        onChange={(nonconverged) => set({ ...o, nonconverged })}
        options={[
          ['drop', 'Leave the replication out'],
          ['fewer', 'Counts for one class fewer'],
        ]}
      />
      <Choice
        label="Improper solutions (negative variances)"
        value={o.improper}
        onChange={(improper) => set({ ...o, improper })}
        options={[
          ['keep', 'Keep'],
          ['drop', 'Leave the replication out'],
        ]}
      />
      {error && <p className="hint warn">{error}</p>}
    </fieldset>
  );
}

const pct = (v: number, truth: boolean) =>
  c(Number.isFinite(v) ? Math.round(100 * v) : '–', truth ? 'good' : '', 0);

function ClassEnumView({ result: r }: { result: ClassEnumResult }) {
  const d = r.design;
  const K = trueClasses(d);
  const compared = fittedClasses(d).filter((k) => k >= d.from);
  const firstTested = Math.max(2, d.from);
  const picked = Array.from({ length: d.to - firstTested + 2 }, (_, i) => firstTested - 1 + i);
  const tests = TEST_KEYS.filter((t) => r.summaries.some((s) => s.pick[t]));
  return (
    <div className="tables">
      <Table
        title="Lowest information criterion (% of replications)"
        file="class-enumeration-ic"
        columns={['N', 'Criterion', ...compared.map((k) => `${k} classes`)]}
        rows={r.summaries.flatMap((s) =>
          IC_KEYS.map(
            (key): Row => [
              c(s.n, undefined, 0),
              c(IC_LABEL[key]),
              ...s.ic[key].map((v, i) => pct(v, compared[i] === K)),
            ],
          ),
        )}
        note={`Nylund, Asparouhov & Muthén (2007), Table 7; Bauer & Curran (2003), Tables 2 and 3. The population has ${K} ${K === 1 ? 'class' : 'classes'} (highlighted). AIC = −2 log L + 2p; CAIC = −2 log L + p (ln N + 1); BIC = −2 log L + p ln N; adjusted BIC: N replaced by (N + 2) / 24; with EN = −Σ τ ln τ over the posterior class probabilities, NEC = EN / (log L − log L₁) (1 for one class), CLC = −2 log L + 2 EN, ICL-BIC = BIC + 2 EN. Replications left out (${d.nonconverged === 'drop' ? 'a model did not converge' : 'models that did not converge count for one class fewer'}${d.improper === 'drop' ? ', or had an improper solution' : ''}): ${r.summaries.map((s) => `N = ${s.n}: ${s.reps - s.used}`).join(', ')}.`}
      />
      <Table
        title="Classes selected by the first non-significant test (% of replications)"
        file="class-enumeration-tests"
        columns={['N', 'Test', ...picked.map((k) => `${k}`)]}
        rows={r.summaries.flatMap((s) =>
          tests.map(
            (key): Row => [
              c(s.n, undefined, 0),
              c(TEST_LABEL[key]),
              ...picked.map((k, i) => pct(s.pick[key]?.[i] ?? NaN, k === K)),
            ],
          ),
        )}
        note="Nylund et al.’s Table 8: each test compares k − 1 classes with k, from the smallest model up; the first p > .05 selects k − 1. Naive χ²: the likelihood ratio against χ² with the difference in parameters as df, which does not hold for mixtures. VLMR: the Vuong-Lo-Mendell-Rubin test, its weighted χ² distribution with Mplus’s robust covariance matrices (TECH11; Vermunt 2024) or Vuong’s (1989) own; adjusted LMR: the likelihood ratio divided by 1 + 1 / ((p₁ − p₀) ln N) (Lo, Mendell & Rubin 2001). BLRT: Mplus’s TECH14 with its sequential stopping rule (Nylund et al., Appendix)."
      />
      <Table
        title={`Rejection rates at α = .05: Type I error (${K} vs ${K + 1} classes) and power (${K - 1} vs ${K})`}
        file="class-enumeration-rates"
        columns={['N', 'Test', 'Type I error', 'Power']}
        rows={r.summaries.flatMap((s) =>
          tests.map(
            (key): Row => [
              c(s.n, undefined, 0),
              c(TEST_LABEL[key]),
              c(s.typeI[key] ?? '–', (s.typeI[key] ?? 0) > 0.075 ? 'warn' : '', 3),
              c(s.power[key] ?? '–', undefined, 3),
            ],
          ),
        )}
        note="Nylund et al.’s Tables 5 and 6. A Type I error rate well above .05 means the test too often adds a class the population does not have."
      />
      <Table
        title="Convergence and proper solutions (% of replications)"
        file="class-enumeration-convergence"
        columns={['N', '', ...fittedClasses(d).map((k) => `${k} classes`)]}
        rows={r.summaries.flatMap((s): Row[] => [
          [c(s.n, undefined, 0), c('Converged'), ...s.converged.map((v) => pct(v, false))],
          [c(s.n, undefined, 0), c('Proper (of those)'), ...s.proper.map((v) => pct(v, false))],
        ])}
        note="Bauer & Curran (2003), Table 1. A solution is improper when a variance is negative or the growth factors’ correlation is beyond ±1 (only growth mixtures have such parameters)."
      />
      <Table
        title="Mean relative entropy"
        file="class-enumeration-entropy"
        columns={['N', ...fittedClasses(d).map((k) => `${k} classes`)]}
        rows={r.summaries.map(
          (s): Row => [
            c(s.n, undefined, 0),
            ...s.entropy.map((v) => c(Number.isFinite(v) ? v : '–', undefined, 3)),
          ],
        )}
        note="1 − Σ −p log p / (N ln K) over the posterior class probabilities (Mplus’s entropy)."
      />
    </div>
  );
}

const populationLabel = (o: ClassEnumOptions) =>
  o.model === 'growth'
    ? `growth over ${o.times.length} times`
    : `${o.items.length} ${o.model === 'factor' ? 'binary items, one factor' : `${o.scale} items`}`;

export const classEnumAnalysis: AnalysisType<ClassEnumOptions, ClassEnumResult> = {
  id: 'classenum',
  title: 'Class enumeration Monte Carlo',
  sub: 'how often AIC, BIC, the LMR test and the BLRT find the right number of classes (Nylund et al. 2007)',
  group: 'Measurement',
  defaults: () => CLASS_ENUM_DEFAULTS,
  parseOptions: parseClassEnum,
  Options: ClassEnumForm,
  View: ClassEnumView,
  blocked: (o) => classEnumError(o),
  fingerprint: (o) => fingerprint([JSON.stringify(o)]),
  run: async (o, _ctx, progress) => {
    const reps = await runClassEnum(o, progress);
    return {
      design: o,
      summaries: o.sampleSizes.map((n) => summariseClassEnum(o, n, reps.get(n) ?? [])),
    };
  },
  script: (o) => classEnumScriptR(o),
  summary: (o) =>
    `${o.shares.length} ${o.shares.length === 1 ? 'class' : 'classes'}, ${populationLabel(o)} · ${o.from}–${o.to} classes fitted · N ${o.sampleSizes.join(', ')} · ${o.replications} replications${o.blrt ? ' · BLRT' : ''}`,
};
