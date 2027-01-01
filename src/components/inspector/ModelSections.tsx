import { ComputeSettings, GpuSettings } from '../ComputeSettings';
import { KEEP_INADMISSIBLE_NOTE, STUDENTIZED_INNER } from '../../engine/bootstrap';
import { type Settings } from '../../model/project';
import { validateModel } from '../../model/validate';
import { useStore } from '../../store';
import { OrderedPicker } from '../OrderedPicker';
import { OrdinalSuggestion } from './OrdinalSuggestion';
import { IconAlert } from '../icons';
import { switchMethod } from '../../methodSwitch';
import { exportRScript } from '../../io';
import { processGraph } from '../../process/fromModel';
import { pooledGroups } from '../../data/moments';

// The sections of the model inspector (Inspector.tsx), each reading the store for what it shows.

/** A numeric setting, clamped to [min, max]. */
function NumField({
  label,
  field: key,
  min,
  max,
  step = 1,
}: {
  label: string;
  field: keyof Settings;
  min: number;
  max: number;
  step?: number;
}) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="field">
      <label>{label}</label>
      <input
        className="input num"
        type="number"
        min={min}
        max={max}
        step={step}
        value={settings[key] as number}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v))
            setSettings({ [key]: Math.min(max, Math.max(min, v)) } as Partial<Settings>);
        }}
      />
    </div>
  );
}

const ESTIMATORS: { id: Settings['estimator']; label: string; hint: string }[] = [
  {
    id: 'ML',
    label: 'maximum likelihood',
    hint: 'Normal-theory ML; standard errors from the expected information, or the observed when missing values are fitted by full-information ML (lavaan’s defaults).',
  },
  {
    id: 'MLM',
    label: 'robust, Satorra–Bentler',
    hint: 'ML estimates, robust (sandwich) standard errors and the Satorra–Bentler scaled χ². For non-normal continuous data.',
  },
  {
    id: 'MLMV',
    label: 'robust, mean- and variance-adjusted',
    hint: 'ML estimates, robust standard errors and a scaled-and-shifted χ²; better small-sample behaviour than MLM.',
  },
  {
    id: 'MLR',
    label: 'robust, Huber–White sandwich',
    hint: 'ML estimates, observed-information sandwich standard errors and the Yuan–Bentler scaled χ² (Mplus variant).',
  },
  {
    id: 'WLS',
    label: 'distribution-free (ADF / AGLS)',
    hint: 'Browne’s asymptotically distribution-free estimator (EQS’s AGLS, lavaan’s WLS): weights from the fourth-order moments of the data, so no normality is assumed; needs large samples (several hundred cases or more). Raw data, or a covariance matrix with its NACOV matrix.',
  },
  {
    id: 'GLS',
    label: 'generalised least squares',
    hint: 'Weights residuals by S⁻¹. Uses the unbiased covariance matrix.',
  },
  {
    id: 'WLSMV',
    label: 'robust weighted least squares',
    hint: 'Diagonally weighted least squares on polychoric correlations, with robust standard errors and a mean- and variance-adjusted χ² (Muthén; lavaan). The estimator for ordinal indicators (mark them with right-click → Treat as ordinal). Needs the R engine.',
  },
  {
    id: 'RML',
    label: 'robust ML, case-weighted (rsem)',
    hint: 'Yuan & Zhang’s robust ML: atypical cases are down-weighted (Huber-type weights) in the means and covariances, which are estimated by EM using every case with missing values; the model is fitted to them by ML with robust standard errors and the rescaled χ² (TRML). For outliers and heavy tails. One group of continuous indicators; needs the R engine.',
  },
  {
    id: 'ULS',
    label: 'unweighted least squares',
    hint: 'Unweighted residuals. As lavaan: sandwich standard errors under normal theory (robust.sem.nt) and Browne’s residual-based χ² with its p-value (browne.residual.nt).',
  },
  {
    id: '2SLS',
    label: 'MIIV two-stage least squares',
    hint: 'Bollen’s model-implied instrumental variables: each equation estimated separately by 2SLS, robust to misspecification in other equations, with a Sargan test per equation. Variances and covariances are estimated afterwards with the coefficients held fixed (as MIIVsem’s var.cov), which gives standardised values; there is no global fit test.',
  },
];

/** Checks: the issues validateModel finds, each selecting its construct; some offer a fix. */
export function ModelChecks() {
  const model = useStore((s) => s.model);
  const data = useStore((s) => s.data);
  const settings = useStore((s) => s.settings);
  const select = useStore((s) => s.select);
  const issues = validateModel(model, data, settings);
  const readOnlyChecks = useStore((s) => s.cloud?.role === 'viewer');
  return (
    <div className="section">
      <div className="section-title">Checks</div>
      {issues.length === 0 ? (
        <div className="hint">No problems found. Ready to calculate.</div>
      ) : (
        issues.map((iss, k) => (
          <div
            key={k}
            className={`issue ${iss.level}${iss.constructId ? ' clickable' : ''}`}
            onClick={() => iss.constructId && select('construct', iss.constructId)}
          >
            <IconAlert size={14} /> <span>{iss.message}</span>
            {iss.action === 'count-integration' && (
              <span className="issue-actions">
                <button
                  className="btn sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    void import('../../analyses/quadml').then((m) => m.openDiagramIntegration());
                  }}
                >
                  Estimate by integration
                </button>
              </span>
            )}
            {iss.action === 'exogenous-correlations' && !readOnlyChecks && (
              <span className="issue-actions">
                <button
                  className="btn sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    useStore.getState().resolveExogenousCorrelations(true);
                  }}
                >
                  Correlate them
                </button>
                <button
                  className="btn sm ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    useStore.getState().resolveExogenousCorrelations(false);
                  }}
                >
                  Keep uncorrelated
                </button>
              </span>
            )}
          </div>
        ))
      )}
    </div>
  );
}

/**
 * Direct effects on indicators (CB-SEM; from syntax or a project file), each removable with a
 * click. Shown under every method, so that a model switched away from CB-SEM can drop them.
 */
export function IndicatorPathsSection() {
  const model = useStore((s) => s.model);
  const removeIndicatorPaths = useStore((s) => s.removeIndicatorPaths);
  const nm = (id: string) => model.constructs.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="section">
      <div className="section-title">Direct effects on indicators</div>
      {(model.indicatorPaths ?? []).map((p) => (
        <div className="ind" key={p.id}>
          <span>
            {nm(p.from)} → {p.to}
          </span>
          <span />
          <button
            className="btn sm ghost always"
            onClick={() => removeIndicatorPaths([p.id])}
            title="Remove this direct effect"
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}

/** CB-SEM: covariances fixed at zero (not drawn), each freed again with a click. */
export function ZeroCovariances() {
  const model = useStore((s) => s.model);
  const deleteItems = useStore((s) => s.deleteItems);
  return (
    <div className="section">
      <div className="section-title">Covariances fixed at zero</div>
      <div className="hint" style={{ marginBottom: 6 }}>
        Not drawn: in a path diagram, no arrow means zero. Exogenous constructs otherwise covary
        freely.
      </div>
      {(model.correlations ?? [])
        .filter((k) => k.zero)
        .map((k) => {
          const nm = (id: string) => model.constructs.find((c) => c.id === id)?.name ?? id;
          return (
            <div className="ind" key={k.id}>
              <span>
                {nm(k.a)} ↔ {nm(k.b)}
              </span>
              <span />
              <button
                className="btn sm ghost always"
                onClick={() => deleteItems([], [], [], [k.id])}
                title="Let them covary freely again"
              >
                Free
              </button>
            </div>
          );
        })}
    </div>
  );
}

const METHOD_HINT: Record<Settings['method'], string> = {
  pls: 'Variance-based: common factors and composites. Turn on PLSc for consistent estimates of common-factor models.',
  process:
    'Conditional process analysis (Hayes): mediation, moderation and moderated mediation with observed variables or scale means, one OLS regression per outcome, bootstrap confidence intervals for indirect effects.',
  cbsem: 'Covariance-based SEM. Common factors only; first loading of each factor fixed to 1.',
};

/** Method: PLS-SEM, CB-SEM or CPA. */
export function MethodChoice() {
  const settings = useStore((s) => s.settings);
  const pls = settings.method === 'pls';
  const proc = settings.method === 'process';
  return (
    <div className="section">
      <div className="section-title">Method</div>
      <div className="segmented">
        <button className={pls ? 'on' : ''} onClick={() => void switchMethod('pls')}>
          PLS-SEM
        </button>
        <button
          className={settings.method === 'cbsem' ? 'on' : ''}
          onClick={() => void switchMethod('cbsem')}
        >
          CB-SEM
        </button>
        <button className={proc ? 'on' : ''} onClick={() => void switchMethod('process')}>
          CPA
        </button>
      </div>
      <div className="hint" style={{ marginTop: 8 }}>
        {METHOD_HINT[settings.method]}
      </div>
    </div>
  );
}

/** Conditional process analysis: calculated by manymome. */
export function ProcessEngine({ where }: { where: string }) {
  return (
    <div className="section">
      <div className="section-title">Calculated by</div>
      <div className="hint">
        manymome (Cheung &amp; Cheung, 2024), running {where}: OLS regressions (lm), the percentile
        bootstrap of indirect effects and conditional effects at moderator values. Every numbered
        model was checked against PROCESS for R on the same data. Your data never leave this
        computer.
      </div>
      <button
        className="btn sm"
        style={{ marginTop: 8 }}
        onClick={() => void exportRScript()}
        title="Download the R script for this analysis (data embedded): exactly what runs here. Open it in R or RStudio to reproduce the results."
      >
        Export R script
      </button>
    </div>
  );
}

const HOC_APPROACH = {
  two_stage: {
    label: 'Two-stage',
    hint: 'Disjoint two-stage (Sarstedt et al., 2019): the first-order constructs are estimated without the second-order construct; their scores are then its indicators. cSEM’s .approach_2ndorder = "2stage", seminr’s two_stage.',
  },
  embedded: {
    label: 'Embedded two-stage',
    hint: 'Embedded two-stage (Ringle, Sarstedt & Straub, 2012): the first stage uses the repeated indicators, so the second-order construct is in the model from the start; its dimensions’ scores are then its indicators. cSEM’s .approach_2ndorder = "mixed"; not in seminr.',
  },
  repeated: {
    label: 'Repeated indicators',
    hint: 'Repeated indicators (Lohmöller, 1989; Becker, Klein & Wetzels, 2012): the dimensions’ indicators also measure the second-order construct. Formed by its dimensions, it is predicted by them, which absorbs its antecedents (R² near 1): draw paths from the antecedents to the dimensions too (the extended approach) and read their total effects, or use a two-stage approach. Reflected in its dimensions, it predicts them (reflective-reflective type). Written out as on cSEM’s help page (indicators copied) and as a seminr composite of the repeated items.',
  },
};

/** PLS-SEM: the approach for second-order constructs. */
export function HocApproach() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const constructs = useStore((s) => s.model.constructs);
  const hocs = constructs.filter((c) => c.components?.length);
  const update = useStore((s) => s.updateConstruct);
  return (
    <div className="section">
      <div className="section-title">Second-order constructs</div>
      <div className="segmented" role="radiogroup" aria-label="Second-order approach">
        {(['two_stage', 'embedded', 'repeated'] as const).map((id) => (
          <button
            key={id}
            role="radio"
            aria-checked={settings.hocApproach === id}
            className={settings.hocApproach === id ? 'on' : ''}
            onClick={() => setSettings({ hocApproach: id })}
          >
            {HOC_APPROACH[id].label}
          </button>
        ))}
      </div>
      <div className="hint" style={{ marginTop: 6 }}>
        {settings.hocApproach === 'two_stage' || settings.hocApproach === 'embedded'
          ? HOC_APPROACH[settings.hocApproach].hint
          : HOC_APPROACH.repeated.hint}
      </div>
      {settings.hocApproach === 'repeated' &&
        hocs.map((c) => (
          <div key={c.id} style={{ marginTop: 8 }}>
            <div className="hint">{c.name}: its dimensions</div>
            <div
              className="segmented"
              role="radiogroup"
              aria-label={`How ${c.name} relates to its dimensions`}
            >
              {(
                [
                  [undefined, 'Form it (dimensions → construct)'],
                  ['reflective', 'Reflect it (construct → dimensions)'],
                ] as const
              ).map(([dir, label]) => (
                <button
                  key={label}
                  role="radio"
                  aria-checked={c.hocDirection === dir}
                  className={c.hocDirection === dir ? 'on' : ''}
                  onClick={() => update(c.id, { hocDirection: dir })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
    </div>
  );
}

/** What the chosen engine (or R package) computes, and where it runs. */
function engineHint(settings: Settings, where: string): string {
  if (settings.engine === 'builtin')
    return 'PLS Studio’s own implementation, validated against the R packages. Instant, no download.';
  if (settings.method === 'pls') {
    if (settings.plsPackage === 'cSEM')
      return `cSEM (Rademaker & Schuberth), running ${where}: PLS, PLSc, composites, bootstrapping, the model fit test and IPMA. Interactions use cSEM’s products of construct scores.`;
    const bootstrap = where.startsWith('in desktop')
      ? 'seminr bootstraps on all cores.'
      : 'seminr’s bootstrap needs worker processes, so bootstrap with cSEM here (or export the script).';
    return (
      `seminr (Ray, Danks & Calero Valdez), running ${where}: PLS, PLSc for reflective constructs, two-stage interactions. ` +
      `No model-fit statistics; path and factor schemes only. ${bootstrap} The fit test and IPMA use cSEM.`
    );
  }
  if (settings.estimator === '2SLS')
    return `MIIVsem (Fisher, Bollen, Gates & Rönkkö), running ${where}.`;
  return `lavaan (Rosseel), running ${where}, including bootstrapping (bootstrapLavaan).`;
}

/** Calculated by: R packages (which) or the built-in engine. */
export function EngineChoice({ where }: { where: string }) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const pls = settings.method === 'pls';
  return (
    <div className="section" data-tour="engine-choice">
      <div className="section-title">Calculated by</div>
      <div className="segmented" role="radiogroup" aria-label="Calculation engine">
        <button
          role="radio"
          aria-checked={settings.engine === 'r'}
          className={settings.engine === 'r' ? 'on' : ''}
          onClick={() => setSettings({ engine: 'r' })}
        >
          R packages
        </button>
        <button
          role="radio"
          aria-checked={settings.engine === 'builtin'}
          className={settings.engine === 'builtin' ? 'on' : ''}
          onClick={() => setSettings({ engine: 'builtin' })}
        >
          Built-in
        </button>
      </div>
      {settings.engine === 'r' && pls && (
        <div
          className="segmented"
          role="radiogroup"
          aria-label="PLS package"
          style={{ marginTop: 8 }}
        >
          {(['cSEM', 'seminr'] as const).map((p) => (
            <button
              key={p}
              role="radio"
              aria-checked={settings.plsPackage === p}
              className={settings.plsPackage === p ? 'on' : ''}
              onClick={() => setSettings({ plsPackage: p })}
            >
              {p}
            </button>
          ))}
        </div>
      )}
      {settings.engine === 'r' && pls && settings.plsPackage === 'cSEM' && (
        <>
          <div
            className="hint"
            style={{ marginTop: 8 }}
            title="cSEM's .approach_weights: PLS path modeling uses each construct's own mode (Inspector, Outer weights); the others weight every construct the same way"
          >
            Weighting approach (all constructs, cSEM)
          </div>
          <div
            className="segmented"
            role="radiogroup"
            aria-label="Weighting approach (all constructs, cSEM)"
            style={{ marginTop: 4 }}
          >
            {(
              [
                ['PLS-PM', 'PLS-PM', 'Partial least squares path modeling'],
                [
                  'GSCA',
                  'GSCA',
                  'Generalized structured component analysis (Hwang & Takane 2004): weights from one global least-squares criterion; with PLSc on, GSCAm for common factors',
                ],
                [
                  'PCA',
                  'PCA',
                  'Principal component analysis: each construct is the first principal component of its indicators',
                ],
                [
                  'unit',
                  'Sum scores',
                  'Sum-score regression: each construct is the (standardised) sum of its indicators, then regressions among them',
                ],
                [
                  'MAXVAR',
                  'MAXVAR',
                  'Kettenring (1971) MAXVAR: weights from the generalised canonical correlation of all blocks, ignoring the structural model; Schuberth, Henseler & Dijkstra (2018) use it for confirmatory composite analysis',
                ],
              ] as const
            ).map(([id, l, tip]) => (
              <button
                key={id}
                role="radio"
                aria-checked={settings.plsApproach === id}
                className={settings.plsApproach === id ? 'on' : ''}
                onClick={() => setSettings({ plsApproach: id })}
                title={tip}
              >
                {l}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="hint" style={{ marginTop: 8 }}>
        {engineHint(settings, where)}
        {settings.engine === 'r' &&
          ' The first calculation loads the packages; your data never leave this computer. Monte Carlo simulation also runs in R (lavaan::simulateData, cSEM, lavaan).'}
      </div>
      {settings.engine === 'r' && <ComputeSettings />}
      {settings.engine === 'builtin' && pls && <GpuSettings />}
      <button
        className="btn sm"
        style={{ marginTop: 8 }}
        onClick={() => void exportRScript()}
        title="Download the R script for this model (data embedded): exactly what the R engine runs. Open it in R or RStudio to reproduce the results."
      >
        Export R script
      </button>
    </div>
  );
}

/** CB-SEM: latent interactions by product indicators, LMS or QML. */
function interactionHint(interaction: Settings['interaction']): string {
  if (interaction === 'product')
    return 'Products of mean-centred indicators (Marsh, Wen & Hau, 2004), estimated by lavaan with the usual fit statistics.';
  if (interaction === 'lms')
    return 'Latent moderated structural equations (Klein & Moosbrugger, 2000; modsem): maximum likelihood for the latent product itself, without product indicators; usually the most efficient. Fit statistics are for the model without the interaction.';
  return 'Quasi-maximum likelihood (Klein & Muthén, 2007; modsem): close to LMS, more robust to non-normal indicators. Fit statistics are for the model without the interaction.';
}

export function LatentInteractions() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="section">
      <div className="section-title">Latent interactions</div>
      <div className="segmented">
        {(
          [
            ['product', 'Product indicators'],
            ['lms', 'LMS'],
            ['qml', 'QML'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className={settings.interaction === id ? 'on' : ''}
            onClick={() => setSettings({ interaction: id })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="hint" style={{ marginTop: 8 }}>
        {interactionHint(settings.interaction)}
        {settings.interaction !== 'product' &&
          ' Bootstrap: cases are resampled and the model refitted with modsem, which is slow (LMS: seconds per sample); try 200 samples first.'}
      </div>
    </div>
  );
}

/** CB-SEM: the estimator and its options (information, parameterisation, WLSMV standard errors, χ² convention, baseline). */
export function EstimatorOptions() {
  const model = useStore((s) => s.model);
  const data = useStore((s) => s.data);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const setInformation = useStore((s) => s.setInformation);
  const setParameterization = useStore((s) => s.setParameterization);
  const setWlsmvTest = useStore((s) => s.setWlsmvTest);
  const setWlsmvSe = useStore((s) => s.setWlsmvSe);
  const setMimic = useStore((s) => s.setMimic);
  const setBaseline = useStore((s) => s.setBaseline);
  const setConvention = useStore((s) => s.setConvention);
  const setLisrelC2 = useStore((s) => s.setLisrelC2);
  const setAmosCmin = useStore((s) => s.setAmosCmin);
  const setAmosSe = useStore((s) => s.setAmosSe);
  const setUlsWeights = useStore((s) => s.setUlsWeights);
  const readOnlyChecks = useStore((s) => s.cloud?.role === 'viewer');
  let sampleSizeConvention: 'lavaan' | 'wishart' | 'asGiven' = 'lavaan';
  if (model.likelihood === 'wishart') sampleSizeConvention = 'wishart';
  else if (model.sampleCovRescale === false) sampleSizeConvention = 'asGiven';
  return (
    <div className="section">
      <div className="section-title">Estimator</div>
      <select
        className="select"
        value={settings.estimator}
        onChange={(e) => setSettings({ estimator: e.target.value as Settings['estimator'] })}
      >
        {ESTIMATORS.map((e) => (
          <option key={e.id} value={e.id}>
            {e.id} — {e.label}
          </option>
        ))}
      </select>
      <div className="hint" style={{ marginTop: 8 }}>
        {ESTIMATORS.find((e) => e.id === settings.estimator)?.hint}
      </div>
      <OrdinalSuggestion disabled={readOnlyChecks} />
      {settings.estimator === 'ML' && (
        <div className="field" style={{ marginTop: 8 }}>
          <label htmlFor="cb-information">Standard errors</label>
          <select
            id="cb-information"
            className="select"
            value={model.information ?? 'default'}
            disabled={readOnlyChecks}
            onChange={(e) =>
              setInformation(
                e.target.value === 'observed' || e.target.value === 'expected'
                  ? e.target.value
                  : null,
              )
            }
          >
            <option value="default">lavaan’s default</option>
            <option value="expected">Expected information</option>
            <option value="observed">Observed information (Mplus)</option>
          </select>
          <div className="hint">
            lavaan’s default is the expected information, but the observed (the second derivatives
            of the log-likelihood) when missing values are fitted by full-information ML, also with
            complete data: only the observed is valid when values are missing at random (Savalei
            2010). Estimates and χ² are the same; standard errors differ slightly.
          </div>
        </div>
      )}
      {(model.ordered?.length ?? 0) > 0 && (
        <div className="field" style={{ marginTop: 8 }}>
          <label htmlFor="cb-parameterization">Ordinal indicators: parameterisation</label>
          <select
            id="cb-parameterization"
            className="select"
            disabled={readOnlyChecks}
            value={model.parameterization ?? 'delta'}
            onChange={(e) => setParameterization(e.target.value === 'theta' ? 'theta' : null)}
          >
            <option value="delta">Delta (default): scale factors</option>
            <option value="theta">Theta: residual variances</option>
          </select>
          <div className="hint">
            How the latent response behind each ordinal indicator is scaled. Delta fixes its total
            variance at 1; theta fixes its residual variance at 1, so residual variances can be held
            or freed (right-click an indicator), as in Mplus PARAMETERIZATION = THETA. The fit is
            the same; the scale of the estimates differs.
          </div>
        </div>
      )}
      {settings.estimator === 'WLSMV' && (
        <div className="field" style={{ marginTop: 8 }}>
          <label htmlFor="cb-wlsmv-se">Standard errors</label>
          <select
            id="cb-wlsmv-se"
            className="select"
            disabled={readOnlyChecks}
            value={model.wlsmvSe ?? 'mplus'}
            onChange={(e) => setWlsmvSe(e.target.value === 'lavaan' ? 'lavaan' : null)}
          >
            <option value="mplus">Mplus / classic WLSMV (default)</option>
            <option value="lavaan">lavaan 0.7 (observed information)</option>
          </select>
          <div className="hint">
            {model.wlsmvSe === 'lavaan'
              ? 'lavaan 0.7’s default: the observed information (the Hessian) in the sandwich’s bread, and the covariance matrix of the estimates divided by N − G. Estimates and the test statistic are the same; the standard errors differ from Mplus’s, in models with covariates or exploratory rotations by up to several times.'
              : 'As Mplus and lavaan up to 0.7-1 (Muthén, du Toit & Spisic 1997): the expected information (Δ′WΔ)⁻¹ in the sandwich (information.bread = “expected”) and the covariance matrix of the estimates divided by N. Estimates and the test statistic do not change. With sampling clusters or weights lavaan’s own standard errors are kept.'}
          </div>
          <label className="check" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={model.mimic === 'Mplus'}
              disabled={readOnlyChecks}
              onChange={(e) => setMimic(e.target.checked ? 'Mplus' : null)}
            />
            <span>
              Test statistic as Mplus
              <br />
              <span className="hint">
                lavaan’s mimic = “Mplus” (with gamma.vcov.mplus = FALSE): the mean- and
                variance-adjusted χ² Mplus prints, and Mplus’s handling of covariates with mixed
                continuous and ordinal outcomes; estimates can move in the third decimal. With
                groups the options mimic sets for the test statistic are written out (mimic itself
                would also hold loadings and thresholds equal in a configural model), so the groups’
                equalities stay those chosen here.
              </span>
            </span>
          </label>
          <label htmlFor="cb-wlsmv-test" style={{ marginTop: 8 }}>
            Test statistic
          </label>
          <select
            id="cb-wlsmv-test"
            className="select"
            disabled={readOnlyChecks}
            value={model.wlsmvTest ?? 'scaledShifted'}
            onChange={(e) =>
              setWlsmvTest(e.target.value === 'meanVariance' ? 'meanVariance' : null)
            }
          >
            <option value="scaledShifted">Scaled and shifted (Mplus 6+, lavaan)</option>
            <option value="meanVariance">Mean- and variance-adjusted (Mplus 5)</option>
          </select>
          <div className="hint">
            {model.wlsmvTest === 'meanVariance'
              ? 'The χ² of Mplus 5 and earlier (Satterthwaite’s correction): scaled to match the mean and variance of a χ² whose degrees of freedom are estimated as the integer closest to tr(M)² / tr(M²) (Asparouhov & Muthén 2010, eqs. 2–3), with Mplus’s handling of the statistic (lavaan test = “mean.var.adjusted” with mimic = “Mplus”). CFI, TLI and RMSEA follow from it. One group. Byrne (2012, Table 5.3): χ² = 200.504 on 82 df.'
              : 'Mplus 6 and later, and lavaan’s WLSMV: the χ² scaled and shifted to the model’s own degrees of freedom (Asparouhov & Muthén 2010). Estimates and standard errors do not depend on the test statistic.'}
          </div>
        </div>
      )}
      {pooledGroups(data?.moments) > 0 && !model.multigroup && (
        <div className="field" style={{ marginTop: 8 }}>
          <div className="section-title">Sample size in χ²</div>
          <div className="hint">
            The dataset pools {pooledGroups(data?.moments)} groups’ matrices within groups: χ² and
            standard errors use N − G = {data!.moments!.n - pooledGroups(data?.moments)} degrees of
            freedom with the Wishart likelihood, as each group’s mean used one (Muthén 1994). N
            stays {data!.moments!.n}, the number of cases. A multiple-group model fits each group’s
            own matrix instead.
          </div>
        </div>
      )}
      {['ML', 'MLM', 'MLMV', 'MLR'].includes(settings.estimator) &&
        !(pooledGroups(data?.moments) > 0 && !model.multigroup) && (
          <div className="field" style={{ marginTop: 8 }}>
            <label htmlFor="cb-convention">Sample size in χ²</label>
            <select
              id="cb-convention"
              className="select"
              disabled={readOnlyChecks}
              value={sampleSizeConvention}
              onChange={(e) => setConvention(e.target.value as 'lavaan' | 'wishart' | 'asGiven')}
            >
              <option value="lavaan">N (lavaan, Mplus)</option>
              <option value="wishart">N − 1, Wishart (LISREL, EQS, sem)</option>
              {data?.moments && <option value="asGiven">N, the matrix as given</option>}
            </select>
            <div className="hint">
              N − 1 is the Wishart likelihood of LISREL, EQS and the sem package; “as given” keeps
              the covariance matrix unrescaled (lavaan’s sample.cov.rescale = FALSE). Programs
              differ in whether χ² uses N or N − 1 and whether a covariance matrix is rescaled to
              its maximum-likelihood version; choose the convention of the program whose results you
              reproduce. The Wishart likelihood fits the unbiased matrix: variances differ by a
              factor near N / (N − 1), and with means or equality constraints the coefficients can
              differ slightly too. Amos fits the maximum-likelihood matrix (as N here) and takes χ²
              on N − G: tick “Also Amos’s CMIN” below.
            </div>
          </div>
        )}
      {(settings.estimator === 'ULS' || model.ulsWeights) && (
        <label className="check" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={model.ulsWeights === 'lisrel'}
            disabled={readOnlyChecks}
            onChange={(e) => setUlsWeights(e.target.checked)}
          />
          <span>
            ULS as LISREL and EQS
            <br />
            <span className="hint">
              LISREL, EQS and Bollen (1989, p. 111) minimise ½ tr[(S − Σ)²], in which each
              covariance counts twice and each variance once; lavaan weights them alike. Estimates
              differ when the variances are not fitted exactly (Bollen 1989, Table 4.3). Single
              group, no means, continuous indicators.
            </span>
          </span>
        </label>
      )}
      {(settings.estimator === 'ML' || model.lisrelC2) && (
        <label className="check" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={!!model.lisrelC2}
            disabled={readOnlyChecks}
            onChange={(e) => setLisrelC2(e.target.checked)}
          />
          <span>
            Also LISREL 8’s fit from the normal-theory χ² (C2)
            <br />
            <span className="hint">
              LISREL 8 prints two χ²: the minimum fit function χ² (the one shown above, used for CFI
              and NNFI) and the normal-theory weighted least squares χ², C2, from which it computes
              RMSEA with its interval and test of close fit, NCP, AIC, CAIC and ECVI. Tick to add
              those, as LISREL 8 prints them (Tabachnick &amp; Fidell 2013, Table 14.13: C2 =
              71.045, RMSEA .0612 beside the minimum fit χ² of 70.236). Single group, no means.
            </span>
          </span>
        </label>
      )}
      {((settings.estimator === 'ML' && model.likelihood !== 'wishart') || model.amosCmin) && (
        <label className="check" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={!!model.amosCmin}
            disabled={readOnlyChecks}
            onChange={(e) => setAmosCmin(e.target.checked)}
          />
          <span>
            Also Amos’s CMIN, the χ² on N − G
            <br />
            <span className="hint">
              Amos fits the maximum-likelihood covariance matrix, so its estimates are these, but
              its minimum discrepancy is C = (N − G)·F where the χ² above is N·F (IBM SPSS Amos User
              Guide, Appendix B). Tick to add CMIN with CMIN/DF, NCP, F0, RMSEA with its interval,
              PCLOSE, CFI, TLI and AIC from it, as Amos prints them (Kenny, Kashy &amp; Cook 2006:
              χ²(6) = 10.83 where N·F = 11.40). Standard errors stay those of ML with N unless
              Amos’s standard errors are ticked below. Complete data (no FIML), one level.
            </span>
          </span>
        </label>
      )}
      {((settings.estimator === 'ML' && model.likelihood !== 'wishart') || model.amosSe) && (
        <label className="check" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={!!model.amosSe}
            disabled={readOnlyChecks}
            onChange={(e) => setAmosSe(e.target.checked)}
          />
          <span>
            Amos’s standard errors, on N − G
            <br />
            <span className="hint">
              Amos minimises C = (N − G)·F (Amos User Guide, Appendix B), so its standard errors are
              those of ML with N times √(N / (N − G)); z, p, intervals, Wald tests and the critical
              ratios for differences follow. Estimates are unchanged. Tick both Amos options to
              match Amos’s output (Example 6: SE of δ2 18.173 where ML with N gives 18.163).
              Complete data (no FIML), one level.
            </span>
          </span>
        </label>
      )}
      {(settings.estimator === 'MLM' ||
        settings.estimator === 'MLMV' ||
        settings.estimator === 'MLR') && (
        <label className="check" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={model.mimic === 'Mplus'}
            disabled={readOnlyChecks}
            onChange={(e) => setMimic(e.target.checked ? 'Mplus' : null)}
          />
          <span>
            {settings.estimator === 'MLR' ? 'Fit as Mplus' : 'Scaled χ² and fit as Mplus'}
            <br />
            <span className="hint">
              {settings.estimator !== 'MLR' && (
                <>
                  The scaling of the{' '}
                  {settings.estimator === 'MLM' ? 'Satorra–Bentler' : 'mean- and variance-adjusted'}{' '}
                  χ² (and the expected information of the robust standard errors) evaluated at the
                  sample covariances, as Mplus does (lavaan’s h1.information = “unstructured”).
                  Unticked: at the model-implied covariances, as lavaan and EQS. Estimates do not
                  change; the scaled χ², the robust fit indices and the standard errors differ
                  slightly (Brown 2015, ch. 9: Satorra–Bentler χ² 10.356 in Mplus, 10.136 in EQS
                  with N − 1, on the same data).{' '}
                </>
              )}
              The RMSEA’s interval and test of close fit come from the scaled χ² taken as an
              ordinary one, as Mplus prints them (lavaan’s own robust interval differs; Byrne 2012,
              Table 11.7: .000–.067).
              {settings.estimator === 'MLR'
                ? ' The SRMR is Mplus’s with the observed information: correlation residuals, variances and means as proportions (lavaan srmr_mplus; Byrne 2012, ch. 8: .093, Bentler’s .097). The χ² is already Mplus’s (Yuan–Bentler T2*).'
                : ' The SRMR is Bentler’s, as Mplus prints it with the expected information.'}
            </span>
          </span>
        </label>
      )}
      {settings.estimator !== '2SLS' && (
        <label className="check" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={model.baseline === 'independence'}
            disabled={readOnlyChecks}
            onChange={(e) => setBaseline(e.target.checked ? 'independence' : null)}
          />
          <span>
            CFI and TLI against uncorrelated variables
            <br />
            <span className="hint">
              The baseline model in which every variable is uncorrelated (LISREL’s; lavaan’s when
              the syntax writes the covariances of exogenous variables out). By default the
              covariances among exogenous observed variables stay free in the baseline, as in Mplus
              and lavaan with fixed.x. Only matters with two or more exogenous observed variables.
            </span>
          </span>
        </label>
      )}
    </div>
  );
}

/** PLS-SEM: PLSc, the inner weighting scheme and the stop criteria. */
export function PlsAlgorithm() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const hasTerms = useStore((s) => (s.model.moderations?.length ?? 0) > 0);
  return (
    <div className="section" data-tour="pls-algorithm">
      <div className="section-title">PLS algorithm</div>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.consistent}
          onChange={(e) => setSettings({ consistent: e.target.checked })}
        />
        <span>
          <b>Consistent PLS (PLSc)</b>
          <br />
          <span className="hint">
            Corrects common factors for attenuation using ρA (Dijkstra &amp; Henseler, 2015).
          </span>
        </span>
      </label>
      {settings.consistent && hasTerms && (
        <div className="field">
          <label>PLSc with interaction or quadratic terms: moments of the latent variables</label>
          <div className="segmented" role="radiogroup" aria-label="PLSc latent moments">
            {(
              [
                ['estimated', 'Estimated from the data'],
                ['normal', 'Normal'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="radio"
                aria-checked={settings.plscMoments === id}
                className={settings.plscMoments === id ? 'on' : ''}
                onClick={() => setSettings({ plscMoments: id })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="hint">
            {settings.plscMoments === 'normal'
              ? 'The covariances of the terms from the latent correlations, the latent variables taken to be jointly normal (Dijkstra & Schermelleh-Engel, 2014; cSEM .normality = TRUE). Needs every explanatory construct of such an equation exogenous; not with seminr.'
              : 'The covariances of the terms from the construct scores with their measurement error taken out, no assumption on the latent variables’ distribution (cSEM’s default).'}
          </div>
        </div>
      )}
      <div className="field">
        <label>Inner weighting scheme</label>
        <div className="segmented">
          {(['path', 'factor', 'centroid'] as const).map((s) => (
            <button
              key={s}
              className={settings.scheme === s ? 'on' : ''}
              onClick={() => setSettings({ scheme: s })}
            >
              {s[0].toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="row2">
        <NumField label="Max iterations" field="maxIter" min={10} max={10000} />
        <NumField label="Stop criterion 10^−x" field="stopExp" min={3} max={12} />
      </div>
      {settings.engine === 'builtin' && settings.plsApproach !== 'GSCA' && (
        <div className="field">
          <label>Effect size f²: R² without the path</label>
          <div className="segmented" role="radiogroup" aria-label="f² definition">
            {(
              [
                ['reestimate', 'Re-estimate the model'],
                ['regression', 'Regression on the scores'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="radio"
                aria-checked={settings.plsFSquare === id}
                className={settings.plsFSquare === id ? 'on' : ''}
                onClick={() => setSettings({ plsFSquare: id })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="hint">
            {settings.plsFSquare === 'regression'
              ? 'The endogenous construct regressed on its other predictors with the full model’s construct correlations, as cSEM and ADANCO (Henseler 2021).'
              : 'The whole model re-estimated without the path, as seminr (Hair et al.).'}{' '}
            With the R engine, f² follows the package.
          </div>
        </div>
      )}
      <div className="field">
        <label>Fit: logarithm of d_G</label>
        <div className="segmented" role="radiogroup" aria-label="d_G logarithm">
          {(
            [
              ['ln', 'Natural (ln)'],
              ['log10', 'Base 10'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="radio"
              aria-checked={settings.plsDG === id}
              className={settings.plsDG === id ? 'on' : ''}
              onClick={() => setSettings({ plsDG: id })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="hint">
          {settings.plsDG === 'log10'
            ? 'As ADANCO (Henseler 2021) and cSEM print it.'
            : 'As Dijkstra & Henseler (2015) define it; ADANCO and cSEM use base 10, which gives a value (ln 10)² ≈ 5.30 times smaller.'}
        </div>
      </div>
      <div className="field">
        <label>Fit: definition of the GFI</label>
        <div className="segmented" role="radiogroup" aria-label="GFI definition">
          {(
            [
              ['ULS', 'ULS'],
              ['ML', 'ML'],
              ['GLS', 'GLS'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="radio"
              aria-checked={settings.plsGfi === id}
              className={settings.plsGfi === id ? 'on' : ''}
              onClick={() => setSettings({ plsGfi: id })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="hint">{GFI_HINT[settings.plsGfi]}</div>
      </div>
    </div>
  );
}

/** What each GFI definition is (Jöreskog & Sörbom's trace forms) and who reports it. */
const GFI_HINT = {
  ULS: '1 − tr[(S − Σ̂)²] / tr(S²), as Schuberth, Rademaker & Henseler (2023) report it for composite models and as GSCA’s GFI.',
  ML: '1 − tr[(Σ̂⁻¹S − I)²] / tr[(Σ̂⁻¹S)²], Jöreskog & Sörbom’s ML GFI and cSEM’s default.',
  GLS: '1 − tr[(I − Σ̂S⁻¹)²] / p, Jöreskog & Sörbom’s GLS GFI.',
} as const;

/** Conditional process analysis: probing, counterfactual values of X, HC standard errors. */
export function ProcessOptions() {
  const model = useStore((s) => s.model);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="section">
      <div className="field">
        <label>Probe moderators at</label>
        <div className="segmented">
          <button
            className={settings.probe === 'percentiles' ? 'on' : ''}
            onClick={() => setSettings({ probe: 'percentiles' })}
          >
            16th / 50th / 84th pct.
          </button>
          <button
            className={settings.probe === 'meansd' ? 'on' : ''}
            onClick={() => setSettings({ probe: 'meansd' })}
          >
            Mean ± 1 SD
          </button>
        </div>
      </div>
      <div className="hint">
        Percentiles are PROCESS’s default. A moderator with two values is probed at both. Missing
        values: listwise deletion, as PROCESS.
      </div>
      {processGraph(model).graph?.moderations.some(
        (m) => m.by === processGraph(model).graph!.x,
      ) && (
        <div className="field" style={{ marginTop: 10 }}>
          <label>Counterfactual effects: X from … to …</label>
          <div className="row2">
            {(['xref', 'xcf'] as const).map((k) => (
              <input
                key={k}
                className="input num"
                type="number"
                step="any"
                placeholder={k === 'xref' ? 'reference (auto)' : 'counterfactual (auto)'}
                value={settings.counterfactual?.[k] ?? ''}
                onChange={(e) => {
                  const v = e.target.value === '' ? null : Number(e.target.value);
                  const cur = settings.counterfactual;
                  if (v === null || !Number.isFinite(v)) setSettings({ counterfactual: null });
                  else
                    setSettings({
                      counterfactual: {
                        xref: k === 'xref' ? v : (cur?.xref ?? 0),
                        xcf: k === 'xcf' ? v : (cur?.xcf ?? 1),
                      },
                    });
                }}
              />
            ))}
          </div>
          <div className="hint">
            X moderates its own M → Y paths: direct and indirect effects compare these two values of
            X. Empty: a binary X’s two values, otherwise its mean and one SD above.
          </div>
        </div>
      )}
      <div className="field" style={{ marginTop: 10 }}>
        <label>Standard errors of the regressions</label>
        <select
          className="select"
          value={settings.hc}
          onChange={(e) => setSettings({ hc: e.target.value as Settings['hc'] })}
        >
          <option value="none">OLS (assumes constant error variance)</option>
          <option value="HC0">HC0 (White)</option>
          <option value="HC1">HC1</option>
          <option value="HC2">HC2</option>
          <option value="HC3">HC3 (recommended; Long &amp; Ervin, 2000)</option>
          <option value="HC4">HC4 (Cribari-Neto)</option>
        </select>
      </div>
      <div className="hint">
        Heteroskedasticity-consistent standard errors (PROCESS’s hc option) for coefficients,
        conditional effects, F tests and Johnson–Neyman; bootstrap intervals of indirect effects do
        not use them. Latent-variable models use SAM’s standard errors instead.
      </div>
    </div>
  );
}

/** Missing values, and the multiple imputation options. */
function categoricalLabel(miMethod: Settings['miMethod']): string {
  if (miMethod === 'amelia') return 'Nominal (unordered categories; Amelia’s noms)';
  if (miMethod === 'joint')
    return 'Categorical (ordered; imputed through latent normal responses, Mplus’s (c))';
  return 'Categorical (imputed by logistic or multinomial regression)';
}

/** The imputation method as the hint names it; outside CB-SEM it is always mice's PMM. */
function imputerOf(settings: Settings): { name: string; how: string } {
  const method = settings.method === 'cbsem' ? settings.miMethod : undefined;
  if (method === 'amelia')
    return { name: 'Amelia', how: 'EM with bootstrapping, multivariate normal' };
  if (method === 'micenorm')
    return { name: 'mice', how: 'Bayesian normal regression, logistic for nominal columns' };
  if (method === 'joint')
    return {
      name: 'Data augmentation',
      how: 'draws from the unrestricted multivariate normal model, every 100 iterations after 1000',
    };
  return { name: 'mice', how: 'predictive mean matching' };
}

export function MissingValues() {
  const model = useStore((s) => s.model);
  const data = useStore((s) => s.data);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const imputer = imputerOf(settings);
  return (
    <div className="section">
      <div className="field">
        <label>Missing values</label>
        <select
          className="select"
          aria-label="Missing values"
          value={settings.missing}
          onChange={(e) => setSettings({ missing: e.target.value as typeof settings.missing })}
        >
          <option value="mean">Mean replacement</option>
          <option value="casewise">Casewise (listwise) deletion</option>
          {settings.method === 'cbsem' && <option value="fiml">FIML (full-information ML)</option>}
          {settings.method === 'cbsem' && (
            <option value="twostage">Two-stage (Savalei &amp; Bentler)</option>
          )}
          {settings.method === 'cbsem' && <option value="robusttwostage">Robust two-stage</option>}
          {settings.method === 'cbsem' && <option value="pairwise">Pairwise deletion</option>}
          <option value="mi">
            Multiple imputation{settings.method === 'cbsem' ? '' : ' (mice)'}
          </option>
          {settings.method !== 'cbsem' &&
            ['fiml', 'twostage', 'robusttwostage', 'pairwise'].includes(settings.missing) && (
              <option value={settings.missing} disabled>
                {settings.missing} (CB-SEM only)
              </option>
            )}
        </select>
        {settings.method === 'cbsem' && settings.missing === 'mean' && (
          <div className="hint" style={{ marginTop: 6 }}>
            CB-SEM does not use mean replacement, which shrinks variances and covariances:
            incomplete cases are deleted casewise (the results say how many). Choose FIML to use
            every observed value.
          </div>
        )}
        {settings.method === 'cbsem' && settings.missing === 'fiml' && (
          <div className="hint" style={{ marginTop: 6 }}>
            Full-information maximum likelihood uses all observed values of every case (missing at
            random); with MLR the standard errors and test are robust.
          </div>
        )}
        {settings.method === 'cbsem' &&
          (settings.missing === 'twostage' || settings.missing === 'robusttwostage') && (
            <div className="hint" style={{ marginTop: 6 }}>
              Two-stage (Savalei &amp; Bentler 2009; lavaan missing = &quot;
              {settings.missing === 'twostage' ? 'two.stage' : 'robust.two.stage'}&quot;): the
              saturated means and covariances are estimated from all observed values (EM), then the
              model is fitted to them, with standard errors and a χ² corrected for the first stage
              {settings.missing === 'robusttwostage' ? ' and robust to non-normality' : ''}. ML,
              MLR, GLS or ULS.
            </div>
          )}
        {settings.method === 'cbsem' &&
          (settings.missing === 'fiml' ||
            settings.missing === 'twostage' ||
            settings.missing === 'robusttwostage') &&
          data &&
          !data.moments && (
            <div style={{ marginTop: 8 }}>
              <OrderedPicker
                label="Auxiliary variables (inform the missing values, not in the model)"
                columns={data.names.filter(
                  (n) => !model.constructs.some((c) => c.indicators.includes(n)),
                )}
                value={(model.auxiliary ?? []).filter((a) => data.names.includes(a))}
                onChange={(aux) =>
                  useStore.getState().commit((m) => {
                    const { auxiliary: _a, ...rest } = m;
                    return aux.length ? { ...rest, auxiliary: aux } : rest;
                  })
                }
              />
              <div className="hint">
                lavaan’s aux =: with FIML each auxiliary variable is correlated with every observed
                variable of the model and with the others (saturated correlates, Graham 2003), which
                makes missing at random more plausible without changing the model or its degrees of
                freedom; with the two-stage approach, and with robust ML (rsem), they join the
                first-stage EM. Continuous columns; no ordinal indicators or clusters.
              </div>
            </div>
          )}
        {settings.method === 'cbsem' && settings.missing === 'pairwise' && (
          <div className="hint" style={{ marginTop: 6 }}>
            Pairwise deletion (lavaan missing = &quot;pairwise&quot;): each covariance from the
            cases observed on both variables. The standard errors and χ² treat the data as complete;
            prefer the two-stage approach or FIML. ML or ULS.
          </div>
        )}
        {settings.missing === 'mi' && (
          <div className="field" style={{ marginTop: 8 }}>
            <label>Imputed data sets</label>
            <input
              className="input num"
              type="number"
              min={2}
              max={200}
              value={settings.miImputations}
              onChange={(e) =>
                setSettings({
                  miImputations: Math.max(
                    2,
                    Math.min(200, Math.round(Number(e.target.value)) || 20),
                  ),
                })
              }
            />
            {settings.method === 'cbsem' && (
              <>
                <label htmlFor="mi-method" style={{ marginTop: 8 }}>
                  Imputation
                </label>
                <select
                  id="mi-method"
                  className="select"
                  value={settings.miMethod}
                  onChange={(e) =>
                    setSettings({
                      miMethod:
                        e.target.value === 'amelia' ||
                        e.target.value === 'micenorm' ||
                        e.target.value === 'joint'
                          ? e.target.value
                          : 'mice',
                    })
                  }
                >
                  <option value="mice">mice: predictive mean matching</option>
                  <option value="micenorm">mice: Bayesian normal regression</option>
                  <option value="joint">Joint H1 imputation (as Mplus)</option>
                  <option value="amelia">Amelia: EM with bootstrapping</option>
                </select>
                <div className="hint">
                  mice imputes by chained equations; the joint H1 imputation is multivariate normal
                  data augmentation, as Mplus; Amelia is EM with bootstrapping under multivariate
                  normality.
                </div>
                {data && !data.moments && (
                  <OrderedPicker
                    label="Auxiliary variables (inform the imputation, not in the model)"
                    columns={data.names.filter(
                      (n) => !model.constructs.some((c) => c.indicators.includes(n)),
                    )}
                    value={settings.miAuxiliary.filter((a) => data.names.includes(a))}
                    onChange={(miAuxiliary) =>
                      setSettings({
                        miAuxiliary,
                        miNominal: settings.miNominal.filter(
                          (x) =>
                            miAuxiliary.includes(x) ||
                            model.constructs.some((c) => c.indicators.includes(x)),
                        ),
                      })
                    }
                  />
                )}
                {((settings.miMethod === 'amelia' && settings.miAuxiliary.length > 0) ||
                  settings.miMethod === 'micenorm' ||
                  settings.miMethod === 'joint') && (
                  <div className="field">
                    <label>{categoricalLabel(settings.miMethod)}</label>
                    {(settings.miMethod === 'amelia'
                      ? settings.miAuxiliary
                      : [
                          ...new Set([
                            ...model.constructs.flatMap((c) => c.indicators),
                            ...settings.miAuxiliary,
                          ]),
                        ]
                    ).map((a) => (
                      <label className="check" key={a}>
                        <input
                          type="checkbox"
                          checked={settings.miNominal.includes(a)}
                          onChange={(e) =>
                            setSettings({
                              miNominal: e.target.checked
                                ? [...settings.miNominal, a]
                                : settings.miNominal.filter((x) => x !== a),
                            })
                          }
                        />{' '}
                        <span>{a}</span>
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}
            <div className="hint" style={{ marginTop: 6 }}>
              {imputer.name} imputes the missing values {settings.miImputations} times (
              {imputer.how}, missing at random; seed as for bootstrapping
              {settings.miAuxiliary.length && settings.method === 'cbsem'
                ? `; with ${settings.miAuxiliary.join(', ')}`
                : ''}
              );{' '}
              {settings.method === 'cbsem'
                ? 'the model is estimated in every imputed data set and pooled by Rubin’s rules (lavaan.mi), with pooled standard errors, tests and fit.'
                : 'the model is estimated in every imputed data set and the estimates are averaged; bootstrapping pools the bootstrap standard errors by Rubin’s rules.'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Bootstrapping: subsamples, seed, confidence, tails and intervals. */
function intervalHint(settings: Settings): string {
  if (settings.method === 'pls' && settings.bootInterval === 'studentized')
    return `Studentized intervals (bootstrap-t; ${STUDENTIZED_INNER} inner samples per subsample, so about ${STUDENTIZED_INNER + 1} times as long; built-in engine)`;
  if (settings.bootInterval === 'bca')
    return 'BCa intervals (bias-corrected and accelerated; the jackknife adds one refit per observation)';
  return 'Percentile intervals';
}

/** What the bootstrap covers, per method. */
const BOOTSTRAP_SCOPE: Record<Settings['method'], string> = {
  pls: ' The same subsample count is used for the fit test (HI95/HI99).',
  process:
    ' Indirect effects and indices of moderated mediation; direct and conditional effects use OLS standard errors, as PROCESS. At least 100 samples (5000 recommended for reporting).',
  cbsem: ' CB-SEM bootstraps standardised paths and indirect effects.',
};

export function Bootstrapping() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="section" data-tour="bootstrap-settings">
      <div className="section-title">Bootstrapping</div>
      <div className="row2">
        <NumField label="Subsamples" field="bootSamples" min={10} max={100000} step={100} />
        <NumField label="Random seed" field="seed" min={0} max={2 ** 31} />
      </div>
      <div className="field">
        <label>Confidence interval</label>
        <div className="segmented">
          {[0.9, 0.95, 0.99].map((c) => (
            <button
              key={c}
              className={settings.confidence === c ? 'on' : ''}
              onClick={() => setSettings({ confidence: c })}
            >
              {c * 100}%
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label>Tests</label>
        <div className="segmented">
          <button
            className={settings.bootTails !== 'one' ? 'on' : ''}
            onClick={() => setSettings({ bootTails: 'two' })}
          >
            Two-tailed
          </button>
          <button
            className={settings.bootTails === 'one' ? 'on' : ''}
            onClick={() => setSettings({ bootTails: 'one' })}
            title="For directional hypotheses: p for the direction of the estimate (half the two-tailed p), intervals from α to 1 − α"
          >
            One-tailed
          </button>
        </div>
      </div>
      <div className="field">
        <label>Intervals</label>
        <div className="segmented">
          <button
            className={
              settings.bootInterval !== 'bca' &&
              !(settings.method === 'pls' && settings.bootInterval === 'studentized')
                ? 'on'
                : ''
            }
            onClick={() => setSettings({ bootInterval: 'percentile' })}
          >
            Percentile
          </button>
          <button
            className={settings.bootInterval === 'bca' ? 'on' : ''}
            onClick={() => setSettings({ bootInterval: 'bca' })}
            title="Bias-corrected and accelerated (Efron 1987): adds a jackknife, one refit per observation"
          >
            BCa
          </button>
          {settings.method === 'pls' && (
            <button
              className={settings.bootInterval === 'studentized' ? 'on' : ''}
              onClick={() => setSettings({ bootInterval: 'studentized' })}
              title="Bootstrap-t (Efron & Tibshirani 1993): each subsample gets its own standard error from an inner bootstrap. Accurate, slow; runs in the built-in engine"
            >
              Studentized
            </button>
          )}
        </div>
      </div>
      {settings.method === 'pls' && settings.consistent && (
        <div className="field">
          <label>Inadmissible draws</label>
          <div className="segmented">
            <button
              className={settings.bootInadmissible !== 'keep' ? 'on' : ''}
              onClick={() => setSettings({ bootInadmissible: 'drop' })}
              title="Drop PLSc draws with a loading or reliability above 1 or an impossible construct correlation (cSEM's default)"
            >
              Drop
            </button>
            <button
              className={settings.bootInadmissible === 'keep' ? 'on' : ''}
              onClick={() => setSettings({ bootInadmissible: 'keep' })}
              title="Keep every draw, as matrixpls does by default (and simulations that used it); a negative ρA is taken as |ρA|"
            >
              Keep
            </button>
          </div>
        </div>
      )}
      {settings.method === 'pls' && settings.consistent && settings.bootInadmissible === 'keep' && (
        <div className="hint">{KEEP_INADMISSIBLE_NOTE}</div>
      )}
      <div className="hint">
        {intervalHint(settings)}; p-values from{' '}
        {settings.bootTails === 'one' ? 'one-tailed' : 'two-tailed'} t tests.
        {BOOTSTRAP_SCOPE[settings.method]}
      </div>
    </div>
  );
}
