// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  type Construct,
  type ModelState,
  type Settings,
} from '../../model/project';
import { toSpec } from '../../model/project';
import { cbRequest } from '../../rengine/lavaan';
import { plsRequest } from '../../rengine/pls';
import { useStore } from '../../store';
import { Inspector } from '../Inspector';

// Pins the Inspector's markup for the model and for constructs of each kind, under each method: the model and construct
// inspectors are composed of section components (inspector/), which must render exactly what the single components did.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
function render() {
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(<Inspector />));
  const html = host.innerHTML;
  act(() => root.unmount());
  return html;
}

const C = (
  id: string,
  name: string,
  indicators: string[],
  extra: Partial<Construct> = {},
): Construct => ({
  id,
  name,
  type: 'factor',
  mode: 'A',
  indicators,
  x: 0,
  y: 0,
  side: 'left',
  ...extra,
});
const names = ['a1', 'a2', 'a3', 'b1', 'b2', 'd1', 'e1'];
const data = {
  names,
  cols: names.map((_, k) => Float64Array.from({ length: 50 }, (_, i) => (i * (k + 2)) % 7)),
};
const model: ModelState = {
  constructs: [
    C('A', 'Alpha', ['a1', 'a2', 'a3'], { reliabilities: { a2: 0.8 }, dominant: 'a1' }),
    C('B', 'Beta', ['b1', 'b2'], {
      type: 'composite',
      mode: 'B',
      predefinedWeights: { b1: 1, b2: 0.5 },
    }),
    C('D', 'Delta', ['d1'], { reliability: 0.9, categorical: 'indicator' }),
    C('E', 'Epsilon', ['e1'], { covariate: true }),
    C('G', 'Gamma', [], { components: ['A', 'B'], componentLoadings: { B: 1 }, markerFree: true }),
    C('L', 'Lambda', ['a1', 'a2'], { latent: true, scaling: 'variance' }),
  ],
  paths: [
    { id: 'p1', from: 'A', to: 'D' },
    { id: 'p2', from: 'B', to: 'D' },
    { id: 'p3', from: 'G', to: 'D' },
  ],
  moderations: [{ id: 'm1', moderator: 'B', path: 'p1' }],
  correlations: [{ id: 'r1', kind: 'construct', a: 'A', b: 'E', zero: true }],
  ordered: ['a3'],
  information: 'observed',
};

const VARIANTS: [string, Partial<Settings>][] = [
  ['pls', { method: 'pls' }],
  [
    'pls seminr mi',
    {
      method: 'pls',
      plsPackage: 'seminr',
      missing: 'mi',
      consistent: true,
      bootInterval: 'studentized',
    },
  ],
  [
    'pls cSEM gsca builtin',
    { method: 'pls', plsApproach: 'GSCA', engine: 'builtin', hocApproach: 'embedded' },
  ],
  ['cbsem', { method: 'cbsem' }],
  [
    'cbsem wlsmv twostage',
    { method: 'cbsem', estimator: 'WLSMV', missing: 'twostage', interaction: 'lms' },
  ],
  [
    'cbsem mi amelia',
    {
      method: 'cbsem',
      missing: 'mi',
      miMethod: 'amelia',
      miAuxiliary: ['e1'],
      miNominal: ['e1'],
      estimator: 'MLR',
      bootTails: 'one',
    },
  ],
  ['cbsem 2sls', { method: 'cbsem', estimator: '2SLS', interaction: 'qml', bootInterval: 'bca' }],
  ['process', { method: 'process', hc: 'HC3', probe: 'meansd' }],
];

const show = (s: Partial<Settings>, nodes: string[]) => {
  useStore.setState({
    model,
    data,
    settings: { ...DEFAULT_SETTINGS, ...s },
    selection: { nodes, edges: [] },
  });
  return render();
};

describe('Inspector markup', () => {
  // (the helper's download links follow the browser's platform: pinned to a Mac so the snapshots match on Linux CI)
  beforeEach(() => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    useStore.getState().newProject();
  });
  afterEach(() => vi.restoreAllMocks());
  it.each(VARIANTS)('model, %s', (_n, s) => expect(show(s, [])).toMatchSnapshot());
  it.each(VARIANTS)('every construct, %s', (_n, s) =>
    expect(
      Object.fromEntries(model.constructs.map((c) => [c.name, show(s, [c.id])])),
    ).toMatchSnapshot(),
  );
  it('d_G’s logarithm is offered with either PLS engine', () => {
    expect(show({ method: 'pls', engine: 'r' }, [])).toContain('aria-label="d_G logarithm"');
    expect(show({ method: 'pls', engine: 'builtin', plsDG: 'log10' }, [])).toContain(
      'As ADANCO (Henseler 2021) and cSEM print it.',
    );
  });
  it('the f² definition is offered for the built-in PLS engine only', () => {
    const own = show({ method: 'pls', engine: 'builtin' }, []);
    expect(own).toContain('aria-label="f² definition"');
    expect(own).toContain('Regression on the scores');
    expect(show({ method: 'pls', engine: 'r' }, [])).not.toContain('f² definition');
    expect(show({ method: 'pls', engine: 'builtin', plsApproach: 'GSCA' }, [])).not.toContain(
      'f² definition',
    );
  });
  it('inadmissible PLSc draws kept: the note says a negative ρA is taken as |ρA|; dropped: no note', () => {
    const plsc = { method: 'pls' as const, consistent: true };
    expect(show({ ...plsc, bootInadmissible: 'keep' }, [])).toContain(
      'uses |ρA|, as cSEM and matrixpls do',
    );
    expect(show({ ...plsc, bootInadmissible: 'drop' }, [])).not.toContain('uses |ρA|');
  });

  it('repeated indicators offer each second-order construct’s direction, which reaches the PLS request', () => {
    useStore.getState().newProject();
    useStore.setState({
      model,
      data,
      settings: { ...DEFAULT_SETTINGS, method: 'pls', hocApproach: 'repeated' },
      selection: { nodes: [], edges: [] },
    });
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<Inspector />));
    const group = host.querySelector('[aria-label="How Gamma relates to its dimensions"]')!;
    const buttons = [...group.querySelectorAll('button')];
    expect(buttons.map((b) => b.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    act(() => buttons[1].click());
    const g = () => useStore.getState().model.constructs.find((c) => c.id === 'G')!;
    expect(g().hocDirection).toBe('reflective');
    const opts = {
      scheme: 'path' as const,
      consistent: false,
      missing: 'mean' as const,
      tolerance: 1e-7,
      maxIter: 300,
      hocApproach: 'repeated' as const,
    };
    const spec = toSpec(useStore.getState().model);
    const plain = {
      ...spec,
      constructs: spec.constructs.map(({ predefinedWeights: _w, ...k }) => k),
    };
    const req = plsRequest(data, plain, opts, 'seminr') as {
      model: { constructs: { name: string; hocDirection?: string }[] };
    };
    expect(req.model.constructs.find((c) => c.name === 'Gamma')!.hocDirection).toBe('reflective');
    act(() =>
      [
        ...host
          .querySelector('[aria-label="How Gamma relates to its dimensions"]')!
          .querySelectorAll('button'),
      ][0].click(),
    );
    expect(g().hocDirection).toBeUndefined();
    act(() => root.unmount());
    // Not offered with a two-stage approach.
    useStore.setState({
      settings: { ...DEFAULT_SETTINGS, method: 'pls', hocApproach: 'two_stage' },
    });
    expect(render()).not.toContain('relates to its dimensions');
  });

  it('WLSMV offers Mplus 5’s test statistic, which reaches the lavaan request', () => {
    useStore.getState().newProject();
    useStore.setState({
      model: { ...model, ordered: ['a1'] },
      data,
      settings: { ...DEFAULT_SETTINGS, method: 'cbsem', estimator: 'WLSMV' },
      selection: { nodes: [], edges: [] },
    });
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<Inspector />));
    const sel = host.querySelector<HTMLSelectElement>('#cb-wlsmv-test')!;
    expect(sel.value).toBe('scaledShifted');
    act(() => {
      sel.value = 'meanVariance';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => root.unmount());
    const m = useStore.getState().model;
    expect(m.wlsmvTest).toBe('meanVariance');
    const req = cbRequest(data, toSpec(m), 'casewise', 'WLSMV') as {
      model: { wlsmvTest?: string };
    };
    expect(req.model.wlsmvTest).toBe('meanVariance');
    useStore.getState().setWlsmvTest(null);
    expect(useStore.getState().model.wlsmvTest).toBeUndefined();
  });

  it('ML offers LISREL’s C2, which reaches the lavaan request and the built-in engine; MLM does not offer it', () => {
    const label = 'Also LISREL 8’s fit from the normal-theory χ² (C2)';
    expect(show({ method: 'cbsem', estimator: 'MLM' }, [])).not.toContain(label);
    useStore.getState().newProject();
    useStore.setState({
      model: { ...model, ordered: [] },
      data,
      settings: { ...DEFAULT_SETTINGS, method: 'cbsem', estimator: 'ML' },
      selection: { nodes: [], edges: [] },
    });
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<Inspector />));
    const box = [...host.querySelectorAll('label.check')]
      .find((l) => l.textContent!.includes(label))!
      .querySelector('input')!;
    expect(box.checked).toBe(false);
    act(() => box.click());
    act(() => root.unmount());
    const m = useStore.getState().model;
    expect(m.lisrelC2).toBe(true);
    const req = cbRequest(data, toSpec(m), 'casewise', 'ML') as { model: { lisrelC2?: boolean } };
    expect(req.model.lisrelC2).toBe(true);
    // (the built-in engine's C2: src/examples/tabachnick.webr.test.ts, against the book)
    useStore.getState().setLisrelC2(false);
    expect(useStore.getState().model.lisrelC2).toBeUndefined();
  });

  it('ULS offers LISREL’s weighting, which reaches the lavaan request and the built-in engine; ML does not offer it', () => {
    const label = 'ULS as LISREL and EQS';
    expect(show({ method: 'cbsem', estimator: 'ML' }, [])).not.toContain(label);
    useStore.getState().newProject();
    useStore.setState({
      model: { ...model, ordered: [] },
      data,
      settings: { ...DEFAULT_SETTINGS, method: 'cbsem', estimator: 'ULS' },
      selection: { nodes: [], edges: [] },
    });
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<Inspector />));
    const box = [...host.querySelectorAll('label.check')]
      .find((l) => l.textContent!.includes(label))!
      .querySelector('input')!;
    expect(box.checked).toBe(false);
    act(() => box.click());
    act(() => root.unmount());
    const m = useStore.getState().model;
    expect(m.ulsWeights).toBe('lisrel');
    expect(toSpec(m).ulsWeights).toBe('lisrel');
    const req = cbRequest(data, toSpec(m), 'casewise', 'ULS') as { model: { ulsWeights?: string } };
    expect(req.model.ulsWeights).toBe('lisrel');
    // (both engines against Bollen's ULS column: src/examples/bollen1989.test.ts, bollenFit.webr.test.ts)
    useStore.getState().setUlsWeights(false);
    expect(useStore.getState().model.ulsWeights).toBeUndefined();
  });

  it('MLM, MLMV and MLR offer the fit as Mplus prints it, which reaches the lavaan request; ML does not offer it', () => {
    const ml = show({ method: 'cbsem', estimator: 'ML' }, []);
    expect(ml).not.toContain('Fit as Mplus');
    expect(ml).not.toContain('Scaled χ² and fit as Mplus');
    for (const estimator of ['MLM', 'MLMV', 'MLR'] as const) {
      const label = estimator === 'MLR' ? 'Fit as Mplus' : 'Scaled χ² and fit as Mplus';
      useStore.getState().newProject();
      useStore.setState({
        model: { ...model, ordered: [] },
        data,
        settings: { ...DEFAULT_SETTINGS, method: 'cbsem', estimator },
        selection: { nodes: [], edges: [] },
      });
      const host = document.createElement('div');
      const root = createRoot(host);
      act(() => root.render(<Inspector />));
      const box = [...host.querySelectorAll('label.check')]
        .find((l) => l.textContent!.includes(label))!
        .querySelector('input')!;
      expect(box.checked).toBe(false);
      act(() => box.click());
      act(() => root.unmount());
      const m = useStore.getState().model;
      expect(m.mimic).toBe('Mplus');
      const req = cbRequest(data, toSpec(m), 'casewise', estimator) as {
        model: { mimic?: string };
      };
      expect(req.model.mimic).toBe('Mplus');
    }
  });
});

describe('items loading directly on a higher-order factor', () => {
  it('are chosen among its factor components’ items and reach the lavaan request', () => {
    useStore.getState().newProject();
    useStore.setState({
      model: { ...model, ordered: [] },
      data,
      settings: { ...DEFAULT_SETTINGS, method: 'cbsem', engine: 'r' },
      selection: { nodes: ['G'], edges: [] },
    });
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<Inspector />));
    const boxes = [...host.querySelectorAll('details.direct-items label.check')];
    // (Beta is a composite: its items are not offered)
    expect(boxes.map((l) => l.textContent)).toEqual(['a1', 'a2', 'a3']);
    act(() => boxes[1].querySelector('input')!.click());
    act(() => root.unmount());
    const m = useStore.getState().model;
    expect(m.constructs.find((c) => c.id === 'G')!.directItems).toEqual(['a2']);
    const req = cbRequest(data, toSpec(m), 'casewise', 'ML') as {
      model: { constructs: { name: string; directItems?: string[] }[] };
    };
    expect(req.model.constructs.find((c) => c.name === 'Gamma')!.directItems).toEqual(['a2']);
  });
});
