// Path diagrams of syntax-written models (analyses/pathPicture.ts): one panel per level of a multilevel model.
// Boxes are observed variables, dashed boxes lagged values (y at t − 1), ellipses factors, circles random effects;
// a random slope or loading is a dot on its arrow. Covariances among many variables of one column are drawn as one
// bracket ("all covary") rather than a tangle of curves.

import {
  notesInside,
  exitPoint,
  layoutPanel,
  type Placed,
  type PictureEdge,
  type PicturePanel,
} from './pathPicture';

const STROKE = 'var(--text-2)';

function Arrowhead({ id }: { id: string }) {
  return (
    <marker
      id={id}
      viewBox="0 0 10 10"
      refX="9"
      refY="5"
      markerWidth="7"
      markerHeight="7"
      orient="auto-start-reverse"
    >
      <path d="M0,0 L10,5 L0,10 z" fill={STROKE} />
    </marker>
  );
}

/** A complete set of covariances among nodes of one column: drawn as a bracket. */
function bracketOf(edges: PictureEdge[], at: Map<string, Placed>) {
  const withs = edges.filter((e) => e.kind === 'with');
  const ids = [...new Set(withs.flatMap((e) => [e.from, e.to]))];
  const nodes = ids.map((id) => at.get(id)).filter((n): n is Placed => !!n);
  const complete = ids.length >= 3 && withs.length === (ids.length * (ids.length - 1)) / 2;
  if (!complete || nodes.length !== ids.length || new Set(nodes.map((n) => n.x)).size !== 1)
    return null;
  // (only a run of the column: a node between them that is not in the set would look as if it covaried too)
  const top = Math.min(...nodes.map((n) => n.y));
  const bottom = Math.max(...nodes.map((n) => n.y));
  const between = [...at.values()].filter((n) => n.x === nodes[0].x && n.y > top && n.y < bottom);
  if (between.some((n) => !ids.includes(n.id))) return null;
  return nodes;
}

function Panel({ panel, id }: { panel: PicturePanel; id: string }) {
  const { placed, width, height } = layoutPanel(panel);
  const at = new Map(placed.map((n) => [n.id, n]));
  const bracket = bracketOf(panel.edges, at);
  const into = new Set(panel.edges.filter((e) => e.kind === 'arrow').map((e) => e.to));
  // (room beside the curves for the fixed values written on them)
  const curveText = Math.max(
    0,
    ...panel.edges
      .filter((e) => e.kind === 'with' && e.value)
      .map((e) => e.value!.length * 6.5 + 40),
  );
  const extra = bracket ? 170 : Math.max(40, 2 * curveText);
  const marker = `${id}-arrow`;
  return (
    <svg
      className="path-diagram"
      role="img"
      aria-label={`${panel.title} level diagram`}
      width={width + extra}
      height={height}
      viewBox={`-${extra / 2} 0 ${width + extra} ${height}`}
      style={{ maxWidth: '100%', height: 'auto' }}
    >
      <defs>
        <Arrowhead id={marker} />
      </defs>
      {panel.edges.map((e) => {
        const a = at.get(e.from);
        const b = at.get(e.to);
        if (!a || !b) return null;
        const key = `${e.kind}:${e.from}:${e.to}`;
        if (e.kind === 'with') {
          if (bracket) return null;
          // (a curve beside the column, on the side no arrow comes in from)
          const side = into.has(a.id) || into.has(b.id) ? 1 : -1;
          const [x1, y1] = exitPoint(a, a.x + side * 60, a.y);
          const [x2, y2] = exitPoint(b, b.x + side * 60, b.y);
          const bend =
            (side > 0 ? Math.max(x1, x2) : Math.min(x1, x2)) +
            side * (24 + Math.abs(y2 - y1) * 0.15);
          return (
            <g key={key}>
              <path
                d={`M${x1},${y1} C${bend},${y1} ${bend},${y2} ${x2},${y2}`}
                fill="none"
                stroke={STROKE}
                strokeWidth={1.2}
                markerStart={`url(#${marker})`}
                markerEnd={`url(#${marker})`}
              />
              {e.value && (
                // (a fixed value, e.g. a twin model's genetic correlation: beside the curve's outer point)
                <text
                  x={x1 + (bend - x1) * 0.75 + side * 4}
                  y={(y1 + y2) / 2 + 4}
                  textAnchor={side > 0 ? 'start' : 'end'}
                  fontSize={11}
                  fill="var(--text-2)"
                >
                  {e.value}
                </text>
              )}
            </g>
          );
        }
        const [x1, y1] = exitPoint(a, b.x, b.y);
        const [x2, y2] = exitPoint(b, a.x, a.y);
        // (the dot nearer the predictor on arrows that go down, nearer the outcome on arrows that go up: arrows
        // that cross keep their dots and labels apart)
        // (a fixed value near the arrowhead: arrows that fan out from one variable keep their values apart)
        const t = e.value && !e.random ? 0.82 : Math.abs(y2 - y1) < 4 ? 0.4 : y2 > y1 ? 0.28 : 0.64;
        const mx = x1 + (x2 - x1) * t;
        const my = y1 + (y2 - y1) * t;
        return (
          <g key={key}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={STROKE}
              strokeWidth={1.3}
              markerEnd={`url(#${marker})`}
            />
            {e.random && (
              <>
                <circle cx={mx} cy={my} r={3.6} fill="var(--accent)" />
                <text
                  x={mx + 5}
                  y={my - 6}
                  fontSize={11}
                  fill="var(--accent)"
                  className="path-diagram-label"
                >
                  {e.random}
                </text>
              </>
            )}
            {e.value &&
              !e.random &&
              (() => {
                // (beside the line, on its upper side)
                const len = Math.hypot(x2 - x1, y2 - y1) || 1;
                let nx = -(y2 - y1) / len;
                let ny = (x2 - x1) / len;
                if (ny > 0) {
                  nx = -nx;
                  ny = -ny;
                }
                return (
                  <text
                    x={mx + nx * 8}
                    y={my + ny * 8 + 4}
                    textAnchor="middle"
                    fontSize={11}
                    fill="var(--text-2)"
                  >
                    {e.value}
                  </text>
                );
              })()}
          </g>
        );
      })}
      {bracket && (
        <g>
          {(() => {
            // (on the side no arrow leaves from: left of variables that point at others, as factors do)
            const left = panel.edges.some(
              (e) => e.kind === 'arrow' && bracket.some((n) => n.id === e.from),
            );
            const side = left ? -1 : 1;
            // (arrows on both sides: the words under the column, not beside it, where arrows run)
            const crowded =
              left &&
              panel.edges.some((e) => e.kind === 'arrow' && bracket.some((n) => n.id === e.to));
            const x = left
              ? Math.min(...bracket.map((n) => n.x - n.w / 2)) - 14
              : Math.max(...bracket.map((n) => n.x + n.w / 2)) + 14;
            const top = Math.min(...bracket.map((n) => n.y));
            const bottom = Math.max(...bracket.map((n) => n.y));
            return (
              <>
                <path
                  d={`M${x},${top} h${8 * side} V${bottom} h${-8 * side}`}
                  fill="none"
                  stroke={STROKE}
                  strokeWidth={1.2}
                />
                {bracket.map((n) => (
                  <line
                    key={n.id}
                    x1={n.x + (side * n.w) / 2}
                    y1={n.y}
                    x2={x}
                    y2={n.y}
                    stroke={STROKE}
                    strokeWidth={0.8}
                    strokeDasharray="2 2"
                  />
                ))}
                <text
                  x={crowded ? bracket[0].x : x + 13 * side}
                  y={crowded ? bottom + bracket[0].h / 2 + 16 : (top + bottom) / 2 + 4}
                  fontSize={11}
                  fill="var(--text-2)"
                  textAnchor={crowded ? 'middle' : left ? 'end' : 'start'}
                >
                  all covary
                </text>
              </>
            );
          })()}
        </g>
      )}
      {placed.map((n) => {
        const label = n.label ?? n.id;
        const notes = n.marks ?? [];
        const inside = notesInside(n);
        const shape =
          n.kind === 'factor' || n.kind === 'random' ? (
            <ellipse
              cx={n.x}
              cy={n.y}
              rx={n.w / 2}
              ry={n.h / 2}
              fill={n.kind === 'random' ? 'var(--accent-soft)' : 'var(--surface-2)'}
              stroke={n.kind === 'random' ? 'var(--accent)' : STROKE}
              strokeWidth={1.4}
            />
          ) : (
            <rect
              x={n.x - n.w / 2}
              y={n.y - n.h / 2}
              width={n.w}
              height={n.h}
              rx={3}
              fill="var(--surface)"
              stroke={STROKE}
              strokeWidth={1.3}
              strokeDasharray={n.kind === 'lag' ? '4 3' : undefined}
            />
          );
        return (
          <g key={n.id}>
            {shape}
            <text
              x={n.x}
              y={n.y + 4 - (inside ? 6 * notes.length : 0)}
              textAnchor="middle"
              fontSize={12}
              fill="var(--text)"
              className="path-diagram-label"
            >
              {label}
            </text>
            {notes.map((m, i) => (
              <text
                key={m}
                x={n.x}
                y={inside ? n.y + 4 - 6 * notes.length + 13 * (i + 1) : n.y + n.h / 2 + 12 + i * 12}
                textAnchor="middle"
                fontSize={10}
                fill="var(--accent)"
              >
                {m}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

/** The panels of a model, each titled with its level. */
export function PathDiagram({ panels, idPrefix }: { panels: PicturePanel[]; idPrefix: string }) {
  if (!panels.length) return null;
  return (
    <div className="path-diagrams">
      {panels.map((p, i) => (
        <figure className="path-panel" key={p.title}>
          {panels.length > 1 && <figcaption>{p.title} level</figcaption>}
          <Panel panel={p} id={`${idPrefix}-${i}`} />
        </figure>
      ))}
    </div>
  );
}
