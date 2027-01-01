// The Piecewise SEM card (R/psem.R) against piecewiseSEM called directly (scripts/validation/psem.R) on its own data:
// the help page's keeley model; a Poisson outcome with a variable in no path and a correlated error; shipley's path
// model with a random intercept per site (lmer, glmer); and a binomial glm with both standardisations. Every
// d-separation test, Fisher's C, AIC / AICc, coefficient, standardised coefficient and R², unrounded, and the values
// piecewiseSEM's summary() and coefs() print (rounded) reproduced by rounding.
// Tolerances: relative 1e-6 for the linear and generalised linear models (closed forms or IRLS to convergence);
// 1e-5 for the mixed models (lme4's optimiser; WebAssembly's floating point moves optimiser results by ~1e-6).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { cite, near, same } from '../validation/record';
import { rCall, rMessage } from './bridge';
import { psemR, psemScriptR, type PsemInput, type PsemResult, type PsemStructure } from './psem';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'psem', 'reference.json'), 'utf8'),
);

interface RefCase {
  claims: { claim: string; df: number; stat: number; p: number }[];
  fisherC: number;
  fisherRounded: { 'Fisher.C': number; df: number; 'P.Value': number };
  chisqRounded: { Chisq: number | null; df: number; 'P.Value': number | null };
  aic: number;
  aicc: number;
  aicRounded: { AIC: number; AICc: number; K: number; n: number };
  coefs: {
    response: string;
    predictor: string;
    est: number;
    se: number | null;
    df: number;
    stat: number;
    p: number;
    std: number | null;
    stdRounded: number | null;
  }[];
  r2: Record<string, number | string>[];
}

async function dataset(name: string): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'piecewiseSEM', name, na: [] },
    'piecewiseSEM',
  );
  return {
    names: raw.names,
    cols: raw.cols.map((col) => Float64Array.from(col, (v) => (typeof v === 'number' ? v : NaN))),
  };
}

const relative = (tol: number) => (q: string, got: number | null, want: number | null) => {
  if (want === null) {
    expect(got, q).toBeNull();
    return;
  }
  near(q, got ?? NaN, want, tol * Math.max(1, Math.abs(want)));
};
const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

/** A looser relative tolerance for the equations of some responses (and the sums over all equations). */
interface Looser {
  responses: string[];
  tol: number;
}

/**
 * Every number of a result against a reference case. With `looser`, the numbers of its responses' equations (their
 * tests of directed separation, coefficients and R²) and the sums over all equations (Fisher's C, AIC) are compared
 * within its tolerance, and the values summary(), fisherC() and coefs() print within the tolerance of the unrounded
 * value and half a printed unit instead of exactly.
 */
function compare(label: string, r: PsemResult, t: RefCase, tol: number, looser?: Looser) {
  const tolOf = (response?: string) =>
    looser && (response === undefined || looser.responses.includes(response)) ? looser.tol : tol;
  const rel = (response?: string) => relative(tolOf(response));
  // (as printed, rounded to `d` decimals)
  const printed = (q: string, got: number, want: number, d: number, response?: string) =>
    looser
      ? near(q, round(got, d), want, tolOf(response) * Math.max(1, Math.abs(want)) + 10 ** -d / 2)
      : same(q, round(got, d), want);
  same(`${label}: claims`, r.claims.length, t.claims.length);
  r.claims.forEach((k, i) => {
    const text = `${k.y} ~ ${[k.x, ...k.given].join(' + ')}`;
    same(`${label}: claim ${i + 1}`, text, t.claims[i].claim);
    rel(k.y)(`${label}: ${text}: df`, k.df, t.claims[i].df);
    rel(k.y)(`${label}: ${text}: statistic`, k.stat, t.claims[i].stat);
    rel(k.y)(`${label}: ${text}: p`, k.p, t.claims[i].p);
  });
  rel()(`${label}: Fisher's C`, r.fisherC, t.fisherC);
  printed(`${label}: Fisher's C as fisherC() prints it`, r.fisherC, t.fisherRounded['Fisher.C'], 3);
  same(`${label}: df`, r.df, t.fisherRounded.df);
  printed(`${label}: p as fisherC() prints it`, r.p!, t.fisherRounded['P.Value'], 3);
  // The log-likelihood chi-squared as summary() prints it; piecewiseSEM finds it negative for REML fits (and reports
  // NA), which the card does not compute.
  if (t.chisqRounded.Chisq === null) {
    expect(r.chisq?.stat ?? null, `${label}: no log-likelihood chi-squared`).toBeNull();
    expect(r.chisq?.reml, `${label}: REML fits`).toBe(true);
  } else {
    expect(r.chisq?.reml, `${label}: ML fits`).toBe(false);
    printed(
      `${label}: log-likelihood chi-squared as summary() prints it`,
      r.chisq!.stat!,
      t.chisqRounded.Chisq,
      3,
    );
    same(`${label}: chi-squared df`, r.chisq!.df ?? NaN, t.chisqRounded.df);
    printed(
      `${label}: chi-squared p as summary() prints it`,
      r.chisq!.p!,
      t.chisqRounded['P.Value']!,
      3,
    );
  }
  rel()(`${label}: AIC`, r.aic, t.aic);
  rel()(`${label}: AICc`, r.aicc, t.aicc);
  printed(`${label}: AIC as summary() prints it`, r.aic, t.aicRounded.AIC, 3);
  same(`${label}: K`, r.k, t.aicRounded.K);
  same(`${label}: n`, r.n, t.aicRounded.n);
  same(`${label}: coefficients`, r.coefs.length, t.coefs.length);
  r.coefs.forEach((k, i) => {
    const x = t.coefs[i];
    const what = `${label}: ${k.correlation ? '~~' : ''}${k.response} ← ${k.predictor}`;
    expect(`${k.correlation ? '~~' : ''}${k.response}`).toBe(x.response);
    const c = rel(k.response);
    c(`${what}: estimate`, k.est, x.est);
    c(`${what}: SE`, k.se, x.se);
    c(`${what}: df`, k.df, x.df);
    c(`${what}: statistic`, k.stat, x.stat);
    c(`${what}: p`, k.p, x.p);
    c(`${what}: standardised`, k.std, x.std);
    if (x.stdRounded !== null)
      printed(`${what}: standardised as coefs() prints it`, k.std!, x.stdRounded, 4, k.response);
  });
  r.r2.forEach((x, i) => {
    const y = t.r2[i];
    const c = rel(x.response);
    same(`${label}: R² response ${i + 1}`, x.response, y.Response);
    if (typeof y['R.squared'] === 'number') c(`${label}: R² ${x.response}`, x.r2, y['R.squared']);
    if (typeof y.Marginal === 'number')
      c(`${label}: marginal R² ${x.response}`, x.marginal, y.Marginal);
    if (typeof y.Conditional === 'number')
      c(`${label}: conditional R² ${x.response}`, x.conditional, y.Conditional);
  });
}

const KEELEY: PsemStructure = {
  equations: [
    { y: 'rich', x: ['cover'] },
    { y: 'cover', x: ['firesev'] },
    { y: 'firesev', x: ['age'] },
  ],
  isolated: [],
  correlations: [],
};
const POISSON: PsemStructure = {
  equations: [
    { y: 'firesev', x: ['age'] },
    { y: 'cover', x: ['firesev'] },
    { y: 'rich', x: ['cover', 'distance'] },
  ],
  isolated: ['hetero'],
  correlations: [['cover', 'hetero']],
};
const SHIPLEY: PsemStructure = {
  equations: [
    { y: 'DD', x: ['lat'] },
    { y: 'Date', x: ['DD'] },
    { y: 'Growth', x: ['Date'] },
    { y: 'Live', x: ['Growth'] },
  ],
  isolated: [],
  correlations: [],
};
const normal: PsemInput = { families: {}, standardize: 'latent.linear' };

describe('piecewise SEM (piecewiseSEM)', () => {
  it('the help page’s keeley model equals piecewiseSEM', async () => {
    const r = await psemR(await dataset('keeley'), KEELEY, normal);
    compare('keeley', r, ref.keeley, 1e-6);
    expect(r.warnings).toEqual([]);
    const script = await psemScriptR(await dataset('keeley'), KEELEY, normal);
    expect(script).toContain('lm(rich ~ cover, data = data)');
    expect(script).toContain(
      'dsep <- quiet(dSep(model, basis.set = bset, conditioning = TRUE, .progressBar = FALSE))',
    );
    expect(script).not.toContain('respond <- function');
  }, 600_000);

  it('a claim’s chosen response is the one regressed; a pair that is no claim is reported, not dropped silently', async () => {
    const auto = await psemR(await dataset('keeley'), KEELEY, normal);
    const firesevRich = (r: PsemResult) =>
      r.claims.find((c) => [c.y, c.x].sort().join('|') === 'firesev|rich')!;
    const other = firesevRich(auto).y === 'rich' ? 'firesev' : 'rich';
    const r = await psemR(await dataset('keeley'), KEELEY, {
      ...normal,
      responses: [
        ['firesev', 'rich', other],
        ['rich', 'cover', 'cover'],
      ],
    });
    expect(firesevRich(r).y).toBe(other);
    // (with lm the claim's t is that of the partial correlation, the same either way round)
    expect(firesevRich(r).p).toBeCloseTo(firesevRich(auto).p!, 10);
    expect(r.claims).toHaveLength(auto.claims.length);
    expect(r.warnings.join(' ')).toMatch(
      /The claim of rich and cover is not one claim of the basis set: its response is piecewiseSEM's choice/,
    );
    const script = await psemScriptR(await dataset('keeley'), KEELEY, {
      ...normal,
      responses: [['firesev', 'rich', other]],
    });
    expect(script).toContain(`bset <- respond(bset, "firesev", "rich", "${other}"`);
    await expect(
      psemR(await dataset('keeley'), KEELEY, { ...normal, responses: [['age', 'rich', 'age']] }),
    ).rejects.toThrow(/Invalid claim response/);
  }, 600_000);

  it('a Poisson outcome, a variable in no path and a correlated error equal piecewiseSEM', async () => {
    // (a correlated error: hetero is no outcome, so the canvas's psemStructure would drop it; the request keeps it)
    const r = await psemR(await dataset('keeley'), POISSON, {
      families: { rich: 'poisson' },
      standardize: 'latent.linear',
    });
    compare('poisson', r, ref.poisson, 1e-6);
    expect(r.coefs.filter((k) => k.correlation).map((k) => [k.response, k.predictor])).toEqual([
      ['cover', 'hetero'],
    ]);
  }, 600_000);

  it('random intercepts per site (lmer, glmer binomial) equal piecewiseSEM', async () => {
    const r = await psemR(await dataset('shipley'), SHIPLEY, {
      families: { Live: 'binomial' },
      group: 'site',
      standardize: 'latent.linear',
    });
    // Live is fitted by glmer, whose optimum and standard errors differ between lme4 versions: desktop R's reference
    // is lme4 2.1.0, webR's library has lme4 2.0-6 (the newest built for webR). The z statistic of Live ← Growth is
    // 7.90865 in desktop R and 7.93202 in webR (3e-3 relative), the claim Live ~ lat + Growth's 0.857069 and 0.858047
    // (1e-3); desktop R with lme4 2.0-6 gives 7.93156 and 0.858075, within 6e-5 of webR (glmer's standard errors come
    // from a finite-difference Hessian). The lmer equations agree to 1e-10. Until webR's lme4 is 2.1.0, Live's numbers
    // and the sums over the equations are compared in webR within 5e-3 relative.
    compare(
      'shipley',
      r,
      ref.shipley,
      1e-5,
      process.env.PS_NATIVE_R ? undefined : { responses: ['Live'], tol: 5e-3 },
    );
    expect(r.engine.lme4).toBeTruthy();
  }, 600_000);

  it('a binomial glm, latent-theoretic and observation-empirical standardisation, equals piecewiseSEM', async () => {
    const d = await dataset('shipley');
    compare(
      'binomial LT',
      await psemR(d, SHIPLEY, { families: { Live: 'binomial' }, standardize: 'latent.linear' }),
      ref.binomialLT,
      1e-6,
    );
    compare(
      'binomial OE',
      await psemR(d, SHIPLEY, { families: { Live: 'binomial' }, standardize: 'Menard.OE' }),
      ref.binomialOE,
      1e-6,
    );
  }, 600_000);

  it('refuses a grouping column that is a model variable', async () => {
    await expect(
      psemR(await dataset('keeley'), KEELEY, { ...normal, group: 'age' }),
    ).rejects.toThrow(/not a variable of the model/);
  }, 600_000);

  it('refuses a grouping column with one site left, instead of lme4’s "grouping factors must have > 1 sampled level"', async () => {
    const d = await dataset('shipley');
    const s = d.cols[d.names.indexOf('site')];
    const keep = [...s.keys()].filter((i) => s[i] === s[0]);
    const one: Dataset = { ...d, cols: d.cols.map((c) => Float64Array.from(keep, (i) => c[i])) };
    await expect(
      psemR(one, SHIPLEY, {
        families: { Live: 'binomial' },
        group: 'site',
        standardize: 'latent.linear',
      }),
    ).rejects.toThrow(
      'The grouping column has one group in the complete cases: a random intercept needs two or more.',
    );
  }, 600_000);
});

describe('piecewise SEM with nlme', () => {
  const NLME_SHIPLEY: PsemStructure = {
    equations: [
      { y: 'DD', x: ['lat'] },
      { y: 'Date', x: ['DD'] },
      { y: 'Growth', x: ['Date'] },
    ],
    isolated: [],
    correlations: [],
  };

  it('random intercepts per site by nlme’s lme equal piecewiseSEM', async () => {
    const d = await dataset('shipley');
    const r = await psemR(d, NLME_SHIPLEY, {
      families: {},
      group: 'site',
      mixed: 'nlme',
      standardize: 'latent.linear',
    });
    compare('shipley nlme', r, ref.shipleyNlme, 1e-5);
    expect(r.mixed).toBe('nlme');
    expect(r.engine.nlme).toBeTruthy();
    const script = await psemScriptR(d, NLME_SHIPLEY, {
      families: {},
      group: 'site',
      mixed: 'nlme',
      standardize: 'latent.linear',
    });
    expect(script).toContain('lme(DD ~ lat, random = ~ 1 | site, data = data)');
    expect(script).toContain('library(nlme)');
    // lme4 on the same model gives other tests of the claims (Kenward–Roger degrees of freedom)
    const lme4 = await psemR(d, NLME_SHIPLEY, {
      families: {},
      group: 'site',
      mixed: 'lme4',
      standardize: 'latent.linear',
    });
    expect(Math.abs(lme4.fisherC - r.fisherC)).toBeGreaterThan(1e-3);
  }, 600_000);

  it('nlme with a binary outcome: lme for the normal outcomes, glmer for the binary one (as Shipley 2009)', async () => {
    const r = await psemR(await dataset('shipley'), SHIPLEY, {
      families: { Live: 'binomial' },
      group: 'site',
      mixed: 'nlme',
      standardize: 'latent.linear',
    });
    expect(Number.isFinite(r.fisherC)).toBe(true);
  }, 600_000);
});

// A diagram that leaves no pair unjoined implies no claims: dSep() returns an empty table, and the card computed
// Fisher's C from it as -2 sum(log(NULL)), which failed with "non-numeric argument to mathematical function". The
// card reports the saturated model instead (no claims, C = 0 on 0 df, no p).
describe('piecewise SEM of a saturated diagram', () => {
  it('one path: no claims, the coefficient as lm', async () => {
    const r = await psemR(
      await dataset('keeley'),
      { equations: [{ y: 'cover', x: ['firesev'] }], isolated: [], correlations: [] },
      normal,
    );
    expect(r.claims).toEqual([]);
    same('C', r.fisherC, 0);
    same('df', r.df, 0);
    expect(r.p).toBeNull();
    const k = ref.keeley.coefs.find(
      (x: { response: string; predictor: string }) =>
        x.response === 'cover' && x.predictor === 'firesev',
    );
    near('cover ← firesev', r.coefs[0].est!, k.est, 1e-8);
  }, 600_000);
});

// Phylogenetic correlation: every equation by gls with ape's corBrownian, the species matched to the tree's tips by
// name (form = ~species). ape's own documented example (?corClasses): five primates.
const PRIMATES_TREE =
  '((((Homo:0.21,Pongo:0.21):0.28,Macaca:0.49):0.13,Ateles:0.62):0.38,Galago:1.00);';
const PRIMATES = ['Homo', 'Pongo', 'Macaca', 'Ateles', 'Galago'];
/** The help page's data, the rows in another order than the tips (the card must match by name, not by position). */
function primates(order = [4, 2, 0, 3, 1]): Dataset {
  const X = [4.09434, 3.61092, 2.37024, 2.02815, -1.46968];
  const Y = [4.74493, 3.3322, 3.3673, 2.89037, 2.30259];
  return {
    names: ['X', 'Y', 'species'],
    cols: [
      Float64Array.from(order.map((i) => X[i])),
      Float64Array.from(order.map((i) => Y[i])),
      Float64Array.from(order.map((i) => i + 1)),
    ],
    categories: { species: PRIMATES },
  };
}
const ONE: PsemStructure = { equations: [{ y: 'Y', x: ['X'] }], isolated: [], correlations: [] };
const phylo = (tree = PRIMATES_TREE, species = 'species'): PsemInput => ({
  ...normal,
  phylo: { species, tree },
});

describe('piecewise SEM with a phylogenetic correlation (gls, ape::corBrownian)', () => {
  it('ape’s documented example: the gls of Y on X equals gls(Y ~ X, correlation = corBrownian(1, tree, form = ~Species))', async () => {
    const r = await psemR(primates(), ONE, phylo());
    const t = ref.phyloPrimates;
    near('intercept-free slope', r.coefs[0].est!, t.coef[1], 1e-8);
    near('slope SE', r.coefs[0].se!, t.se[1], 1e-8);
    near('AIC', r.aic, t.aic, 1e-7);
    expect(r.phylo).toEqual({
      species: 'species',
      model: 'brownian',
      tips: 5,
      dropped: [],
      lambda: [],
    });
    expect(r.claims).toEqual([]);
    expect(r.engine.ape).toMatch(/^5\./);
    const script = await psemScriptR(primates(), ONE, phylo());
    expect(script).toContain('phylo_cor <- corBrownian(1, tree, form = ~ species)');
    expect(script).toContain('gls_phylo(Y ~ X)');
  }, 600_000);

  it('Paradis (2012): the gls of longevity on body mass with a Brownian correlation, as printed on p. 221', async () => {
    cite({
      label:
        'Paradis, E. (2012). Analysis of phylogenetics and evolution with R (2nd ed.). Springer, section 6.1, pp. 221–222: summary(gls(longevity ~ body, correlation = corBrownian(phy = tree.primates)))',
      url: 'https://dx.doi.org/10.1007/978-1-4614-1743-9',
    });
    // The book's five primates (body = X, longevity = Y), the same data and tree as ape's help page.
    const r = await psemR(primates(), ONE, phylo());
    const slope = r.coefs[0];
    near('slope of longevity on body', slope.est!, 0.4319328, 5e-8);
    near('its standard error', slope.se!, 0.2864904, 5e-8);
    near('its t value', slope.stat!, 1.507669, 5e-7);
    near('its p value', slope.p!, 0.2288, 5e-5);
    near('AIC (REML)', r.aic, 17.48072, 5e-6);
  }, 600_000);

  it('the rows’ order does not matter (species matched by name); tips without data are left out and reported', async () => {
    const a = await psemR(primates([0, 1, 2, 3, 4]), ONE, phylo());
    const b = await psemR(primates([3, 1, 4, 0, 2]), ONE, phylo());
    near('same slope', b.coefs[0].est!, a.coefs[0].est!, 1e-10);
    const extra = '(' + PRIMATES_TREE.slice(0, -1) + ':0.5,Lemur:1.2);';
    const c = await psemR(primates(), ONE, phylo(extra));
    near('slope with an extra tip', c.coefs[0].est!, a.coefs[0].est!, 1e-10);
    expect(c.phylo).toMatchObject({ species: 'species', tips: 5, dropped: ['Lemur'] });
  }, 600_000);

  it('refuses what a Brownian-motion correlation cannot use, with the reason', async () => {
    const msg = (p: Promise<unknown>) =>
      p.then(
        () => '',
        (e) => rMessage(e),
      );
    expect(
      await msg(psemR(primates(), ONE, phylo(PRIMATES_TREE.replace('Homo', 'Gorilla')))),
    ).toMatch(/Species not in the tree: Homo/);
    expect(
      await msg(psemR(primates(), ONE, phylo('((Homo,Pongo),Macaca,Ateles,Galago);'))),
    ).toMatch(/no branch lengths/);
    expect(await msg(psemR(primates(), ONE, phylo('not a tree')))).toMatch(
      /not one phylogeny|Newick/,
    );
    expect(await msg(psemR(primates(), ONE, phylo('   ')))).toMatch(/Paste the phylogenetic tree/);
    const twice = primates();
    twice.cols[2] = Float64Array.from([1, 1, 2, 3, 4]);
    expect(await msg(psemR(twice, ONE, phylo()))).toMatch(/Each species may appear once: Homo/);
    expect(await msg(psemR(primates(), ONE, phylo(PRIMATES_TREE, 'X')))).toMatch(
      /species column must be a column that is not a variable/,
    );
    expect(await msg(psemR(primates(), ONE, { ...phylo(), families: { Y: 'poisson' } }))).toMatch(
      /normal outcomes/,
    );
  }, 600_000);

  it('the tree text and the species names never become R code', async () => {
    const PAYLOAD = 'a"); PWNED_CANARY(); ("';
    const d = primates();
    d.categories = { species: [PAYLOAD, 'Pongo', 'Macaca', 'Ateles', 'Galago'] };
    const tree = PRIMATES_TREE.replace('Homo', PAYLOAD);
    // (a tree R cannot read is refused before any script exists; one it can read reaches the script as ape's parsed
    // tree, its tip labels quoted strings)
    for (const [data, text] of [
      [d, tree],
      [primates(), `${PAYLOAD});`],
    ] as const) {
      const s = await psemScriptR(data, ONE, phylo(text)).catch((e) => rMessage(e));
      if (s.startsWith('The tree is not one phylogeny')) continue;
      expect(s).not.toMatch(/^[^#"]*PWNED_CANARY\(\)/m);
    }
    // the species name a well-formed tree carries: the script holds it only inside a string
    const ok = await psemScriptR(primates(), ONE, phylo());
    expect(ok).toContain('class = "phylo"');
  }, 600_000);
});

// Lefcheck (2016), Methods in Ecology and Evolution 7, 573–579, the Synalpheus shrimps (Fig. 2b): host range and
// rubble abundance on eusociality and body mass, with the correlation from Hultgren & Duffy's (2012) phylogeny. The
// data and tree are the article's Supporting Information (Appendix S4, Appendix S3; not kept in this repository): put
// them at .cache/lefcheck/synalpheus.csv and synalpheus_tree.txt to run the check. Against piecewiseSEM called directly
// with the species matched by name (scripts/validation/psem.R). The paper prints P = 0.751 for Fisher's C, eusociality
// → host range 0.80 and body mass → host range −0.32; the posted data and tree give P = 0.739, 0.819 and −0.330 by
// REML or ML, with the claim's df n − p or n alike (a different version of the data or tree, presumably). The
// appendix's own call, corBrownian(0.5, tree) without form = ~Species, takes the species in the rows' order with
// today's ape, and the rows are not in the tree's order: it gives 0.18 for eusociality, a mismatch the card avoids by
// matching names.
const SYN_DIR = join(DATA_CACHE, 'lefcheck');
const SYN_OK =
  existsSync(join(SYN_DIR, 'synalpheus.csv')) && existsSync(join(SYN_DIR, 'synalpheus_tree.txt'));

it.skipIf(!SYN_OK)(
  'Lefcheck (2016): the Synalpheus shrimps with the phylogenetic correlation equal piecewiseSEM',
  async () => {
    const lines = readFileSync(join(SYN_DIR, 'synalpheus.csv'), 'utf8').trim().split(/\r?\n/);
    const rows = lines.slice(1).map((l) => l.split(','));
    const species = rows.map((r) => r[0]);
    const num = (j: number) => Float64Array.from(rows.map((r) => Number(r[j])));
    const d: Dataset = {
      names: [
        'Eusociality.index',
        'Total.Mass.Female',
        'Host.Range',
        'Rubble.Abundance',
        'Species',
      ],
      cols: [num(1), num(2), num(3), num(4), Float64Array.from(species.map((_, i) => i + 1))],
      categories: { Species: species },
    };
    const tree = readFileSync(join(SYN_DIR, 'synalpheus_tree.txt'), 'utf8');
    const s: PsemStructure = {
      equations: [
        { y: 'Host.Range', x: ['Eusociality.index', 'Total.Mass.Female'] },
        { y: 'Rubble.Abundance', x: ['Eusociality.index', 'Host.Range'] },
      ],
      isolated: [],
      correlations: [],
    };
    // (the CSV has species the tree lacks: the card refuses them, as piecewiseSEM's appendix drops them first)
    const inTree = new Set(tree.match(/[A-Za-z][A-Za-z0-9_.-]*(?=:)/g));
    const keep = species.map((x, i) => (inTree.has(x) ? i : -1)).filter((i) => i >= 0);
    const sub: Dataset = {
      ...d,
      cols: d.cols.map((c) => Float64Array.from(keep.map((i) => c[i]))),
    };
    const r = await psemR(sub, s, { ...normal, phylo: { species: 'Species', tree } });
    compare('Synalpheus', r, ref.phyloSynalpheus, 1e-6);
    near('eusociality → host range, standardised', r.coefs[0].std!, 0.8193, 5e-5);
    near('Fisher’s C p', r.p!, 0.739, 5e-4);
  },
  600_000,
);
