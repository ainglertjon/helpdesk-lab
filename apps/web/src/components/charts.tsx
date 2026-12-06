// Small, dependency-free charts rendered on the server as SVG/HTML.
// Colors come from --series-* tokens (validated light and dark); text always uses text tokens.
// Every chart has hover detail (per-mark <title>) and a table view.

export const fmtPct = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${Math.round(x * 100)}%`);
export const fmtHours = (h: number | null | undefined) => {
  if (h === null || h === undefined) return "—";
  if (h < 1) return `${Math.round(h * 60)}m`;
  if (h < 48) return `${h.toFixed(1)}h`;
  return `${(h / 24).toFixed(1)}d`;
};

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow * 4 >= v)! * pow;
  return step * 4;
}

/** A column with a 4px rounded data-end and a square baseline. */
function column(x: number, y: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function StatTile({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "bad" | "warn" | "ok" }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className={`stat-value${tone ? ` stat-${tone}` : ""}`}>{value}</div>
      {note ? <div className="stat-note">{note}</div> : null}
    </div>
  );
}

/** Grouped columns: two series per bucket (e.g. created vs resolved). */
export function GroupedColumns({ data, series, labelOf, title }: {
  data: { key: string; values: [number, number] }[];
  series: [string, string];
  labelOf: (key: string) => string;
  title: string;
}) {
  const W = 760, H = 220, L = 34, R = 8, T = 10, B = 26;
  const plotW = W - L - R, plotH = H - T - B;
  const max = niceMax(Math.max(1, ...data.flatMap((d) => d.values)));
  const band = plotW / Math.max(1, data.length);
  const barW = Math.max(2, Math.min(24, (band - 8) / 2));
  const y = (v: number) => T + plotH - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * max));
  const every = Math.ceil(data.length / 8);

  return (
    <figure className="chart">
      <div className="legend-row" aria-hidden="true">
        <span><i className="key key-1" />{series[0]}</span>
        <span><i className="key key-2" />{series[1]}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="chart-svg">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={t === 0 ? "axis" : "grid"} />
            <text x={L - 6} y={y(t) + 4} className="tick" textAnchor="end">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = L + band * i + band / 2;
          const x1 = cx - barW - 1, x2 = cx + 1; // 2px gap between the pair
          return (
            <g key={d.key} className="band">
              <rect x={L + band * i} y={T} width={band} height={plotH} className="hit">
                <title>{`${labelOf(d.key)}: ${d.values[0]} ${series[0].toLowerCase()}, ${d.values[1]} ${series[1].toLowerCase()}`}</title>
              </rect>
              <path d={column(x1, y(d.values[0]), barW, T + plotH - y(d.values[0]))} className="mark-1" />
              <path d={column(x2, y(d.values[1]), barW, T + plotH - y(d.values[1]))} className="mark-2" />
              {i % every === 0 || i === data.length - 1 ? <text x={cx} y={H - 8} className="tick" textAnchor="middle">{labelOf(d.key)}</text> : null}
            </g>
          );
        })}
      </svg>
      <details className="table-view">
        <summary>Table view</summary>
        <table className="dt">
          <thead><tr><th>Period</th><th>{series[0]}</th><th>{series[1]}</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.key}><td>{labelOf(d.key)}</td><td>{d.values[0]}</td><td>{d.values[1]}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

/** Horizontal bars of a 0–100% value, one per row, value at the tip. Single series: no legend. */
export function PercentBars({ rows }: { rows: { label: string; value: number | null; detail: string }[] }) {
  return (
    <div className="pbars" role="list">
      {rows.map((r) => (
        <div key={r.label} className="pbar" role="listitem" title={`${r.label}: ${fmtPct(r.value)} (${r.detail})`}>
          <span className="pbar-label">{r.label}</span>
          <span className="pbar-track">
            {r.value !== null ? <span className="pbar-fill" style={{ width: `${Math.max(1, r.value * 100)}%` }} /> : null}
            <span className="pbar-value">{r.value !== null ? fmtPct(r.value) : "No finished clocks"}</span>
          </span>
          <span className="pbar-detail small muted">{r.detail}</span>
        </div>
      ))}
    </div>
  );
}
