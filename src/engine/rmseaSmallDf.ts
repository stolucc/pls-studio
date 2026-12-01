// The RMSEA of a correctly specified model (Kenny, Kaniskan & McCoach 2015, Sociological Methods & Research 44(3)):
// with χ² distributed exactly as χ²(df), the sample RMSEA √(max(χ² − df, 0) / (df (N − 1))) exceeds a cutoff c with
// probability P(χ²(df) > df [(N − 1) c² + 1]) (their Equation 2). Programs that divide by N instead (lavaan, Mplus)
// give P(χ²(df) > df (N c² + 1)).

import { chisqCdf } from './stats';

export type RmseaDivisor = 'n-1' | 'n';

/** P(RMSEA > c) for a correct model with df degrees of freedom and N cases. */
export function pRmseaAbove(df: number, n: number, c: number, divisor: RmseaDivisor = 'n-1') {
  const m = divisor === 'n-1' ? n - 1 : n;
  return 1 - chisqCdf(df * (m * c * c + 1), df);
}

/** The χ² at which the RMSEA equals c. */
export const chisqAtRmsea = (df: number, n: number, c: number, divisor: RmseaDivisor = 'n-1') =>
  df * ((divisor === 'n-1' ? n - 1 : n) * c * c + 1);

/** Kenny et al.'s design: the sample sizes and degrees of freedom of Tables 1 and 2. */
export const KENNY_N = [50, 100, 200, 400, 600, 1000];
export const KENNY_DF = [1, 2, 3, 5, 10, 20, 50];
