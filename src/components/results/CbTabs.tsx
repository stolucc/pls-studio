import type { CbEstimate, CbResult } from '../../engine/cbsem';
import type { BootstrapResult } from '../../engine/types';
import { fmt, fmtP, pIs } from '../../format';
import { useState } from 'react';
import { johnsonNeyman } from '../../engine/jn';
import { chisqQuantile, normalP, pnorm } from '../../engine/stats';
import { mcIndirect, type McIndirect } from '../../engine/mcci';
import { mediationPairs } from '../../reporting/mediation';
import { MediationNeedsBoot, MediationReport, totalOf, typeCell } from './MediationPanel';
import { JohnsonNeymanPlot } from '../JohnsonNeymanPlot';
import { BootstrapTab } from './PlsTabs';
import {
  FIT_RULES,
  RELIABILITY_RULES,
  verdictDigits,
  type ThresholdRule,
} from '../../reporting/thresholds';
import {
  aveCell,
  bootCells,
  bootCols,
  c,
  htmtCellDigits,
  htmtCls,
  loadingCell,
  mostlyNegative,
  matrixRows,
  pCell,
  Table,
  type Cell,
  type Row,
} from './Table';
import { runInvariance } from '../../runner';
import { useFreshResults, useStore } from '../../store';
import { LiveOnly, useFrozenResult } from './frozen';
import { RScriptButton } from './RScriptButton';
import { InvarianceTable } from './InvarianceTable';
import type { DfiForFit } from '../../analyses/dfiFit';
import { dfiFitSlot } from './dfiSlot';
import { FitGuide, openComparisonCard } from './FitGuide';
import { MisfitPanel } from './MisfitPanel';
import { AdmissibilityPanel, WarningList } from './Admissibility';
import { FitHelpTip, withFitHelp } from './FitHelpTip';
import { CbNegativeLoadings } from './NegativeLoadingNote';
import { CORRELATION_HEAT, HTMT_HEAT, RESIDUAL_HEAT, STANDARDISED_LOADING_HEAT } from './heatmap';
import { CB_FIT_ROWS } from '../../reporting/fitHelp';
import { MI_SIGNIFICANT, miAtLeast, miMinimum } from '../../reporting/modindices';

export const CB_TABS = [
  { id: 'fit', label: 'Model fit' },
  { id: 'paths', label: 'Regressions' },
  { id: 'loadings', label: 'Loadings' },
  { id: 'variances', label: 'Variances & covariances' },
  { id: 'effects', label: 'Indirect & total effects' },
  { id: 'defined', label: 'Defined & Wald tests' },
  { id: 'moderation', label: 'Moderation' },
  { id: 'reliability', label: 'Reliability' },
  { id: 'discriminant', label: 'Discriminant validity' },
  { id: 'residuals', label: 'Residuals' },
  { id: 'modindices', label: 'Modification indices' },
  { id: 'invariance', label: 'Measurement invariance' },
  { id: 'bootstrap', label: 'Bootstrapping' },
] as const;
export type CbTabId = (typeof CB_TABS)[number]['id'];

const estRow = (e: CbEstimate, label: string): Row => [
  c(label),
  c(e.est),
  c(e.se),
  c(e.z),
  pCell(e.p),
  c(e.std),
];

/** A fit index with enough decimals not to read as its cutoff on the other side (a CFI of 0.9496 is not "0.950"). */
const fitText = (v: number, rules: readonly ThresholdRule[]) => fmt(v, verdictDigits(v, 3, rules));
/** The standard-error column, by how lavaan computed them (seType) or, for the built-in engine, by the estimator. */
export function seLabel(cb: Pick<CbResult, 'estimator' | 'seType'>): string {
  const t = cb.seType;
  if (t?.startsWith('robust.cluster')) return 'Cluster-robust SE';
  if (t === 'bootstrap') return 'Bootstrap SE';
  if (
    t === 'robust.huber.white' ||
    t === 'robust.sem' ||
    t === 'robust.mlr' ||
    t === 'robust.mlm' ||
    t === 'robust'
  )
    return 'Robust SE';
  if (t === 'standard' || t === 'default') return 'Std. error';
  const robustEstimator = ['MLM', 'MLMV', 'MLR', 'RML'].includes(cb.estimator);
  return robustEstimator ? 'Robust SE' : 'Std. error';
}
const estCols = (cb: CbResult) => ['Estimate', seLabel(cb), 'z', 'p', 'Standardised'];

/** Robust ML (rsem): the cases it down-weights most. */
function CaseWeights({ w }: { w: NonNullable<CbResult['caseWeights']> }) {
  const low = w.rows
    .map((row, i) => ({ row, w: w.weights[i] }))
    .filter((x) => x.w < 1)
    .sort((a, b) => a.w - b.w);
  const weightCls = (weight: number) => {
    if (weight < 0.5) return 'bad';
    if (weight < 0.8) return 'warn';
    return '';
  };
  const cut = low.length > 20 ? ' The 20 lowest are shown.' : '';
  return (
    <Table
      title={`Down-weighted cases: ${low.length} of ${w.rows.length}`}
      file="cb-case-weights"
      columns={['Row', 'Weight']}
      rows={low.slice(0, 20).map((x) => [c(x.row, undefined, 0), c(x.w, weightCls(x.w))])}
      note={`Huber-type case weights (rsem, varphi = 0.1): 1 = full weight; the lower, the more atypical the case.${cut}`}
    />
  );
}

function Fit({ cb }: { cb: CbResult }) {
  const dfi = dfiFitSlot.use();
  return (
    <>
      <FitBody cb={cb} dfi={dfi} />
      <LiveOnly>
        <MisfitPanel cb={cb} />
      </LiveOnly>
    </>
  );
}

/** The Dynamic fit cutoffs of a current run (analyses/dfiFit) as a column of the fit table, for the indices the run covers. */
function dfiCol(dfi: DfiForFit | null, index: 'χ²' | 'CFI' | 'RMSEA' | 'SRMR') {
  if (!dfi) return [];
  const cell = dfiFitSlot.cell(dfi, index);
  if (!cell) return [c(null)];
  let verdictCls: string | undefined;
  if (cell.ok === true) verdictCls = 'good';
  else if (cell.ok === false) verdictCls = 'bad';
  return [{ ...c(`${cell.text} — ${cell.verdict}`, verdictCls), bold: cell.ok !== null }];
}

/** Each group's contribution to the χ² (several groups): the standard and, with a robust estimator, the scaled one. */
function groupChisqRows(cb: CbResult): Row[] {
  const g = cb.groups;
  if (!g?.chisq || g.levels) return [];
  return g.labels.map((label, k) => [
    { ...c(`χ² contribution, ${label}`), tip: <FitHelpTip id="groupChisq" /> },
    c(g.chisq!.standard[k] ?? null),
    c(g.chisq!.scaled?.[k] ?? null),
  ]);
}

/**
 * Bentler and Bonett's NFI, Bollen's RFI (ρ1) and IFI (Δ2), from the (unscaled) χ² and the baseline's
 * (Bollen 1989, pp. 270–275), and James, Mulaik and Brett's parsimony NFI = (df / df_baseline) · NFI, as LISREL prints
 * it (Mulaik et al. 1989). None without a baseline χ² or with zero df.
 */
export function incrementalIndices(f: {
  chisq: number;
  df: number;
  baselineChisq: number;
  baselineDf: number;
}): { nfi: number; rfi: number; ifi: number; pnfi: number } | null {
  const { chisq, df, baselineChisq: cb, baselineDf: db } = f;
  if (!(cb > 0) || !(db > 0) || !(df > 0) || !Number.isFinite(chisq)) return null;
  return {
    nfi: (cb - chisq) / cb,
    rfi: (cb / db - chisq / df) / (cb / db),
    ifi: (cb - chisq) / (cb - df),
    pnfi: (df / db) * ((cb - chisq) / cb),
  };
}

/**
 * Hoelter's critical N: the sample size at which the χ² shown would just reach significance at α,
 * (N − 1) χ²_crit(df) / χ² + 1 (Hoelter 1983; Bollen 1989, p. 277, with LISREL's χ² = (N − 1) F).
 * Undefined without degrees of freedom or with a χ² of 0.
 */
export function hoelterCn(chisq: number, df: number, n: number, alpha: number): number | undefined {
  if (!(df > 0) || !(chisq > 0) || !Number.isFinite(chisq)) return undefined;
  return ((n - 1) * chisqQuantile(1 - alpha, df)) / chisq + 1;
}

function hoelterRows(f: CbResult['fit'], n: number): Row[] {
  const rows: Row[] = [];
  for (const alpha of [0.05, 0.01]) {
    const cn = hoelterCn(f.chisq, f.df, n, alpha);
    if (cn !== undefined)
      rows.push([c(`Hoelter’s CN (α = ${String(alpha).slice(1)})`), c(cn.toFixed(1)), c(null)]);
  }
  return rows;
}

function incrementalRows(f: CbResult['fit']): Row[] {
  const idx = incrementalIndices(f);
  if (!idx) return [];
  return [
    [c('NFI'), c(idx.nfi), c(null)],
    [c('RFI'), c(idx.rfi), c(null)],
    [c('IFI'), c(idx.ifi), c(null)],
    [c('PNFI'), c(idx.pnfi), c(null)],
  ];
}

export function FitBody({ cb, dfi }: { cb: CbResult; dfi: DfiForFit | null }) {
  const f = cb.fit;
  const card = (k: string, v: string, cls?: string) => (
    <div className="stat-card">
      <div className="k">{k}</div>
      <div className="v" style={cls ? { color: `var(--${cls})` } : undefined}>
        {v}
      </div>
    </div>
  );
  const ok = (good: boolean) => (good ? 'good' : 'warn');
  const robust = f.chisqScaled !== undefined;
  // Robust ML (rsem) rescales χ² (TRML) but has no robust CFI / TLI / RMSEA: those are ML's on the robust moments.
  const robustIdx = robust && f.cfiRobust !== undefined;
  const pv = robust ? f.pvalueScaled : f.pvalue;
  const cfi = robustIdx ? f.cfiRobust! : f.cfi;
  const tli = robustIdx ? f.tliRobust! : f.tli;
  const rmsea = robustIdx ? f.rmseaRobust! : f.rmsea;
  const rml = cb.estimator === 'RML';
  let chisqLabel = 'χ²';
  if (rml) chisqLabel = 'χ² (TRML)';
  else if (robust) chisqLabel = 'χ² (scaled)';
  const ml = cb.estimator !== 'GLS' && cb.estimator !== 'ULS' && cb.estimator !== 'WLS';
  const rows: Row[] = [
    [c('Estimator'), c(cb.estimator), c(null)],
    [c('Observations'), c(String(cb.n)), c(null)],
    ...(cb.imputations
      ? [[c('Imputed data sets'), c(String(cb.imputations)), c('pooled (Rubin)')]]
      : []),
    [c('Free parameters'), c(String(f.npar)), c(null)],
    [c('Iterations'), c(String(cb.iterations)), c(null)],
    [c('χ²'), c(f.chisq), c(f.chisqScaled ?? null), ...dfiCol(dfi, 'χ²')],
    [c('df'), c(String(f.df)), c(f.dfScaled !== undefined ? String(f.dfScaled) : null)],
    [c('p'), c(Number.isNaN(f.pvalue) ? null : f.pvalue, '', 4), c(f.pvalueScaled ?? null, '', 4)],
    [c('Scaling factor'), c(null), c(f.scalingFactor ?? null)],
    ...groupChisqRows(cb),
    ...(f.shiftParameter !== undefined
      ? [[c('Shift parameter'), c(null), c(f.shiftParameter)]]
      : []),
    [c('χ² (baseline)'), c(f.baselineChisq), c(f.baselineChisqScaled ?? null)],
    [c('df (baseline)'), c(String(f.baselineDf)), c(null)],
    [c('CFI'), c(f.cfi), c(f.cfiRobust ?? null), ...dfiCol(dfi, 'CFI')],
    [c('TLI'), c(f.tli), c(f.tliRobust ?? null)],
    ...incrementalRows(f),
    [c('RMSEA'), c(f.rmsea), c(f.rmseaRobust ?? null), ...dfiCol(dfi, 'RMSEA')],
    [c('RMSEA 90% CI'), c(`[${fmt(f.rmseaLow)}, ${fmt(f.rmseaHigh)}]`), c(null)],
    [c('p (RMSEA ≤ .05)'), c(f.rmseaP), c(null)],
    ...(robustIdx
      ? [
          [c('CFI / TLI (scaled)'), c(null), c(`${fmt(f.cfiScaled)} / ${fmt(f.tliScaled)}`)],
          [c('RMSEA (scaled)'), c(null), c(f.rmseaScaled ?? null)],
          ...(f.rmseaScaledLow !== undefined && Number.isFinite(f.rmseaScaledLow)
            ? [
                [
                  c('RMSEA 90% CI (scaled)'),
                  c(null),
                  c(`[${fmt(f.rmseaScaledLow)}, ${fmt(f.rmseaScaledHigh)}]`),
                ],
                [c('p (RMSEA ≤ .05, scaled)'), c(null), c(f.rmseaScaledP ?? null)],
              ]
            : []),
        ]
      : []),
    [c('SRMR'), c(f.srmr), c(null), ...dfiCol(dfi, 'SRMR')],
    ...(f.srmrNoMean !== undefined && Number.isFinite(f.srmrNoMean)
      ? [[c('SRMR (covariances only)'), c(f.srmrNoMean), c(null)]]
      : []),
    ...(f.rlsChisq !== undefined && Number.isFinite(f.rlsChisq)
      ? [
          [c('χ² (normal-theory RLS; EQS)'), c(f.rlsChisq), c(null)],
          [c('p (RLS χ²)'), c(f.rlsP ?? null), c(null)],
        ]
      : []),
    ...(f.tsResChisq !== undefined && Number.isFinite(f.tsResChisq)
      ? [
          [c('χ² (residual-based, two-stage)'), c(f.tsResChisq), c(null)],
          [c('p (residual-based χ²)'), c(f.tsResP ?? null), c(null)],
        ]
      : []),
    ...(f.rmr !== undefined && Number.isFinite(f.rmr) ? [[c('RMR'), c(f.rmr), c(null)]] : []),
    ...(f.gfi !== undefined && Number.isFinite(f.gfi) ? [[c('GFI'), c(f.gfi), c(null)]] : []),
    ...(f.agfi !== undefined && Number.isFinite(f.agfi) ? [[c('AGFI'), c(f.agfi), c(null)]] : []),
    ...hoelterRows(f, cb.n),
    ...(f.amos
      ? [
          [c('CMIN (Amos: χ² on N − G)'), c(f.amos.chisq), c(null)],
          [c('p (CMIN)'), c(f.amos.pvalue), c(null)],
          [c('CMIN / DF'), c(f.amos.ratio), c(null)],
          [
            c('NCP (Amos)'),
            c(`${fmt(f.amos.ncp)} [${fmt(f.amos.ncpLow)}, ${fmt(f.amos.ncpHigh)}]`),
            c(null),
          ],
          [
            c('F0 (Amos)'),
            c(`${fmt(f.amos.f0)} [${fmt(f.amos.f0Low)}, ${fmt(f.amos.f0High)}]`),
            c(null),
          ],
          [c('RMSEA (Amos)'), c(f.amos.rmsea), c(null)],
          [
            c('RMSEA 90% CI (Amos)'),
            c(`[${fmt(f.amos.rmseaLow)}, ${fmt(f.amos.rmseaHigh)}]`),
            c(null),
          ],
          [c('PCLOSE (Amos)'), c(f.amos.pclose), c(null)],
          [c('CFI / TLI (Amos)'), c(`${fmt(f.amos.cfi)} / ${fmt(f.amos.tli)}`), c(null)],
          [c('AIC (Amos)'), c(f.amos.aic, '', 3), c(null)],
        ]
      : []),
    ...(f.c2
      ? [
          [c('χ² (normal-theory WLS, C2; LISREL 8)'), c(f.c2.chisq), c(null)],
          [c('p (C2)'), c(f.c2.pvalue), c(null)],
          [c('RMSEA from C2'), c(f.c2.rmsea), c(null)],
          [c('RMSEA 90% CI (C2)'), c(`[${fmt(f.c2.rmseaLow)}, ${fmt(f.c2.rmseaHigh)}]`), c(null)],
          [c('p (RMSEA ≤ .05) (C2)'), c(f.c2.rmseaP), c(null)],
          [
            c('NCP (C2)'),
            c(`${fmt(f.c2.ncp)} [${fmt(f.c2.ncpLow)}, ${fmt(f.c2.ncpHigh)}]`),
            c(null),
          ],
          [c('F0 (C2)'), c(`${fmt(f.c2.f0)} [${fmt(f.c2.f0Low)}, ${fmt(f.c2.f0High)}]`), c(null)],
          [c('AIC / CAIC (C2)'), c(`${fmt(f.c2.aic, 3)} / ${fmt(f.c2.caic, 3)}`), c(null)],
          [
            c('ECVI (C2)'),
            c(`${fmt(f.c2.ecvi)} [${fmt(f.c2.ecviLow)}, ${fmt(f.c2.ecviHigh)}]`),
            c(null),
          ],
          ...(f.c2.independence
            ? [
                [
                  c('AIC / CAIC / ECVI (LISREL, independence model)'),
                  c(
                    `${fmt(f.c2.independence.aic, 3)} / ${fmt(f.c2.independence.caic, 3)} / ${fmt(f.c2.independence.ecvi)}`,
                  ),
                  c(null),
                ],
              ]
            : []),
          [
            c('AIC / CAIC / ECVI (LISREL, saturated model)'),
            c(
              `${fmt(f.c2.saturated.aic, 3)} / ${fmt(f.c2.saturated.caic, 3)} / ${fmt(f.c2.saturated.ecvi)}`,
            ),
            c(null),
          ],
        ]
      : []),
    ...(ml
      ? [
          [c('Log-likelihood'), c(f.logl, '', 2), c(null)],
          [c('AIC'), c(f.aic, '', 2), c(null)],
          [c('BIC'), c(f.bic, '', 2), c(null)],
        ]
      : []),
    ...(f.eqsAic !== undefined && Number.isFinite(f.eqsAic)
      ? [
          [c('AIC / CAIC (EQS, model)'), c(`${fmt(f.eqsAic, 3)} / ${fmt(f.eqsCaic, 3)}`), c(null)],
          ...(f.eqsBaselineAic !== undefined && Number.isFinite(f.eqsBaselineAic)
            ? [
                [
                  c('AIC / CAIC (EQS, independence model)'),
                  c(`${fmt(f.eqsBaselineAic, 3)} / ${fmt(f.eqsBaselineCaic, 3)}`),
                  c(null),
                ],
              ]
            : []),
        ]
      : []),
  ];
  return (
    <>
      {cb.interaction && (
        <div className="issue warning" style={{ marginBottom: 10 }}>
          Latent interactions estimated by {cb.interaction.toUpperCase()} (modsem): there is no χ²
          test for a model with latent interactions. The fit statistics below are those of the same
          model without the interaction terms; judge the interaction by its estimate, standard error
          and the change in log-likelihood (Klein &amp; Moosbrugger, 2000).
          {cb.lrt && (
            <>
              {' '}
              Likelihood-ratio test of the interaction term{cb.moderations.length > 1
                ? 's'
                : ''}{' '}
              against the model without {cb.moderations.length > 1 ? 'them' : 'it'}{' '}
              (modsem::compare_fit): D = {fmt(cb.lrt.D, 2)}, df = {cb.lrt.df}, p {pIs(cb.lrt.p)}.
            </>
          )}
        </div>
      )}
      <div className="stat-cards">
        {card(chisqLabel, `${fmt(robust ? f.chisqScaled : f.chisq, 2)}`)}
        {card('df', String(f.df))}
        {card('p', fmtP(pv))}
        {card(robustIdx ? 'CFI (robust)' : 'CFI', fitText(cfi, FIT_RULES.cfi), ok(cfi >= 0.95))}
        {card(robustIdx ? 'TLI (robust)' : 'TLI', fitText(tli, FIT_RULES.cfi), ok(tli >= 0.95))}
        {card(
          robustIdx ? 'RMSEA (robust)' : 'RMSEA',
          fitText(rmsea, FIT_RULES.rmsea),
          ok(rmsea <= 0.06),
        )}
        {card('SRMR', fitText(f.srmr, FIT_RULES.srmr), ok(f.srmr <= 0.08))}
      </div>
      <div className="tables">
        <AdmissibilityPanel cb={cb} />
        {/* The guide belongs to the fit table: one column, so opening it never moves it to another row. */}
        <div className="fit-with-guide">
          <Table
            title="Fit statistics"
            file="cb-fit"
            columns={[
              'Statistic',
              'Standard',
              robust ? 'Robust / scaled' : '',
              ...(dfi ? [`Dynamic cutoffs (dynamic::${dfi.result.fn})`] : []),
            ]}
            rows={withFitHelp(
              dfi ? rows.map((r) => (r.length < 4 ? [...r, c(null)] : r)) : rows,
              CB_FIT_ROWS,
            )}
            note={
              <>
                {dfi
                  ? `${dfiFitSlot.note(dfi)} `
                  : 'Hu & Bentler (1999) cutoffs: CFI/TLI ≥ 0.95, RMSEA ≤ 0.06, SRMR ≤ 0.08. '}
                <button
                  type="button"
                  className="btn"
                  style={{ marginRight: 6 }}
                  onClick={() => dfiFitSlot.open()}
                  title="Fit index cutoffs tailored to this model and sample size (the dynamic package), on the Analyses tab"
                >
                  Dynamic cutoffs for this model…
                </button>
                {robustIdx &&
                  ' Robust CFI/TLI/RMSEA follow Brosseau-Liard & Savalei and estimate the population values; the scaled versions apply the correction to the statistic only.'}
                {rml &&
                  ' Robust ML (rsem; Yuan & Zhang 2012): the model is fitted to Huber-weighted means and covariances; χ² (scaled) is the rescaled statistic TRML; CFI, TLI and RMSEA are those of the fit to the robust moments.'}{' '}
                Validated against lavaan.{cb.fitNote && ` ${cb.fitNote}`}
              </>
            }
          />
          <FitGuide cb={cb} onCompare={openComparisonCard} onDynamic={() => dfiFitSlot.open()} />
        </div>
        {cb.caseWeights && <CaseWeights w={cb.caseWeights} />}
        {cb.groups?.levels && cb.groups.icc && (
          <Table
            title="Intraclass correlations"
            file="cb-icc"
            columns={['Variable', 'ICC']}
            rows={Object.entries(cb.groups.icc).map(([k, v]) => [c(k), c(v)])}
            note="Share of each variable’s variance that lies between clusters. Values above about .05 make a two-level model worthwhile."
          />
        )}
        <WarningList warnings={cb.warnings} />
      </div>
    </>
  );
}

function Paths({ cb, boot }: { cb: CbResult; boot: BootstrapResult | null }) {
  const regs = cb.estimates.filter((e) => e.op === '~');
  return (
    <div className="tables">
      <Table
        title="Regressions"
        file="cb-regressions"
        columns={['Path', ...estCols(cb)]}
        rows={regs.map((e) => estRow(e, `${e.rhs} → ${e.lhs}`))}
        note={`${cb.estimator} estimates; standardised = std.all.`}
      />
      <Table
        title="R²"
        file="cb-r2"
        columns={['Construct', 'R²']}
        rows={cb.constructs
          .map((n, j) => ({ n, v: cb.r2Constructs[j] }))
          .filter((x) => x.v !== null)
          .map((x) => [c(x.n), c(x.v)])}
      />
      {boot && (
        <Table
          title="Bootstrapped standardised paths"
          file="cb-boot-paths"
          columns={['Path', 'Original', ...bootCols(boot)]}
          rows={boot.stats
            .filter((s) => s.group === 'path')
            .map((s) => [c(s.label), c(s.original), ...bootCells(s)])}
        />
      )}
    </div>
  );
}

function Loadings({ cb }: { cb: CbResult }) {
  const loadings = cb.estimates.filter((e) => e.op === '=~');
  // Per factor, whether its standardised loadings are mostly negative.
  const negative = new Set(
    [...new Set(loadings.map((e) => e.lhs))].filter((f) =>
      mostlyNegative(loadings.filter((e) => e.lhs === f).map((e) => e.std)),
    ),
  );
  const rows = loadings.map((e) => {
    const k = cb.indicators.findIndex((i) => i.name === e.rhs);
    const row = estRow(e, `${e.lhs} → ${e.rhs}`);
    row[5] = loadingCell(e.std, negative.has(e.lhs));
    return [...row, c(cb.r2Indicators[k])];
  });
  const weights = cb.estimates
    .filter((e) => e.op === '<~')
    .map((e) => {
      const k = cb.indicators.findIndex((i) => i.name === e.rhs);
      return [...estRow(e, `${e.rhs} → ${e.lhs}`), c(cb.stdLoadings[k])];
    });
  return (
    <div className="tables">
      {rows.length > 0 && (
        <Table
          title="Factor loadings"
          file="cb-loadings"
          heat={STANDARDISED_LOADING_HEAT}
          columns={['Loading', ...estCols(cb), 'Indicator R²']}
          rows={rows}
          note="The first indicator of each factor is the marker (loading fixed to 1, no standard error)."
        />
      )}
      {weights.length > 0 && (
        <Table
          title="Composite weights"
          file="cb-weights"
          columns={['Weight', ...estCols(cb), 'Loading']}
          rows={weights}
          note="Composites (emergent variables) are exact weighted sums of their indicators, whose variances and covariances are fixed at the sample values (lavaan’s composites). The first weight of each composite is fixed to 1; the standardised weights are those of the standardised composite. Loading: the indicator’s correlation with the composite."
        />
      )}
    </div>
  );
}

function Variances({ cb }: { cb: CbResult }) {
  const vv = cb.estimates.filter((e) => e.op === '~~');
  const lv = new Set(cb.constructs);
  // Endogenous constructs enter (co)variances through their disturbances.
  const z = (name: string) =>
    cb.r2Constructs[cb.constructs.indexOf(name)] != null ? `ζ ${name}` : name;
  return (
    <div className="tables">
      <Table
        title="Factor (co)variances and disturbances"
        file="cb-lv-cov"
        columns={['Parameter', ...estCols(cb)]}
        rows={vv
          .filter(
            (e) =>
              e.kind === 'lvcov' ||
              e.kind === 'fixed' ||
              (lv.has(e.lhs) && e.kind !== 'residual' && e.kind !== 'rescov'),
          )
          .map((e) => estRow(e, e.lhs === e.rhs ? z(e.lhs) : `${z(e.lhs)} ↔ ${z(e.rhs)}`))}
        note="For endogenous factors the variance is the disturbance (residual) variance, and a covariance between two endogenous factors is the covariance of their disturbances (standardised: their correlation)."
      />
      <Table
        title="Indicator error variances and covariances"
        file="cb-residuals"
        columns={['Indicator', ...estCols(cb)]}
        rows={vv
          .filter((e) => e.kind === 'residual' || e.kind === 'rescov')
          .map((e) => estRow(e, e.lhs === e.rhs ? e.lhs : `${e.lhs} ↔ ${e.rhs}`))}
        note="Standardised error variance = 1 − indicator R²; standardised error covariance = error correlation. Single-indicator factors have their error variance fixed to 0, or, with a known reliability, at (1 − reliability) × the indicator’s variance (shown without a standard error)."
      />
      {cb.estimates.some((e) => e.kind === 'mean' || e.kind === 'intercept') && (
        <Table
          title="Means and intercepts"
          file="cb-means"
          columns={['Variable', ...estCols(cb)]}
          rows={cb.estimates
            .filter((e) => e.kind === 'mean' || e.kind === 'intercept')
            .map((e) => estRow(e, e.kind === 'mean' ? `${e.lhs} (latent mean)` : e.lhs))}
          note="With the constant on the canvas every indicator intercept is estimated (lavaan’s mean structure); an arrow from the constant is a latent mean, identified by fixing its marker indicator’s intercept at 0 (shown without a standard error), or an observed variable’s intercept. Under scalar invariance across groups the latent means of the first group are fixed to 0; in the other groups they are the differences from it, in the factors’ units."
        />
      )}
      {cb.tech4 && <Tech4 t={cb.tech4} />}
      {cb.estimates.some((e) => e.kind === 'threshold') && (
        <Table
          title="Thresholds of the ordinal indicators"
          file="cb-thresholds"
          columns={['Indicator', 'Threshold', ...estCols(cb)]}
          rows={cb.estimates
            .filter((e) => e.kind === 'threshold')
            .map((e) => [c(e.lhs), c(e.rhs, 'dim'), ...estRow(e, '').slice(1)])}
          note="Each threshold is the point on the underlying continuous (latent response) variable, in standard-normal units, above which the next category is observed. An item with k categories has k − 1 thresholds."
        />
      )}
      {cb.estimates.some((e) => e.kind === 'scale') && (
        <Table
          title="Scale factors of the ordinal indicators"
          file="cb-scales"
          columns={['Indicator', ...estCols(cb)]}
          rows={cb.estimates
            .filter((e) => e.kind === 'scale')
            .map((e) => [c(e.lhs), ...estRow(e, '').slice(1)])}
          note="1 / the standard deviation of each latent response variable: fixed at 1 in the first group, estimated in the others (Mplus’s Scales; lavaan ~*~)."
        />
      )}
    </div>
  );
}

/** Mplus TECH4: the model-implied moments of the latent variables (endogenous ones in total, not their disturbances). */
function Tech4({ t }: { t: NonNullable<CbResult['tech4']> }) {
  const zp = (est: number, se: number | null | undefined) =>
    se ? pCell(normalP(est / se)) : c(null);
  const pairs: [number, number][] = t.names.flatMap((_, i) =>
    t.names.slice(0, i + 1).map((__, j): [number, number] => [i, j]),
  );
  return (
    <>
      {t.mean && (
        <Table
          title="Implied latent means (TECH4)"
          file="cb-tech4-means"
          columns={['Latent variable', 'Mean', 'SE', 'p']}
          rows={t.names.map((n, i) => [
            c(n),
            c(t.mean![i]),
            c(t.meanSe?.[i] ?? null),
            zp(t.mean![i], t.meanSe?.[i]),
          ])}
          note="The latent variables’ means implied by the model: for an endogenous factor its intercept plus the paths times its predictors’ means. Delta-method standard errors (as lavaan’s for defined parameters); none where the mean is held fixed, as a reference group’s."
        />
      )}
      <Table
        title="Implied latent variances, covariances and correlations (TECH4)"
        file="cb-tech4-cov"
        columns={['Latent variables', 'Covariance', 'SE', 'p', 'Correlation', 'SE']}
        rows={pairs.map(([i, j]) => [
          c(i === j ? t.names[i] : `${t.names[j]} ↔ ${t.names[i]}`),
          c(t.cov[i][j]),
          c(t.covSe?.[i][j] ?? null),
          zp(t.cov[i][j], t.covSe?.[i][j]),
          c(i === j ? null : t.cor[i][j]),
          c(i === j ? null : (t.corSe?.[i][j] ?? null)),
        ])}
        note="As Mplus’s TECH4: the variances and covariances of the latent variables implied by the model. For an endogenous factor this is its total variance (explained plus disturbance), unlike the disturbance variances in the table above. Delta-method standard errors: the numerical Jacobian of these moments in the free parameters with lavaan’s covariance matrix of the estimates; p tests the covariance against 0."
      />
    </>
  );
}

function ModIndices({ cb }: { cb: CbResult }) {
  const [minimumText, setMinimumText] = useState(String(MI_SIGNIFICANT));
  // An error without a table: the built-in engine's reason (an estimator it leaves to lavaan); undefined without
  // one: not computed (results saved before the built-in engine had them); an error with a table: lavaan's.
  if (cb.modindices === undefined && cb.modindicesError)
    return <div className="empty-results">{cb.modindicesError}</div>;
  if (cb.modindices === undefined)
    return (
      <div className="empty-results">
        Modification indices are computed by lavaan. Choose “R packages” under Calculated by.
      </div>
    );
  if (cb.modindicesError)
    return (
      <div className="empty-results">
        Modification indices are not available for this model. lavaan: {cb.modindicesError}
      </div>
    );
  const all = cb.modindices;
  if (!all.length)
    return (
      <div className="empty-results">
        lavaan reports no modification indices: no fixed parameter could be freed.
      </div>
    );
  const minimum = miMinimum(minimumText);
  const mi = miAtLeast(all, minimum);
  const groups = mi.some((m) => m.group);
  const filter = (
    <div className="table-tools mi-filter">
      <label>
        Show MI ≥{' '}
        <input
          type="number"
          min={0}
          step="any"
          value={minimumText}
          aria-label="Smallest modification index shown"
          onChange={(e) => setMinimumText(e.target.value)}
        />
      </label>
      {minimum !== MI_SIGNIFICANT && (
        <button
          type="button"
          className="btn sm"
          onClick={() => setMinimumText(String(MI_SIGNIFICANT))}
        >
          Reset to 3.84
        </button>
      )}
      <span className="dim">
        {mi.length} of {all.length} shown
      </span>
    </div>
  );
  if (!mi.length)
    return (
      <>
        {filter}
        <div className="empty-results">
          No modification index reaches {fmt(minimum)}
          {minimum === MI_SIGNIFICANT
            ? ' (χ²(1) at α = .05): no single added parameter would improve fit significantly.'
            : '.'}{' '}
          The largest is {fmt(all[0].mi)}.
        </div>
      </>
    );
  const belowSignificance =
    minimum < MI_SIGNIFICANT
      ? ' Below 3.84, freeing the parameter would not improve fit significantly (χ²(1), α = .05).'
      : '';
  return (
    <>
      {filter}
      <Table
        title="Modification indices"
        file="cb-modindices"
        columns={['Parameter', ...(groups ? ['Group'] : []), 'MI', 'EPC', 'Standardised EPC']}
        rows={mi.map((m) => [
          c(`${m.lhs} ${m.op} ${m.rhs}`),
          ...(groups ? [c(m.group ?? '')] : []),
          c(m.mi, m.mi > 10 ? 'warn' : ''),
          c(m.epc),
          c(m.sepc),
        ])}
        note={`Expected drop in χ² if the parameter were freed (MI, 1 df; ${mi.length} of ${all.length} at or above ${fmt(minimum)} shown, largest first), with the expected parameter change (EPC). =~ cross-loading, ~ path, ~~ (error) covariance.${belowSignificance} Free a parameter only when theory supports it: changes driven by modification indices capitalise on chance (MacCallum, Roznowski & Necowitz, 1992).${cb.modindicesNote ? ` ${cb.modindicesNote}` : ''}`}
      />
    </>
  );
}

/** The score tests of a multigroup model's equality constraints (lavTestScore). */
type ScoreTest = NonNullable<CbResult['groups']>['score'][number];

function ScoreTests({ score, model }: { score: ScoreTest[]; model: string }) {
  return (
    <Table
      title={`Score tests of the equality constraints (${model})`}
      file="cb-score-tests"
      columns={['Parameter', 'Groups', 'χ²', 'df', 'p']}
      rows={[...score]
        .sort((a, b) => b.x2 - a.x2)
        .map((t) => [
          c(t.param),
          c(t.groups.join(' = ')),
          c(t.x2, t.p < 0.05 ? 'warn' : ''),
          c(t.df, '', 0),
          pCell(t.p),
        ])}
      note="How much χ² would drop if this single equality across groups were released (lavaan::lavTestScore). The largest significant one is the first candidate for partial invariance (right-click the indicator → Free across groups)."
    />
  );
}

/**
 * Invariance of a frozen result (snapshot or earlier run): only what the
 * result holds. The configural-to-strict comparison is run for the current
 * model, so it is not shown here.
 */
function FrozenInvariance({ cb }: { cb: CbResult }) {
  const score = cb.groups?.score ?? [];
  return (
    <div className="tables">
      <div className="empty-results">
        {cb.groups && !cb.groups.levels
          ? 'The comparison of configural, metric, scalar and strict models is not part of this frozen result: run it for the model on the Model tab (Invariance).'
          : 'This result is not of a multigroup model.'}
      </div>
      {score.length > 0 && <ScoreTests score={score} model="as estimated" />}
    </div>
  );
}

function Invariance({ cb }: { cb: CbResult }) {
  return useFrozenResult() ? <FrozenInvariance cb={cb} /> : <LiveInvariance cb={cb} />;
}

function LiveInvariance({ cb }: { cb: CbResult }) {
  const multigroup = useStore((s) => s.model.multigroup);
  const setMultigroup = useStore((s) => s.setMultigroup);
  // (ordinal indicators in the model: the comparison's order is a choice)
  const ordinal = useStore((s) => {
    const used = new Set(s.model.constructs.flatMap((c) => c.indicators));
    return (s.model.ordered ?? []).some((i) => used.has(i));
  });
  const matrix = useStore(
    (s) => !!s.data?.moments && s.data.cols.length === 0 && !s.data.moments.groups,
  );
  const results = useFreshResults();
  const job = useStore((s) => s.job);
  const inv = results?.invariance ?? null;
  const score = cb.groups?.score ?? [];
  if (!multigroup) {
    return (
      <div className="empty-results">
        {matrix
          ? 'Measurement invariance compares groups of cases; this dataset is a covariance matrix (one sample, no cases), so there are no groups to compare.'
          : 'Choose a grouping column under Groups (Model inspector, with nothing selected) to compare the model across groups.'}
      </div>
    );
  }
  return (
    <div className="tables">
      <div className="table-tools">
        {ordinal && (
          <label className="inline">
            Order{' '}
            <select
              aria-label="Order of the invariance comparison"
              value={multigroup.order ?? 'thresholds'}
              disabled={!!job}
              onChange={(e) => {
                const { order: _o, ...rest } = multigroup;
                setMultigroup(e.target.value === 'classic' ? { ...rest, order: 'classic' } : rest);
              }}
            >
              <option value="thresholds">Thresholds first (Wu &amp; Estabrook 2016)</option>
              <option value="classic">Loadings first (configural, metric, scalar)</option>
            </select>
          </label>
        )}
        <button className="btn sm primary" disabled={!!job} onClick={() => runInvariance()}>
          {inv
            ? 'Run again'
            : ordinal && multigroup.order !== 'classic'
              ? 'Compare configural, thresholds, loadings and intercepts'
              : 'Compare configural, metric, scalar and strict'}
        </button>
        <button
          className="btn sm"
          title="How large the differences in loadings and intercepts between the groups are (dMACS; Nye & Drasgow 2011), on the Analyses tab"
          onClick={() => void import('../../analyses/invariance').then((m) => m.openDmacsCard())}
        >
          Effect sizes (dMACS)
        </button>
        <div className="spacer" />
        <RScriptButton what="invariance" />
      </div>
      {inv && (
        <InvarianceTable
          inv={inv}
          title={`Measurement invariance across ${multigroup.column || 'the groups'}`}
          file="cb-invariance"
          constraints={
            inv.order === 'thresholds'
              ? 'Ordinal indicators, thresholds first (Wu & Estabrook 2016; semTools measEq.syntax, as the guided invariance card): each model adds equality constraints to the one before (thresholds; loadings; intercepts; residual variances under theta).'
              : 'Each model adds equality constraints to the one before (loadings; intercepts or thresholds; residual variances); partial invariance as set under Groups applies throughout.'
          }
        />
      )}
      {score.length > 0 && <ScoreTests score={score} model={`${multigroup.invariance} model`} />}
    </div>
  );
}

function Defined({ cb }: { cb: CbResult }) {
  const defs = cb.estimates.filter((e) => e.kind === 'defined');
  const news = cb.estimates.filter((e) => e.kind === 'new');
  const wald = cb.wald ?? [];
  const labelled = cb.estimates.filter((e) => e.label);
  if (!defs.length && !news.length && !wald.length && !labelled.length) {
    return (
      <div className="empty-results">
        No labels, defined parameters or Wald tests. Label parameters with right-click → Label…,
        then define functions of them or test hypotheses in the Model inspector (lavaan).
      </div>
    );
  }
  return (
    <div className="tables">
      {news.length > 0 && (
        <Table
          title="New parameters"
          file="cb-new"
          columns={['Parameter', ...estCols(cb).slice(0, 4)]}
          rows={news.map((e) => estRow(e, e.lhs).slice(0, 5))}
          note="Parameters used only in constraints (Mplus MODEL CONSTRAINT: NEW), estimated through them, with their standard errors under the constraints."
        />
      )}
      {defs.length > 0 && (
        <Table
          title="Defined parameters"
          file="cb-defined"
          columns={['Parameter', 'Definition', ...estCols(cb)]}
          rows={defs.map((e) => [c(e.lhs), c(e.rhs, 'dim'), ...estRow(e, '').slice(1)])}
          note="Functions of labelled parameters (lavaan :=), with delta-method standard errors and z tests. For indirect effects, prefer bootstrap confidence intervals (Bootstrapping)."
        />
      )}
      {wald.length > 0 && (
        <Table
          title="Wald tests"
          file="cb-wald"
          columns={['Test', 'χ²', 'df', 'p']}
          rows={wald.map((w) => [c(w.name), c(w.stat), c(w.df, '', 0), pCell(w.p)])}
          note="Joint Wald test of each set of hypotheses (lavaan::lavTestWald): a small p is evidence against the hypotheses."
        />
      )}
      {labelled.length > 0 && (
        <Table
          title="Labelled parameters"
          file="cb-labels"
          columns={['Label', 'Parameter', ...estCols(cb)]}
          rows={labelled.map((e) => [c(e.label!), ...estRow(e, `${e.lhs} ${e.op} ${e.rhs}`)])}
          note="Parameters sharing a label are estimated as equal."
        />
      )}
    </div>
  );
}

function Effects({ cb, boot }: { cb: CbResult; boot: BootstrapResult | null }) {
  const C = cb.constructs;
  const [mc, setMc] = useState<{ rows: McIndirect[]; error?: string } | null>(null);
  const runMc = () => {
    try {
      setMc({ rows: mcIndirect(cb, 20000, 20261027, 0.95) });
    } catch (e) {
      setMc({ rows: [], error: e instanceof Error ? e.message : String(e) });
    }
  };
  const rows = (kind: 'total' | 'indirect'): Row[] => {
    const out: Row[] = [];
    for (let i = 0; i < C.length; i++)
      for (let j = 0; j < C.length; j++) {
        const v = kind === 'total' ? cb.stdTotal[i][j] : cb.stdIndirect[i][j];
        if (i === j || Math.abs(v) < 1e-12) continue;
        const b = boot?.stats.find((s) => s.key === `${kind}:${C[i]}:${C[j]}`);
        const type = kind === 'indirect' && boot ? [typeCell(totalOf(pairs, C[i], C[j]))] : [];
        out.push([c(`${C[i]} → ${C[j]}`), c(v), ...(boot ? bootCells(b) : []), ...type]);
      }
    return out;
  };
  // The mediation typology (Zhao et al., 2010) from the bootstrap intervals of the standardised effects.
  const pairs = boot
    ? mediationPairs(boot, C, (a, b) => cb.hasPath[C.indexOf(a)]?.[C.indexOf(b)] ?? false)
    : [];
  const indirectRows = rows('indirect');
  return (
    <div className="tables">
      <Table
        title="Standardised indirect effects"
        file="cb-indirect"
        columns={[
          'Effect',
          'Estimate',
          ...(boot ? bootCols(boot) : []),
          // (the mediation type, when there is an indirect effect to classify)
          ...(boot && indirectRows.length ? ['Type'] : []),
        ]}
        rows={indirectRows}
        note={
          boot
            ? 'Percentile bootstrap intervals are the recommended test of mediation. Type: the mediation type from the bootstrap confidence intervals (Zhao et al., 2010); see “How the type is decided” below.'
            : 'Run bootstrapping for confidence intervals of indirect effects.'
        }
      />
      {indirectRows.length > 0 && !boot && <MediationNeedsBoot />}
      {boot && <MediationReport pairs={pairs} boot={boot} symbol="β" />}
      <Table
        title="Standardised total effects"
        file="cb-total"
        columns={['Effect', 'Estimate', ...(boot ? bootCols(boot) : [])]}
        rows={rows('total')}
      />
      <div>
        {!mc && (
          <button className="btn" onClick={runMc}>
            Monte Carlo CIs for indirect effects
          </button>
        )}
        {mc?.error && <div className="issue error">{mc.error}</div>}
        {mc && !mc.error && (
          <Table
            title="Monte Carlo CIs (unstandardised indirect effects)"
            file="cb-mc-indirect"
            columns={['Effect', 'Estimate', 'MC SE', '95% CI low', 'CI high', 'Significant']}
            rows={mc.rows.map((r) => {
              const sig = r.ciLow > 0 || r.ciHigh < 0;
              return [
                c(`${r.from} → ${r.to}`),
                c(r.est),
                c(r.se),
                c(r.ciLow),
                c(r.ciHigh),
                c(sig ? 'yes' : 'no', sig ? 'good' : 'dim'),
              ];
            })}
            note="Preacher & Selig (2012): 20,000 draws of the regression coefficients from N(θ̂, V̂) using this estimator's covariance matrix; percentile limits. A fast alternative to bootstrapping. Validated against semTools::monteCarloCI."
          />
        )}
      </div>
    </div>
  );
}

const SEMTOOLS_NOTE =
  ' ω: the model-based reliability of each factor’s indicator sum (semTools::compRelSEM; residual covariances and ordinal indicators taken into account, total variance from the unrestricted model);' +
  ' α: coefficient alpha of the same sum (with ordinal indicators: ordinal alpha from the polychoric correlations, on the latent-response scale).';

function Reliability({ cb }: { cb: CbResult }) {
  // semTools' omega and alpha come with the R engine.
  const model = cb.reliability.some((r) => r.omega !== undefined || r.alpha !== undefined);
  const table = (
    <Table
      title="Reliability and convergent validity"
      file="cb-reliability"
      columns={['Factor', 'Composite reliability', 'AVE', ...(model ? ['ω (semTools)', 'α'] : [])]}
      rows={cb.constructs.map((n, j) => {
        const r = cb.reliability[j];
        // ω and α from semTools, when present: at least .70 is good.
        const semToolsCell = (v: number | undefined) => {
          if (v === undefined) return c(null, '');
          return c(v, v >= 0.7 ? 'good' : 'warn');
        };
        return [
          c(n),
          c(r.cr, r.cr >= 0.7 ? 'good' : 'warn', verdictDigits(r.cr, 3, RELIABILITY_RULES)),
          aveCell(r.ave),
          ...(model ? [semToolsCell(r.omega), semToolsCell(r.alpha)] : []),
        ];
      })}
      note={
        `From standardised loadings: CR = (Σλ)² / ((Σλ)² + Σ(1−λ²)), AVE = mean λ².${model ? SEMTOOLS_NOTE : ''}` +
        (cb.omegaTotal !== undefined
          ? ` The sum of all the factors’ indicators: ω ${cb.omegaTotal.toFixed(3)} (semTools’s total ω; EQS’s reliability coefficient ρ).`
          : '')
      }
    />
  );
  const proxies = cb.proxies?.some((p) => p) ? <Proxies cb={cb} /> : null;
  if (!cb.bifactor?.length && !proxies) return table;
  return (
    <div className="tables">
      {table}
      {proxies}
      {cb.bifactor?.map((bf) => <Bifactor key={bf.general} bf={bf} />)}
    </div>
  );
}

/**
 * How well scores stand in for each factor (engine/proxy.ts; Rigdon, Becker & Sarstedt 2019): the best score's
 * correlation with the factor, Guttman's minimum correlation between two equally valid versions of it, and the sum
 * score's correlation with it.
 */
function Proxies({ cb }: { cb: CbResult }) {
  const rows = cb.constructs.flatMap((n, j) => {
    const p = cb.proxies?.[j];
    if (!p) return [];
    return [
      [
        c(n),
        c(p.determinacy, p.determinacy >= 0.9 ? 'good' : p.determinacy >= 0.8 ? 'warn' : 'bad'),
        c(p.determinacy ** 2),
        c(p.guttman, p.guttman >= 0.5 ? 'good' : p.guttman >= 0 ? 'warn' : 'bad'),
        c(p.sumScore),
      ],
    ];
  });
  return (
    <Table
      title="How well scores stand in for each factor"
      file="cb-score-proxies"
      columns={[
        'Factor',
        'Determinacy ρ',
        'ρ² (reliability of factor scores)',
        'Guttman minimum 2ρ² − 1',
        'Sum score’s correlation',
      ]}
      rows={rows}
      note="A factor is not pinned down by its indicators: many variables fit the model equally well as the factor (factor indeterminacy), and any score computed from the indicators only stands in for it (Rigdon, Becker & Sarstedt 2019). ρ is the correlation of the factor with the best score its indicators allow, the regression factor score (Mplus’s factor determinacy, lavaan’s fs.determinacy); .90 or more is often asked of scores used in place of the factor. 2ρ² − 1 (Guttman 1955) is the lowest correlation two equally valid versions of the factor can have: near 0 or below, two variables that both fit the model as this factor can be unrelated. The sum score (the factor’s indicators standardised and added up, as unit weights in PLS) correlates with the factor at most ρ; the gap is what weighting buys. From the fitted loadings, factor covariances and model-implied covariance matrix."
    />
  );
}

/** A bifactor ESEM block: how much of the common variance, and of the scores' variance, the general factor accounts for. */
function Bifactor({ bf }: { bf: NonNullable<CbResult['bifactor']>[number] }) {
  return (
    <Table
      title={`Bifactor indices: general factor ${bf.general}`}
      file={`cb-bifactor-${bf.general}`}
      columns={['Score', 'Factor', 'Items', 'ω', 'ωH / ωHS', 'ωH / ω', 'ECV']}
      rows={[
        [
          c('Total'),
          c(bf.general),
          c(bf.items),
          c(bf.omega),
          c(bf.omegaH, bf.omegaH >= 0.8 ? 'good' : ''),
          c(bf.omegaH / bf.omega),
          c(bf.ecv, bf.ecv >= 0.7 ? 'good' : ''),
        ],
        ...bf.specific.map((s) => [
          c('Subscale'),
          c(s.factor),
          c(s.items),
          c(s.omega),
          c(s.omegaHS),
          c(s.omegaHS / s.omega),
          c(null, 'dim'),
        ]),
      ]}
      note="Rodriguez, Reise & Haviland (2016), from the standardised solution and the model-implied variance of each sum score. Total: the sum of all the block's indicators; ωH is the share of its variance due to the general factor, ECV the general factor's share of the common variance. Subscale: the sum of a specific factor's own (drawn) indicators; ωHS is the share due to that specific factor alone, after the general factor. ECV ≥ .70 with ωH ≥ .80 suggests the items are essentially unidimensional (a total score is defensible); a low ωHS means the subscale score mostly reflects the general factor."
    />
  );
}

function Discriminant({ cb }: { cb: CbResult }) {
  const C = cb.constructs;
  const flRows: Row[] = C.map((name, i) => {
    const diag = Math.sqrt(cb.reliability[i].ave);
    return [
      c(name),
      ...C.map((_, j) => {
        if (j > i) return c(null, 'dim');
        if (j === i) return { v: diag, bold: true };
        const r = cb.lvCor[i][j];
        return c(
          r,
          Math.abs(r) > diag || Math.abs(r) > Math.sqrt(cb.reliability[j].ave) ? 'bad' : '',
        );
      }),
    ];
  });
  return (
    <div className="tables">
      <Table
        title="HTMT"
        file="cb-htmt"
        heat={HTMT_HEAT}
        columns={['', ...C]}
        rows={matrixRows(C, (i, j) => cb.htmt[i][j], htmtCls, htmtCellDigits)}
      />
      <Table
        title="HTMT2"
        file="cb-htmt2"
        heat={HTMT_HEAT}
        columns={['', ...C]}
        rows={matrixRows(C, (i, j) => cb.htmt2[i][j], htmtCls, htmtCellDigits)}
      />
      <Table
        title="Fornell–Larcker (model-implied factor correlations)"
        file="cb-fl"
        heat={CORRELATION_HEAT}
        columns={['', ...C]}
        rows={flRows}
        note="Diagonal: √AVE. A factor correlation near 1 also signals poor discriminant validity."
      />
    </div>
  );
}

function Residuals({ cb }: { cb: CbResult }) {
  const names = cb.indicators.map((i) => i.name);
  const residuals = (
    <Table
      title="Residual correlations (observed − implied)"
      file="cb-residual-cor"
      heat={RESIDUAL_HEAT}
      columns={['', ...names]}
      rows={matrixRows(names, (i, j) => (i === j ? null : cb.residualCor[i][j]), residualCls)}
      note={`Absolute residual correlations above 0.10 point to local misfit (e.g. a missing cross-loading or error covariance).${cb.sampleCor ? ' With ordinal indicators: of the polychoric correlations below.' : ''}`}
    />
  );
  if (!cb.sampleCor && !cb.tech10) return residuals;
  return (
    <div className="tables">
      {residuals}
      {cb.tech10 && <Tech10 rows={cb.tech10} />}
      {cb.sampleCor && <SampleCor s={cb.sampleCor} />}
    </div>
  );
}

/** Mplus TECH10, bivariate part: the pairs of ordinal indicators whose two-way table the model does not reproduce. */
/** A residual correlation: above .10 in size is local misfit, above .05 a warning. */
function residualCls(v: number): string {
  const size = Math.abs(v);
  if (size > 0.1) return 'bad';
  if (size > 0.05) return 'warn';
  return '';
}

function Tech10({ rows }: { rows: NonNullable<CbResult['tech10']> }) {
  const bonferroni = 0.05 / Math.max(1, rows.length);
  const flag = (p: number) => {
    if (p < bonferroni) return 'bad';
    if (p < 0.05) return 'warn';
    return '';
  };
  const bonferroniText = bonferroni < 0.001 ? bonferroni.toExponential(1) : bonferroni.toFixed(4);
  return (
    <Table
      title="Bivariate fit of the ordinal indicators (TECH10)"
      file="cb-tech10"
      columns={['Pair', 'Pearson X²', 'p', 'LR G²', 'p', 'df']}
      rows={rows.map((r) => [
        c(`${r.lhs} × ${r.rhs}`),
        c(r.x2),
        c(r.x2p, flag(r.x2p), 3),
        c(r.g2),
        c(r.g2p, flag(r.g2p), 3),
        c(r.df, '', 0),
      ])}
      note={
        'For each pair of ordinal indicators, the observed two-way table of their categories against the table the model implies (lavaan::lavTables; Mplus TECH10). ' +
        'A large X² or G² points to a pair the model does not reproduce: a local dependency, a missing cross-loading or error correlation, ' +
        'or answers that do not follow the bivariate normal distribution the polychoric correlation assumes. ' +
        `With ${rows.length} pairs some will reach p < .05 by chance: amber below .05, red below the Bonferroni level ${bonferroniText}. ` +
        'In large samples every pair tends to reject; compare the pairs with each other.'
      }
    />
  );
}

/** Mplus SAMPSTAT for ordinal indicators: the polychoric (polyserial, Pearson) correlations and thresholds the model is fitted to. */
function SampleCor({ s }: { s: NonNullable<CbResult['sampleCor']> }) {
  const label = (i: number) => `${s.names[i]}${s.ordinal[i] ? '' : ' (continuous)'}`;
  return (
    <>
      <Table
        title="Sample correlations: polychoric (SAMPSTAT)"
        file="cb-sampstat-cor"
        columns={['', ...s.names]}
        rows={matrixRows(
          s.names.map((_, i) => label(i)),
          (i, j) => (i === j ? null : s.cor[i][j]),
          () => '',
        )}
        note="The correlations the model is fitted to: polychoric between two ordinal indicators (tetrachoric when both are binary), polyserial between an ordinal and a continuous one, Pearson between continuous ones. Each estimates the correlation of the continuous responses assumed to underlie the categories."
      />
      <Table
        title="Sample thresholds"
        file="cb-sampstat-thresholds"
        columns={['Indicator', 'Threshold', 'Value', 'Proportion below']}
        rows={s.thresholds.map((t) => [
          c(t.variable),
          c(`t${t.index}`, 'dim'),
          c(t.value),
          c(pnorm(t.value)),
        ])}
        note="Where each category ends on the underlying standard-normal response: the proportion of answers at or below that category is Φ(threshold)."
      />
    </>
  );
}

/**
 * Wen, Marsh & Hau's (2010) appropriately standardised interaction or quadratic effect of a product-indicator model:
 * the usual standardised effect γ′ (the Std. column) times √(φ11 φ22 / φ33), φ11 and φ22 the variances of the two
 * factors and φ33 that of their product factor (Marsh, Wen, Hau & Nagengast 2013, Eq. 7.17); for a quadratic term
 * φ11 / √φ33. It is the effect of the product of the standardised factors, which the usual standardised solution is
 * not. Undefined for LMS and QML (no product factor) or when a variance is missing.
 */
export function appropriateStd(
  cb: Pick<CbResult, 'estimates' | 'constructs' | 'interaction'>,
  mo: Pick<CbResult['moderations'][number], 'construct' | 'from' | 'moderator' | 'to'>,
): number | undefined {
  if (cb.interaction === 'lms' || cb.interaction === 'qml') return undefined;
  const product = cb.constructs[mo.construct];
  const variance = (n: string) =>
    cb.estimates.find((e) => e.op === '~~' && e.lhs === n && e.rhs === n)?.est;
  const path = cb.estimates.find((e) => e.op === '~' && e.lhs === mo.to && e.rhs === product);
  const v1 = variance(mo.from);
  const v2 = variance(mo.moderator);
  const v3 = variance(product);
  if (!path || v1 === undefined || v2 === undefined || v3 === undefined) return undefined;
  if (!(v1 > 0 && v2 > 0 && v3 > 0) || !Number.isFinite(path.std)) return undefined;
  return path.std * Math.sqrt((v1 * v2) / v3);
}

/** How the interaction was estimated, and the conditional effect the Johnson–Neyman analysis uses. */
export function jnNote(
  cb: CbResult,
  mo: CbResult['moderations'][number],
  jn: { quadratic: boolean; bx: number; bint: number; crit: number },
): string {
  const lms = cb.interaction === 'lms' || cb.interaction === 'qml';
  let how: string;
  if (lms) {
    const term = jn.quadratic ? 'quadratic term' : 'interaction';
    const source = cb.interaction === 'lms' ? 'Klein & Moosbrugger 2000' : 'Klein & Muthén 2007';
    how = `Latent ${term} estimated by ${cb.interaction!.toUpperCase()} (modsem; ${source}), without product indicators.`;
  } else if (jn.quadratic)
    how = 'Latent quadratic term from squared mean-centred indicators (Marsh, Wen & Hau 2004).';
  else
    how =
      'Latent interaction from matched-pair products of mean-centred indicators (Marsh, Wen & Hau 2004).';
  const effect = jn.quadratic
    ? `Slope of ${mo.from} at x: θ(x) = ${fmt(jn.bx)} + 2·${fmt(jn.bint)}·x`
    : `Conditional effect θ(m) = ${fmt(jn.bx)} + ${fmt(jn.bint)}·m`;
  const covarianceFrom = lms ? `${cb.interaction!.toUpperCase()} (modsem)` : cb.estimator;
  const validated = lms ? '' : ' Validated against lavaan.';
  return (
    `${how} ${effect} with delta-method SEs from the ${covarianceFrom} parameter covariance; ` +
    `boundaries solve |θ(m)|/SE(m) = ${jn.crit.toFixed(3)}.${validated}`
  );
}

function Moderation({ cb }: { cb: CbResult }) {
  if (cb.moderations.length === 0) {
    return (
      <div className="empty-results">
        No moderators. Drag from an exogenous factor’s dot onto a path arrow to add a latent
        interaction.
      </div>
    );
  }
  return (
    <div className="tables">
      {cb.moderations.map((mo) => {
        const name = cb.constructs[mo.construct];
        const est = cb.estimates.find((e) => e.op === '~' && e.lhs === mo.to && e.rhs === name)!;
        let jn: ReturnType<typeof johnsonNeyman> | null = null;
        let error = '';
        try {
          jn = johnsonNeyman(cb, mo);
        } catch (e) {
          error = e instanceof Error ? e.message : String(e);
        }
        const rows: Row[] = [estRow(est, `${name} → ${mo.to}`)];
        const wen = appropriateStd(cb, mo);
        return (
          <div key={mo.construct} style={{ display: 'grid', gap: 12 }}>
            <Table
              title={
                mo.from === mo.moderator
                  ? `Quadratic effect of ${mo.from} on ${mo.to}`
                  : `${mo.moderator} moderating ${mo.from} → ${mo.to}`
              }
              file={`cb-interaction-${mo.construct}`}
              columns={[
                mo.from === mo.moderator ? 'Quadratic term' : 'Interaction',
                ...estCols(cb),
              ]}
              rows={rows}
              note={
                wen === undefined
                  ? undefined
                  : `Appropriately standardised ${mo.from === mo.moderator ? 'quadratic effect' : 'interaction'}: ${fmt(wen)}, the effect of the product of the standardised factors (Wen, Marsh & Hau 2010). The Std. column standardises the product factor itself, which is not that product.`
              }
            />
            {error && <div className="issue error">{error}</div>}
            {jn && (
              <>
                <JohnsonNeymanPlot
                  jn={jn}
                  from={mo.from}
                  moderator={mo.moderator}
                  to={mo.to}
                  width={420}
                  height={230}
                />
                <Table
                  title="Johnson–Neyman"
                  file={`cb-jn-${mo.construct}`}
                  columns={
                    jn.quadratic
                      ? [
                          `${mo.from} (SD)`,
                          `${mo.from} (latent units)`,
                          'Slope',
                          'Std. error',
                          'Significant',
                        ]
                      : [
                          'Moderator (SD)',
                          'Moderator (latent units)',
                          'Effect',
                          'Std. error',
                          'Significant',
                        ]
                  }
                  rows={[
                    ...jn.boundaries.map((b) => [
                      c(`boundary ${(b / jn!.sdM).toFixed(3)}`),
                      c(b),
                      c(jn!.effect(b)),
                      c(jn!.se(b)),
                      c('edge'),
                    ]),
                    ...[-1, 0, 1].map((k) => {
                      const m = k * jn!.sdM;
                      return [
                        c(k === 0 ? 'mean' : `${k > 0 ? '+' : ''}${k} SD`),
                        c(m),
                        c(jn!.effect(m)),
                        c(jn!.se(m)),
                        c(
                          jn!.significantAt(m) ? 'yes' : 'no',
                          jn!.significantAt(m) ? 'good' : 'dim',
                        ),
                      ];
                    }),
                  ]}
                  note={jnNote(cb, mo, jn)}
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

const key = (e: Pick<CbEstimate, 'lhs' | 'op' | 'rhs'>) =>
  `${e.lhs} ${e.op} ${e.op === '~1' ? '' : e.rhs}`.trim();

/**
 * Groups side by side: one column set per group for every parameter of the
 * tab, the difference from the first group (two groups), and, where the
 * parameter is held equal across groups, the score test of that constraint.
 */
function GroupCompare({ tab, cb }: { tab: CbTabId; cb: CbResult }) {
  const g = cb.groups!;
  const G = g.results;
  const labels = g.labels;
  const score = new Map(g.score.map((t) => [t.param.trim(), t]));
  const robust = seLabel(cb);
  const pick = (r: CbResult, f: (e: CbEstimate) => boolean) => r.estimates.filter(f);
  const union = (f: (e: CbEstimate) => boolean): CbEstimate[] => {
    const seen = new Map<string, CbEstimate>();
    for (const r of G) for (const e of pick(r, f)) if (!seen.has(key(e))) seen.set(key(e), e);
    return [...seen.values()];
  };
  const cols = [
    'Parameter',
    ...labels.flatMap((l) => [`Estimate (${l})`, `${robust} (${l})`, `p (${l})`]),
    ...(G.length === 2 ? [`Δ (${labels[1]} − ${labels[0]})`] : []),
    'Equal across groups?',
  ];
  const rows = (f: (e: CbEstimate) => boolean, label: (e: CbEstimate) => string): Row[] =>
    union(f).map((e) => {
      const per = G.map((r) => pick(r, (x) => key(x) === key(e))[0]);
      const t = score.get(key(e));
      const allEqual = per.every((x) => x && Math.abs(x.est - per[0]!.est) < 1e-9);
      const perGroup = per.flatMap((x) =>
        x ? [c(x.est), c(x.se), pCell(x.p)] : [c(null), c(null), c(null)],
      );
      const difference: Row = [];
      if (G.length === 2)
        difference.push(
          per[0] && per[1] ? c(per[1].est - per[0].est, allEqual ? 'dim' : '') : c(null),
        );
      const equality: Cell = t
        ? { v: `held equal; score test p ${fmtP(t.p)}`, cls: t.p < 0.05 ? 'bad' : 'dim' }
        : c(allEqual ? 'equal (held)' : 'free per group', allEqual ? 'dim' : '');
      return [c(label(e)), ...perGroup, ...difference, equality];
    });
  const note =
    'One column set per group. Δ: the second group minus the first. A parameter held equal across groups shows the score test of that constraint (lavaan::lavTestScore): a small p says the groups differ on it and releasing it would improve fit (partial invariance).';
  const stat = (
    f: (r: CbResult, j: number) => number | null | undefined,
    names: string[],
    title: string,
    file: string,
    what: string,
  ) => (
    <Table
      title={title}
      file={file}
      columns={['', ...labels, ...(G.length === 2 ? [`Δ (${labels[1]} − ${labels[0]})`] : [])]}
      rows={names.map((n, j) => {
        const v = G.map((r) => f(r, j));
        return [
          c(n),
          ...v.map((x) => c(x ?? null)),
          ...(G.length === 2 ? [c(v[0] != null && v[1] != null ? v[1] - v[0] : null)] : []),
        ];
      })}
      note={`${what}, per group.`}
    />
  );
  switch (tab) {
    case 'paths':
      return (
        <div className="tables">
          <Table
            title="Regressions by group"
            file="cb-groups-regressions"
            columns={cols}
            rows={rows(
              (e) => e.op === '~',
              (e) => `${e.rhs} → ${e.lhs}`,
            )}
            note={note}
          />
          {stat(
            (r, j) => r.r2Constructs[j],
            cb.constructs,
            'R² by group',
            'cb-groups-r2',
            'R² of each endogenous construct',
          )}
        </div>
      );
    case 'loadings':
      return (
        <div className="tables">
          <Table
            title="Factor loadings by group"
            file="cb-groups-loadings"
            columns={cols}
            rows={rows(
              (e) => e.op === '=~',
              (e) => `${e.lhs} → ${e.rhs}`,
            )}
            note={`${note} Marker loadings are fixed to 1 in every group.`}
          />
          {stat(
            (r, j) => r.r2Indicators[j],
            cb.indicators.map((i) => i.name),
            'Indicator R² by group',
            'cb-groups-indicator-r2',
            'Share of each indicator’s variance explained by its factor',
          )}
        </div>
      );
    case 'variances':
      return (
        <div className="tables">
          <Table
            title="Factor (co)variances and disturbances by group"
            file="cb-groups-lv-cov"
            columns={cols}
            rows={rows(
              (e) =>
                e.op === '~~' &&
                (e.kind === 'lvcov' ||
                  e.kind === 'fixed' ||
                  (cb.constructs.includes(e.lhs) && e.kind !== 'residual' && e.kind !== 'rescov')),
              (e) => (e.lhs === e.rhs ? e.lhs : `${e.lhs} ↔ ${e.rhs}`),
            )}
            note={note}
          />
          <Table
            title="Indicator error variances and covariances by group"
            file="cb-groups-residuals"
            columns={cols}
            rows={rows(
              (e) => e.op === '~~' && (e.kind === 'residual' || e.kind === 'rescov'),
              (e) => (e.lhs === e.rhs ? e.lhs : `${e.lhs} ↔ ${e.rhs}`),
            )}
          />
          {G.some((r) => r.estimates.some((e) => e.kind === 'mean' || e.kind === 'intercept')) && (
            <Table
              title="Means and intercepts by group"
              file="cb-groups-means"
              columns={cols}
              rows={rows(
                (e) => e.kind === 'mean' || e.kind === 'intercept',
                (e) => (e.kind === 'mean' ? `${e.lhs} (latent mean)` : e.lhs),
              )}
              note="Under scalar invariance the first group’s latent means are fixed to 0 and the other groups’ are differences from it; intercepts held equal show the score test of that constraint."
            />
          )}
        </div>
      );
    case 'reliability':
      return (
        <div className="tables">
          {stat(
            (r, j) => r.reliability[j]?.cr,
            cb.constructs,
            'Composite reliability by group',
            'cb-groups-cr',
            'Composite reliability from the standardised loadings',
          )}
          {stat(
            (r, j) => r.reliability[j]?.ave,
            cb.constructs,
            'AVE by group',
            'cb-groups-ave',
            'Average variance extracted',
          )}
        </div>
      );
    case 'effects':
      return (
        <div className="tables">
          <Table
            title="Standardised total effects by group"
            file="cb-groups-total"
            columns={[
              'Effect',
              ...labels,
              ...(G.length === 2 ? [`Δ (${labels[1]} − ${labels[0]})`] : []),
            ]}
            rows={cb.constructs.flatMap((a, i) =>
              cb.constructs.flatMap((b, j) => {
                const v = G.map((r) => r.stdTotal[i][j]);
                if (i === j || v.every((x) => Math.abs(x) < 1e-12)) return [];
                const row: Row = [
                  c(`${a} → ${b}`),
                  ...v.map((x) => c(x)),
                  ...(G.length === 2 ? [c(v[1] - v[0])] : []),
                ];
                return [row];
              }),
            )}
            note="Standardised, so differences also reflect the groups’ variances."
          />
        </div>
      );
    case 'defined':
      return (
        <div className="tables">
          <Table
            title="Defined and labelled parameters by group"
            file="cb-groups-defined"
            columns={cols}
            rows={rows(
              (e) => e.kind === 'defined' || e.kind === 'new' || !!e.label,
              (e) =>
                e.kind === 'defined' || e.kind === 'new'
                  ? e.lhs
                  : `${e.label}: ${e.lhs} ${e.op} ${e.rhs}`,
            )}
            note={note}
          />
        </div>
      );
    default:
      return null;
  }
}

export function CbTab({
  tab,
  cb,
  boot,
  compare = false,
}: {
  tab: CbTabId;
  cb: CbResult;
  boot: BootstrapResult | null;
  compare?: boolean;
}) {
  if (compare && cb.groups && !cb.groups.levels) {
    if (['paths', 'loadings', 'variances', 'reliability', 'effects', 'defined'].includes(tab))
      return <GroupCompare tab={tab} cb={cb} />;
    if (tab === 'fit' || tab === 'invariance' || tab === 'modindices')
      return <CbTab tab={tab} cb={cb} boot={boot} />;
    // Tabs without a parameter list (matrices, the bootstrap, moderation): each group after the other.
    return (
      <div className="tables">
        {cb.groups.results.map((r, i) => (
          <div key={i}>
            <div className="table-tools">
              <h3>Group {cb.groups!.labels[i]}</h3>
            </div>
            <CbTab
              tab={tab}
              cb={{
                ...r,
                groups: cb.groups,
                groupIndex: i,
                modindices: cb.modindices,
                wald: cb.wald,
              }}
              boot={i === cb.groupIndex ? boot : null}
            />
          </div>
        ))}
      </div>
    );
  }
  switch (tab) {
    case 'fit':
      return <Fit cb={cb} />;
    case 'paths':
      return <Paths cb={cb} boot={boot} />;
    case 'loadings':
      return (
        <>
          <LiveOnly>
            <CbNegativeLoadings cb={cb} />
          </LiveOnly>
          <Loadings cb={cb} />
        </>
      );
    case 'variances':
      return <Variances cb={cb} />;
    case 'effects':
      return <Effects cb={cb} boot={boot} />;
    case 'defined':
      return <Defined cb={cb} />;
    case 'moderation':
      return <Moderation cb={cb} />;
    case 'reliability':
      return <Reliability cb={cb} />;
    case 'discriminant':
      return <Discriminant cb={cb} />;
    case 'residuals':
      return <Residuals cb={cb} />;
    case 'modindices':
      return <ModIndices cb={cb} />;
    case 'invariance':
      return <Invariance cb={cb} />;
    case 'bootstrap':
      return <BootstrapTab boot={boot} std />;
  }
}
