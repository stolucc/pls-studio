// One rule per threshold, wherever it is applied: the checklist, the loading triage, the HTMT
// helper and the result tables agree on the boundary values.

import { describe, expect, it } from 'vitest';
import {
  aveCell,
  htmtCellDigits,
  htmtCls,
  loadingCell,
  matrixRows,
  relCell,
  vifCell,
  vifCls,
} from '../components/results/Table';
import { htmtVerdict } from '../measurement/htmt';
import { deletionReason, loadingBand } from '../measurement/loadings';
import { reviewerChecklist } from './checklist';
import { plsInput, plsModel, plsResult } from './fixtures';
import { methodsText } from './methods';
import type { PlsResult } from '../engine/types';
import {
  AVE_RULES,
  CB_LOADING_RULES,
  FIT_RULES,
  HTMT_DISTINCT,
  htmtDigits,
  htmtText,
  LOADING_MIN,
  LOADING_RULES,
  RELIABILITY_RULES,
  rhoADefined,
  verdictDigits,
  verdictText,
  VIF_RULES,
} from './thresholds';

const quality = (rhoA: number, rhoC = 0.85) => ({ alpha: 0.8, rhoC, rhoA, ave: 0.6 });

describe('shared thresholds', () => {
  it('flags a ρA above .95, as the label says', () => {
    const pls = plsResult({ quality: [quality(0.97), quality(0.8), quality(0.8)] });
    const item = reviewerChecklist(plsInput({ pls })).find((x) => x.id === 'reliability')!;
    expect(item.label).toBe('Internal consistency: ρA and ρC between .70 and .95');
    expect(item.status).toBe('issue');
    expect(item.evidence).toContain('Outside .70–.95: Image (above .95: redundant items).');
  });

  it('holds a loading of 0.705 below the cut-off in the checklist and the triage alike', () => {
    expect(LOADING_MIN).toBe(0.708);
    expect(loadingBand(0.705)).toBe('consider');
    const pls = plsResult({ loadings: [0.82, 0.79, 0.705, 0.7, 0.8, 0.75, 0.6, 0.9, 0.88] });
    const item = reviewerChecklist(plsInput({ pls })).find((x) => x.id === 'indicatorreliability')!;
    expect(item.evidence).toContain('im3 (0.705)');
  });

  it('fails an HTMT above the threshold, passes one at it, in the table, the helper and the checklist', () => {
    expect(htmtCls(HTMT_DISTINCT)).toBe('');
    expect(htmtCls(0.8501)).toBe('warn');
    expect(htmtCls(0.9)).toBe('warn');
    expect(htmtCls(0.9001)).toBe('bad');
    expect(htmtVerdict(HTMT_DISTINCT, null, HTMT_DISTINCT)).toBe('unconfirmed');
    expect(htmtVerdict(0.8501, null, HTMT_DISTINCT)).toBe('fails');
    const htmtAt = (v: number) =>
      plsResult({
        htmt: [
          [null, null, null],
          [0.6, null, null],
          [v, 0.7, null],
        ],
      });
    const at = reviewerChecklist(plsInput({ pls: htmtAt(0.85) })).find((x) => x.id === 'htmt')!;
    expect(at.status).toBe('done');
    expect(at.label).toBe(
      'Discriminant validity: HTMT not above .85 (.90 for conceptually similar constructs)',
    );
    const above = reviewerChecklist(plsInput({ pls: htmtAt(0.8504) })).find(
      (x) => x.id === 'htmt',
    )!;
    expect(above.status).toBe('issue');
    // Not "0.85": shown as the threshold, it would read as passing.
    expect(above.evidence).toBe('Above .85: Loyalty–Image (0.8504).');
    // Just below rounds to the threshold and passes: no contradiction, two decimals.
    const below = reviewerChecklist(plsInput({ pls: htmtAt(0.8496) })).find(
      (x) => x.id === 'htmt',
    )!;
    expect(below.status).toBe('done');
    expect(below.evidence).toBe('Largest HTMT 0.85.');
  });

  it('shows an HTMT above a threshold with the decimals that keep it above', () => {
    expect(htmtDigits(0.8504, 2)).toBe(4);
    expect(htmtText(0.8504, 2)).toBe('0.8504');
    expect(htmtText(0.8504, 3)).toBe('0.8504');
    expect(htmtText(0.8506, 3)).toBe('0.851');
    expect(htmtText(0.90004, 3)).toBe('0.90004');
    expect(htmtText(0.85, 2)).toBe('0.85');
    expect(htmtText(0.8496, 2)).toBe('0.85');
    expect(htmtText(0.42, 3)).toBe('0.420');
    expect(htmtText(NaN, 3)).toBe('—');
    const [row] = matrixRows(['A', 'B'], () => 0.8504, htmtCls, htmtCellDigits).slice(1);
    expect(row[1]).toMatchObject({ v: 0.8504, cls: 'warn', d: 4 });
  });
});

describe('ρA of Mode A composites and of blocks without estimated Mode A weights', () => {
  // Image as a Mode A composite: ρA is computed from its Mode A weights (seminr; cSEM's 1 is
  // replaced by the bridge, the built-in engine computes it) and judged like ρC and the AVE.
  const asComposite = (over: object) => ({
    ...plsModel,
    constructs: plsModel.constructs.map((k) =>
      k.name === 'Image' ? { ...k, type: 'composite' as const, ...over } : k,
    ),
  });
  const types: PlsResult['types'] = ['composite', 'composite', 'factor'];

  it('is reported and judged for a Mode A composite', () => {
    const model = asComposite({});
    const pls = plsResult({ types, quality: [quality(0.82), quality(0.8), quality(0.8)] });
    const item = reviewerChecklist(plsInput({ model, pls })).find((x) => x.id === 'reliability')!;
    expect(item.evidence).toContain('Image: ρA 0.82, ρC 0.85');
    expect(item.status).toBe('done');

    const high = plsResult({ types, quality: [quality(0.97), quality(0.8), quality(0.8)] });
    const flagged = reviewerChecklist(plsInput({ model, pls: high })).find(
      (x) => x.id === 'reliability',
    )!;
    expect(flagged.status).toBe('issue');
    expect(flagged.evidence).toContain('Outside .70–.95: Image (above .95: redundant items).');
    expect(methodsText(plsInput({ model, pls })).text).toContain(
      'Cronbach’s α, ρA and ρC between 0.70 and 0.95',
    );
  });

  it('is n/a with predefined weights (the engines’ 1 is a convention), and not judged', () => {
    const model = asComposite({ predefinedWeights: { im1: 1, im2: 1, im3: 1 } });
    const pls = plsResult({ types, quality: [quality(1), quality(0.8), quality(0.8)] });
    const item = reviewerChecklist(plsInput({ model, pls })).find((x) => x.id === 'reliability')!;
    expect(item.evidence).toContain('Image: ρA n/a, ρC 0.85');
    expect(item.status).toBe('done');
    expect(methodsText(plsInput({ model, pls })).text).toContain(
      'Cronbach’s α, ρC and, for the constructs with estimated Mode A weights, ρA between 0.70 ' +
        'and 0.95',
    );
    expect(methodsText(plsInput()).text).toContain('Cronbach’s α, ρA and ρC between 0.70 and 0.95');
  });

  it('applies to estimated Mode A weights only', () => {
    const three = ['a', 'b', 'c'];
    expect(rhoADefined({ mode: 'A', indicators: three })).toBe(true);
    expect(rhoADefined({ mode: 'B', indicators: three })).toBe(false);
    expect(rhoADefined({ mode: 'unit', indicators: three })).toBe(false);
    expect(rhoADefined({ mode: 'A', indicators: ['a'] })).toBe(false);
    expect(rhoADefined({ mode: 'A', indicators: three, predefinedWeights: { a: 1 } })).toBe(false);
  });

  it('shows every judged value with the decimals that keep it on its side of the threshold', () => {
    // below a minimum, rounding up to it: more decimals
    expect(verdictText(0.4996, 2, AVE_RULES)).toBe('0.4996');
    expect(verdictText(0.6996, 2, RELIABILITY_RULES)).toBe('0.6996');
    expect(verdictText(0.7076, 3, LOADING_RULES)).toBe('0.7076');
    expect(verdictText(0.706, 2, LOADING_RULES)).toBe('0.706');
    expect(verdictText(-0.7076, 3, LOADING_RULES)).toBe('-0.7076');
    expect(verdictText(0.3996, 2, LOADING_RULES)).toBe('0.3996');
    expect(verdictText(-0.4996, 2, CB_LOADING_RULES)).toBe('-0.4996');
    // above a maximum, rounding down to it
    expect(verdictText(0.9504, 2, RELIABILITY_RULES)).toBe('0.9504');
    expect(verdictText(0.0604, 3, FIT_RULES.rmsea)).toBe('0.0604');
    // a VIF just below 5 is not critical, just below 3 not worth a look
    expect(verdictText(4.996, 2, VIF_RULES)).toBe('4.996');
    expect(verdictText(2.9996, 2, VIF_RULES)).toBe('2.9996');
    expect(verdictText(0.9496, 3, FIT_RULES.cfi)).toBe('0.9496');
    // on the threshold's own side, or exactly at it: unchanged
    expect(verdictText(0.5004, 2, AVE_RULES)).toBe('0.50');
    expect(verdictText(0.5, 2, AVE_RULES)).toBe('0.50');
    expect(verdictText(0.7084, 3, LOADING_RULES)).toBe('0.708');
    expect(verdictText(5.004, 2, VIF_RULES)).toBe('5.00');
    expect(verdictText(0.95, 3, FIT_RULES.cfi)).toBe('0.950');
    expect(verdictText(0.62, 2, AVE_RULES)).toBe('0.62');
    // missing and infinite values as fmt shows them
    expect(verdictText(NaN, 2, AVE_RULES)).toBe('—');
    expect(verdictText(Infinity, 2, VIF_RULES)).toBe('∞');
    expect(verdictDigits(0.49999999999999, 2, AVE_RULES)).toBe(10);
    // HTMT is the same rule
    expect(htmtDigits(0.8504, 2)).toBe(
      verdictDigits(0.8504, 2, [{ at: 0.85, fails: (v) => v > 0.85 }]),
    );
  });

  it('the result tables colour and show such values alike', () => {
    expect(aveCell(0.4996)).toMatchObject({ cls: 'bad', d: 4 });
    expect(aveCell(0.5)).toMatchObject({ cls: 'good', d: 3 });
    expect(relCell(0.6996)).toMatchObject({ cls: 'warn', d: 4 });
    expect(relCell(0.5996)).toMatchObject({ cls: 'bad', d: 4 });
    expect(relCell(0.9504)).toMatchObject({ cls: 'warn', d: 4 });
    expect(loadingCell(0.7076)).toMatchObject({ cls: 'warn', d: 4 });
    expect(loadingCell(-0.3996, true)).toMatchObject({ cls: 'bad', d: 4 });
    expect(vifCell(4.9996)).toMatchObject({ cls: 'warn', d: 4 });
    // a VIF of exactly 5 is critical in the tables as in the checklist (5 or above)
    expect(vifCls(5)).toBe('bad');
    expect(vifCls(3)).toBe('warn');
    expect(vifCls(2.999)).toBe('');
  });

  it('the checklist and the deletion log never print a value as the threshold it misses', () => {
    const q = (ave: number, rhoC: number) => ({ alpha: 0.8, rhoC, rhoA: 0.8, ave });
    const pls = plsResult({ quality: [q(0.4996, 0.6996), q(0.6, 0.85), q(0.6, 0.85)] });
    const items = reviewerChecklist(plsInput({ pls }));
    const ave = items.find((x) => x.id === 'ave')!;
    expect(ave.status).toBe('issue');
    expect(ave.evidence).toMatch(/: 0\.4996[,;.]/);
    expect(items.find((x) => x.id === 'reliability')!.evidence).toMatch(/ρC 0\.6996/);
    expect(
      deletionReason({
        loading: 0.706,
        band: 'consider',
        before: { ave: 0.45, rhoC: 0.8 },
      } as never),
    ).toBe('Loading 0.706; deleted by the author.');
  });
});
