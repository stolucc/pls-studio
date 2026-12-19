// Four groups' covariance matrices and lavaan's fit of one factor to their pooled within-group matrix, with N − G
// degrees of freedom (Muthén 1994): reference.json, written by scripts/validation/pooled_within.R. χ² and standard
// errors use N − G = 176; lavaan's log-likelihood, AIC and BIC use its sample.nobs, N − G + 1 = 177.

import { momentsOfGroups } from '../../../data/moments';
import type { Dataset, ModelSpec, MomentGroup } from '../../types';
import ref from './reference.json';

export const GROUPS: MomentGroup[] = ref.groups;

export const data: Dataset = {
  names: ['x1', 'x2', 'x3', 'x4'],
  cols: [],
  moments: momentsOfGroups(GROUPS),
};

export const spec: ModelSpec = {
  constructs: [{ name: 'f', type: 'factor', mode: 'A', indicators: ['x1', 'x2', 'x3', 'x4'] }],
  paths: [],
};

/** lavaan's free parameters: lhs, op, rhs, estimate, standard error. */
export const LAVAAN: [string, string, string, number, number][] = ref.estimates.map((e) => [
  e.lhs,
  e.op,
  e.rhs,
  e.est,
  e.se,
]);

/** lavaan's χ², df and fit indices. */
export const LAVAAN_FIT = ref.fit;

/** The note both engines give (src/data/moments.ts pooledNote; lavaan.R the same text). */
export const NOTE =
  'Pooled within 4 groups (N = 180): χ² and standard errors use N − G = 176 degrees of freedom ' +
  "with the Wishart likelihood, as each group's mean used one (Muthén 1994).";
