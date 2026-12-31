// The mixture model drawn as Mplus draws mixtures: observed variables as boxes, latent class variables as circles,
// factors as ellipses; an arrow from a class variable points at what differs between its classes, covariates point
// at the class variables they predict (or, directly, at an outcome), two-headed arrows are associations.

import type { DiagramEdge, DiagramNode } from './mixtureGuided';

const ROW = 38;
const PAD = 14;
const CLASS_R = 21;
const textWidth = (s: string) => Math.max(36, s.length * 7 + 18);

interface Placed extends DiagramNode {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where each node goes: covariates on the left, latent variables in the middle, outcomes on the right. */
export function layoutDiagram(nodes: DiagramNode[]) {
  const cols = {
    covariate: nodes.filter((n) => n.role === 'covariate'),
    latent: nodes.filter((n) => n.role === 'latent'),
    outcome: nodes.filter((n) => n.role === 'outcome'),
  };
  const height =
    Math.max(1, cols.covariate.length, cols.latent.length * 1.6, cols.outcome.length) * ROW +
    2 * PAD;
  const wCov = Math.max(0, ...cols.covariate.map((n) => textWidth(n.id)));
  const wOut = Math.max(0, ...cols.outcome.map((n) => textWidth(n.id)));
  const wLat = Math.max(
    2 * CLASS_R,
    ...cols.latent.map((n) => (n.kind === 'factor' ? textWidth(n.id) + 10 : 0)),
  );
  const gap = 90;
  const xCov = PAD + wCov / 2;
  const xLat = PAD + (wCov ? wCov + gap : 0) + wLat / 2 + (wCov ? 0 : 20);
  const xOut = xLat + wLat / 2 + gap + wOut / 2;
  const place = (list: DiagramNode[], x: number): Placed[] =>
    list.map((n, i) => {
      const y = (height / (list.length + 1)) * (i + 1);
      const w =
        n.kind === 'class'
          ? 2 * CLASS_R
          : n.kind === 'factor'
            ? textWidth(n.id) + 10
            : textWidth(n.id);
      const h = n.kind === 'class' ? 2 * CLASS_R : n.kind === 'factor' ? 34 : 26;
      return { ...n, x, y, w, h };
    });
  const placed = [
    ...place(cols.covariate, xCov),
    ...place(cols.latent, xLat),
    ...place(cols.outcome, xOut),
  ];
  return { placed, width: xOut + wOut / 2 + PAD + (cols.outcome.length ? 0 : 40), height };
}

/** The point where the line from a node's centre towards (tx, ty) leaves the node's outline. */
function exitPoint(n: Placed, tx: number, ty: number): [number, number] {
  const dx = tx - n.x;
  const dy = ty - n.y;
  const len = Math.hypot(dx, dy) || 1;
  if (n.kind !== 'observed') {
    const rx = n.w / 2;
    const ry = n.h / 2;
    const t = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
    return [n.x + dx * t, n.y + dy * t];
  }
  const sx = dx === 0 ? Infinity : n.w / 2 / Math.abs(dx);
  const sy = dy === 0 ? Infinity : n.h / 2 / Math.abs(dy);
  const s = Math.min(sx, sy);
  return Number.isFinite(s) ? [n.x + dx * s, n.y + dy * s] : [n.x + (dx / len) * (n.w / 2), n.y];
}

export function MixtureDiagram({ nodes, edges }: { nodes: DiagramNode[]; edges: DiagramEdge[] }) {
  if (!nodes.length) return null;
  const { placed, width, height } = layoutDiagram(nodes);
  const at = new Map(placed.map((n) => [n.id, n]));
  return (
    <svg
      className="mixture-diagram"
      role="img"
      aria-label="Model diagram"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ maxWidth: '100%', height: 'auto' }}
    >
      <defs>
        <marker
          id="mix-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0,0 L10,5 L0,10 z" fill="var(--text-2)" />
        </marker>
      </defs>
      {edges.map((e) => {
        const a = at.get(e.from);
        const b = at.get(e.to);
        if (!a || !b) return null;
        const key = `${e.kind}:${e.from}:${e.to}`;
        if (e.kind === 'with') {
          // (a curved two-headed arrow beside the column)
          const [x1, y1] = exitPoint(a, a.x - 60, a.y);
          const [x2, y2] = exitPoint(b, b.x - 60, b.y);
          const bend = Math.min(x1, x2) - 26 - Math.abs(y2 - y1) * 0.15;
          return (
            <path
              key={key}
              d={`M${x1},${y1} C${bend},${y1} ${bend},${y2} ${x2},${y2}`}
              fill="none"
              stroke="var(--text-2)"
              strokeWidth={1.3}
              markerStart="url(#mix-arrow)"
              markerEnd="url(#mix-arrow)"
            />
          );
        }
        const [x1, y1] = exitPoint(a, b.x, b.y);
        const [x2, y2] = exitPoint(b, a.x, a.y);
        const fromClass = a.kind === 'class';
        return (
          <line
            key={key}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={fromClass ? 'var(--accent)' : 'var(--text-2)'}
            strokeWidth={1.3}
            strokeDasharray={fromClass ? '5 3' : undefined}
            markerEnd="url(#mix-arrow)"
          />
        );
      })}
      {placed.map((n) =>
        n.kind === 'observed' ? (
          <g key={n.id}>
            <rect
              x={n.x - n.w / 2}
              y={n.y - n.h / 2}
              width={n.w}
              height={n.h}
              rx={3}
              fill="var(--surface)"
              stroke="var(--border-strong)"
            />
            <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize={12} fill="var(--text)">
              {n.id}
            </text>
          </g>
        ) : (
          <g key={n.id}>
            <ellipse
              cx={n.x}
              cy={n.y}
              rx={n.w / 2}
              ry={n.h / 2}
              fill={n.kind === 'class' ? 'var(--accent-soft)' : 'var(--surface-2)'}
              stroke={n.kind === 'class' ? 'var(--accent)' : 'var(--border-strong)'}
            />
            <text
              x={n.x}
              y={n.y + 4}
              textAnchor="middle"
              fontSize={12}
              fontWeight={600}
              fill="var(--text)"
            >
              {n.id}
            </text>
          </g>
        ),
      )}
    </svg>
  );
}
