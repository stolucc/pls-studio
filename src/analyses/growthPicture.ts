// The growth card's model on the Model tab: the lavaan model its form writes (the same lines R/longitudinal.R fits:
// growth factors with the time scores as loadings, covariates, time-varying covariates, distal outcomes) or the
// card's own lavaan syntax, drawn and described.

import { lavaanPicture, type LavaanPicture } from './lavaanPicture';

export interface GrowthPictureInput {
  measures: string[];
  times: number[];
  shape: 'linear' | 'quadratic' | 'basis';
  covariates: string[];
  timeVarying: string[];
  distal?: string[];
  syntax?: string;
}

const fmtNum = (v: number) => String(Math.round(v * 1000) / 1000);
const list = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/** The lavaan model of the form (as R/longitudinal.R writes it). */
export function growthLavaanText(o: GrowthPictureInput): string {
  const y = o.measures;
  const times = o.times.length ? o.times : y.map((_, i) => i);
  const factors = ['i', 's', ...(o.shape === 'quadratic' ? ['q'] : [])];
  const slope =
    o.shape === 'basis'
      ? [`0*${y[0]}`, `1*${y[1]}`, ...y.slice(2)]
      : y.map((v, k) => `${fmtNum(times[k])}*${v}`);
  return [
    `i =~ ${y.map((v) => `1*${v}`).join(' + ')}`,
    `s =~ ${slope.join(' + ')}`,
    ...(o.shape === 'quadratic'
      ? [`q =~ ${y.map((v, k) => `${fmtNum(times[k] ** 2)}*${v}`).join(' + ')}`]
      : []),
    ...(o.covariates.length ? [`${factors.join(' + ')} ~ ${o.covariates.join(' + ')}`] : []),
    ...o.timeVarying.slice(0, y.length).map((x, k) => `${y[k]} ~ ${x}`),
    ...(o.distal ?? []).map((z) => `${z} ~ 1 + ${factors.join(' + ')}`),
  ].join('\n');
}

export function growthPicture(o: GrowthPictureInput): LavaanPicture | null {
  if (o.syntax?.trim()) return lavaanPicture(o.syntax);
  if (o.measures.length < 2) return null;
  const pic = lavaanPicture(growthLavaanText(o));
  const factors = ['i', 's', ...(o.shape === 'quadratic' ? ['q'] : [])];
  // (lavaan's growth() lets the growth factors covary: their residuals, given covariates)
  for (let a = 0; a < factors.length; a++)
    for (let b = a + 1; b < factors.length; b++)
      pic.panels[0].edges.push({ from: factors[a], to: factors[b], kind: 'with' });
  const times = o.times.length ? o.times : o.measures.map((_, i) => i);
  const sentences = [
    o.shape === 'basis'
      ? `i and s: growth factors of ${list(o.measures)}; the slope’s loadings are 0 at ${o.measures[0]} and 1 at ${o.measures[1]}, the others estimated (a latent basis: the shape of change is free).`
      : `${list(factors)}: growth factors of ${list(o.measures)}, at times ${times.map(fmtNum).join(', ')} (i the level at time 0, s the ${o.shape === 'quadratic' ? 'linear change' : 'change per unit of time'}${o.shape === 'quadratic' ? ', q the quadratic term: loadings t²' : ''}).`,
    `The growth factors covary${o.covariates.length ? ' (given the covariates)' : ''}; their means are estimated, the occasions’ intercepts fixed at 0.`,
    ...(o.covariates.length
      ? [
          `${list(factors)} ${factors.length > 1 ? 'are' : 'is'} regressed on ${list(o.covariates)}.`,
        ]
      : []),
    ...(o.timeVarying.length
      ? [
          `Time-varying covariates: ${o.timeVarying
            .slice(0, o.measures.length)
            .map((x, k) => `${o.measures[k]} on ${x}`)
            .join(', ')}.`,
        ]
      : []),
    ...(o.distal?.length
      ? [`Distal outcomes regressed on the growth factors: ${list(o.distal)}.`]
      : []),
  ];
  return { panels: pic.panels, sentences };
}
