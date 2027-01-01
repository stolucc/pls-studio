// PLS-SEM through cSEM or seminr (in webR). The model is translated and
// estimated by R/pls.R; this module builds the request and turns the
// package's output into the app's PlsResult, so every view works unchanged.

import type {
  Dataset,
  GfiType,
  MissingTreatment,
  ModelFit,
  ModelSpec,
  PlsDefinitions,
  PlsOptions,
  PlsResult,
} from '../engine/types';
import type { REngineInfo } from './lavaan';
import { expandCategorical } from '../engine/categorical';
import { rCall, rScript, rStrings } from './bridge';
import { rColumns, rList } from './rjson';

export type PlsPackage = 'cSEM' | 'seminr';

export interface PlsRequest {
  kind: 'pls';
  package: PlsPackage;
  missing: MissingTreatment;
  options: {
    scheme: PlsOptions['scheme'];
    consistent: boolean;
    tolerance: number;
    maxIter: number;
    approach: 'PLS-PM' | 'GSCA' | 'PCA' | 'unit' | 'MAXVAR';
    hocApproach: 'two_stage' | 'embedded' | 'repeated';
    /** d_G's logarithm (PlsOptions.dG) */
    dG: 'ln' | 'log10';
    /** PLSc with interaction terms: the explanatory terms' moments (PlsOptions.plscMoments) */
    plscMoments: 'estimated' | 'normal';
    /** The GFI's definition (PlsOptions.gfi) */
    gfi: GfiType;
  };
  data: { names: string[]; cols: (number | null)[][] };
  model: ModelSpec;
}

export function plsRequest(
  data0: Dataset,
  spec0: ModelSpec,
  options: PlsOptions,
  pkg: PlsPackage,
): PlsRequest {
  if (spec0.copulas?.length)
    throw new Error(
      'This runs through the R packages, which have no Gaussian copula term: remove the copulas from the paths first.',
    );
  if (spec0.constructs.some((c) => c.predefinedWeights))
    throw new Error(
      'This runs through the R packages, which this app calls without pre-defined weights: estimate the weights first.',
    );
  // (CB-SEM's lavaan weights its own requests; cSEM and seminr take no sampling weights: weighted PLS is the built-in engine's.)
  if (spec0.weights)
    throw new Error(
      'This runs through the R packages, which take no sampling weights (weighted PLS is the built-in engine’s): clear the sampling weights first.',
    );
  if (spec0.threeWay?.length)
    throw new Error(
      'This runs through the R packages, which this app calls for two-way interactions only: remove the moderated moderation first.',
    );
  if (data0.moments && data0.cols.length === 0)
    throw new Error('PLS needs raw data; this dataset is a covariance matrix.');
  // Categorical exogenous constructs travel as their dummy columns, a Mode B composite.
  const { data, spec } = expandCategorical(data0, spec0);
  const used = new Set(spec.constructs.flatMap((c) => c.indicators));
  return {
    kind: 'pls',
    package: pkg,
    missing: options.missing,
    ...(options.missing === 'mi' && options.mi ? { mi: options.mi } : {}),
    options: {
      scheme: options.scheme,
      consistent: !!options.consistent,
      tolerance: options.tolerance,
      maxIter: options.maxIter,
      approach: options.approach ?? 'PLS-PM',
      hocApproach: options.hocApproach ?? 'two_stage',
      dG: options.dG ?? 'ln',
      plscMoments: options.plscMoments ?? 'estimated',
      gfi: options.gfi ?? 'ULS',
    },
    data: rColumns(data, used),
    model: spec,
  };
}

const num = (v: unknown) => (typeof v === 'number' ? v : NaN);
// (every vector through rList: R sends a one-element vector as a scalar, e.g. the names of a one-construct model)
const nums = (v: unknown) => rList<unknown>(v).map(num);
const mat = (m: unknown) => rList<unknown>(m).map(nums);
const nmat = (m: unknown) =>
  rList<unknown>(m).map((r) => rList<unknown>(r).map((v) => (typeof v === 'number' ? v : null)));
const objects = (v: unknown) => rList<any>(v);

export type PlsResultR = PlsResult & { engine: REngineInfo; warnings: string[] };

/** The definitions of d_G and f² R reports (R/pls.R), when they are ones the app knows. */
function plsDefinitions(d: any): { definitions?: PlsDefinitions } {
  const dG = d?.dG;
  const fSquare = d?.fSquare;
  if ((dG === 'ln' || dG === 'log10') && (fSquare === 'reestimate' || fSquare === 'regression'))
    return { definitions: { dG, fSquare } };
  return {};
}

/** NFI and GFI as R reports them (R/pls.R ps_pls_fit_indices), when both models have them. */
function fitIndicesOf(f: any): Pick<ModelFit, 'indices'> {
  const type = f?.gfiType;
  const has = (d: any) => typeof d?.nfi === 'number' && typeof d?.gfi === 'number';
  if ((type !== 'ULS' && type !== 'ML' && type !== 'GLS') || !has(f.estimated) || !has(f.saturated))
    return {};
  const ix = (d: any) => ({ nfi: num(d.nfi), gfi: num(d.gfi) });
  return { indices: { gfiType: type, saturated: ix(f.saturated), estimated: ix(f.estimated) } };
}

/** Shape ps_pls()'s JSON into a PlsResult (null → NaN for numbers; null kept where the type allows). */
export function parsePlsOutput(raw: Record<string, any>): PlsResultR {
  const disc = (d: any) => ({ srmr: num(d?.srmr), dULS: num(d?.dULS), dG: num(d?.dG) });
  return {
    n: raw.n,
    iterations: raw.iterations,
    converged: !!raw.converged,
    constructs: rStrings(raw.constructs),
    indicators: objects(raw.indicators),
    weights: nums(raw.weights),
    loadings: nums(raw.loadings),
    pathCoef: mat(raw.pathCoef),
    hasPath: rList<unknown>(raw.hasPath).map((r) => rList<boolean>(r)),
    totalEffects: mat(raw.totalEffects),
    indirectEffects: mat(raw.indirectEffects),
    rSquared: rList<unknown>(raw.rSquared).map((v) => (typeof v === 'number' ? v : null)),
    adjRSquared: rList<unknown>(raw.adjRSquared).map((v) => (typeof v === 'number' ? v : null)),
    constructCor: mat(raw.constructCor),
    quality: objects(raw.quality).map((q) => ({
      alpha: num(q.alpha),
      rhoC: num(q.rhoC),
      rhoA: num(q.rhoA),
      ave: num(q.ave),
    })),
    ...(raw.redundancy && !Array.isArray(raw.redundancy)
      ? { redundancy: raw.redundancy as Record<string, number> }
      : {}),
    htmt: nmat(raw.htmt),
    htmt2: nmat(raw.htmt2),
    fit: {
      estimated: disc(raw.fit?.estimated),
      saturated: disc(raw.fit?.saturated),
      ...fitIndicesOf(raw.fit),
    },
    ...(raw.gscaFit
      ? {
          gscaFit: {
            fit: num(raw.gscaFit.fit),
            afit: num(raw.gscaFit.afit),
            fitm: num(raw.gscaFit.fitm),
            fits: num(raw.gscaFit.fits),
            gfi: num(raw.gscaFit.gfi),
            srmr: num(raw.gscaFit.srmr),
            npar: num(raw.gscaFit.npar),
          },
        }
      : {}),
    consistent: !!raw.consistent,
    types: rStrings(raw.types) as PlsResult['types'],
    moderations: objects(raw.moderations),
    ...(['PLS-PM', 'GSCA', 'PCA', 'unit', 'MAXVAR'].includes(raw.approach)
      ? { approach: raw.approach }
      : {}),
    ...(['two_stage', 'embedded', 'repeated'].includes(raw.hocApproach)
      ? { hocApproach: raw.hocApproach }
      : {}),
    fSquare: nmat(raw.fSquare),
    ...plsDefinitions(raw.definitions),
    vifInner: nmat(raw.vifInner),
    vifOuter: nums(raw.vifOuter),
    scores: rList<unknown>(raw.scores).map((c) => Float64Array.from(nums(c))),
    droppedRows: raw.droppedRows ?? 0,
    warnings: rStrings(raw.warnings),
    notes: rStrings(raw.notes),
    engine: raw.engine,
    ...(typeof raw.imputations === 'number' ? { imputations: raw.imputations } : {}),
    ...(raw.imputationMethod === 'mice' || raw.imputationMethod === 'micenorm'
      ? { imputationMethod: raw.imputationMethod }
      : {}),
    ...(Array.isArray(raw.ordinal) && raw.ordinal.length ? { ordinal: rStrings(raw.ordinal) } : {}),
    ...(Array.isArray(raw.higherOrder) && raw.higherOrder.length
      ? {
          higherOrder: (raw.higherOrder as any[]).map((h) => ({
            construct: Number(h.construct),
            component: Number(h.component),
            loading: num(h.loading),
            weight: num(h.weight),
          })),
        }
      : {}),
  };
}

/** The R packages: the PLS package, with mice for multiple imputation. */
export const plsPackages = (pkg: PlsPackage, options: Pick<PlsOptions, 'missing'>) => {
  if (options.missing !== 'mi') return pkg;
  return pkg === 'cSEM' ? 'cSEMMi' : 'seminrMi';
};

export async function estimatePlsR(
  data: Dataset,
  spec: ModelSpec,
  options: PlsOptions,
  pkg: PlsPackage,
): Promise<PlsResultR> {
  return parsePlsOutput(
    await rCall<Record<string, any>>(
      'ps_pls',
      plsRequest(data, spec, options, pkg),
      plsPackages(pkg, options),
    ),
  );
}

/** The self-contained R script (data embedded) that estimatePlsR runs. */
export function plsScriptR(
  data: Dataset,
  spec: ModelSpec,
  options: PlsOptions,
  pkg: PlsPackage,
): Promise<string> {
  return rScript('ps_pls', plsRequest(data, spec, options, pkg), plsPackages(pkg, options));
}
