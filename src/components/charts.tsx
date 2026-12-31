import { useId } from "react";
import type { FeatureContribution, ReliabilityBin, RiskTier, RocPoint } from "../types";
import { num, pct } from "../lib/format";

export function tierColor(tier: RiskTier): string {
  switch (tier) {
    case "critical":
      return "var(--tier-critical)";
    case "high":
      return "var(--tier-high)";
    case "elevated":
      return "var(--tier-elevated)";
    default:
      return "var(--tier-low)";
  }
}

/* ------------------------------------------------------------------ */
/* Risk gauge — SVG radial arc                                         */
/* ------------------------------------------------------------------ */
export function RiskGauge({
  probability,
  tier,
  size = 148,
  label = "7-day hazard",
}: {
  probability: number;
  tier: RiskTier;
  size?: number;
  label?: string;
}) {
  const stroke = 11;
  const r = (size - stroke) / 2 - 2;
  const cx = size / 2;
  const cy = size / 2;
  const startAngle = 135;
  const sweep = 270;
  const polar = (angleDeg: number, radius: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };
  const describeArc = (fraction: number) => {
    const clamped = Math.max(0, Math.min(1, fraction));
    const endAngle = startAngle + sweep * clamped;
    const start = polar(startAngle, r);
    const end = polar(endAngle, r);
    const largeArc = sweep * clamped > 180 ? 1 : 0;
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
  };
  const color = tierColor(tier);

  return (
    <svg
      className="gauge-svg"
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      role="img"
      aria-label={`${label}: ${pct(probability)} (${tier})`}
    >
      <path
        d={describeArc(1)}
        fill="none"
        stroke="var(--gauge-track)"
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      <path
        d={describeArc(probability / 0.8)}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      <text x={cx} y={cy + 4} textAnchor="middle" className="gauge-value">
        {(probability * 100).toFixed(0)}
        <tspan className="gauge-pct">%</tspan>
      </text>
      <text x={cx} y={cy + 28} textAnchor="middle" className="gauge-caption">
        {label.toUpperCase()}
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Sparkline                                                          */
/* ------------------------------------------------------------------ */
export function Sparkline({
  values,
  color = "var(--accent)",
  width = 108,
  height = 34,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1e-6, max - min);
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const d = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];

  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label="14-day hazard trend"
    >
      <path d={d} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={2.6} fill={color} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Risk trajectory area chart                                         */
/* ------------------------------------------------------------------ */
export function RiskTrajectoryChart({
  probs,
  labels,
  tier,
}: {
  probs: number[];
  labels: string[];
  tier: RiskTier;
}) {
  const gid = useId().replace(/:/g, "");
  const W = 520;
  const H = 220;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const n = probs.length;
  if (n < 2) return null;

  const maxVal = Math.max(0.45, Math.max(...probs) * 1.15);
  const xOf = (i: number) => padL + (i / (n - 1)) * (W - padL - padR);
  const yOf = (v: number) => padT + (1 - v / maxVal) * (H - padT - padB);

  const line = probs.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p).toFixed(1)}`).join(" ");
  const area = `${line} L ${xOf(n - 1).toFixed(1)} ${yOf(0).toFixed(1)} L ${xOf(0).toFixed(1)} ${yOf(0).toFixed(1)} Z`;
  const color = tierColor(tier);
  const thresholds = [0.12, 0.22, 0.36].filter((t) => t < maxVal);
  const ticks = [0, 0.2, 0.4, 0.6].filter((t) => t <= maxVal + 1e-6);
  const xTickIdx = [0, Math.floor((n - 1) / 2), n - 1];

  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="28-day 7-day hazard trajectory">
      <defs>
        <linearGradient id={`grad-${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={yOf(t)} y2={yOf(t)} stroke="var(--grid-line)" strokeWidth={1} />
          <text x={padL - 8} y={yOf(t) + 4} textAnchor="end" className="chart-tick">
            {Math.round(t * 100)}%
          </text>
        </g>
      ))}
      {thresholds.map((t) => (
        <g key={t}>
          <line
            x1={padL}
            x2={W - padR}
            y1={yOf(t)}
            y2={yOf(t)}
            stroke="var(--grid-strong)"
            strokeDasharray="3 4"
            strokeWidth={1}
          />
          <text x={W - padR} y={yOf(t) - 5} textAnchor="end" className="chart-threshold-label">
            {Math.round(t * 100)}% {t === 0.12 ? "elevated" : t === 0.22 ? "high" : "critical"}
          </text>
        </g>
      ))}
      <path d={area} fill={`url(#grad-${gid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      {xTickIdx.map((idx) => (
        <text key={idx} x={xOf(idx)} y={H - 8} textAnchor={idx === 0 ? "start" : idx === n - 1 ? "end" : "middle"} className="chart-tick">
          {labels[idx]}
        </text>
      ))}
      <circle cx={xOf(n - 1)} cy={yOf(probs[n - 1])} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={2} />
      <text
        x={Math.min(xOf(n - 1) - 8, W - padR - 4)}
        y={Math.max(14, yOf(probs[n - 1]) - 10)}
        textAnchor="end"
        className="chart-end-label"
        fill={color}
      >
        {pct(probs[n - 1])}
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Daily load bars + EWMA ACWR overlay                                */
/* ------------------------------------------------------------------ */
export function LoadAcwrChart({
  loads,
  acwrs,
  labels,
  b2b,
}: {
  loads: number[];
  acwrs: number[];
  labels: string[];
  b2b: boolean[];
}) {
  const W = 520;
  const H = 190;
  const padL = 40;
  const padR = 40;
  const padT = 14;
  const padB = 26;
  const n = loads.length;
  if (n < 2) return null;

  const maxLoad = Math.max(...loads) * 1.1;
  const minAcwr = 0.55;
  const maxAcwr = 1.75;
  const bw = (W - padL - padR) / n;
  const xCenter = (i: number) => padL + (i + 0.5) * bw;
  const yLoad = (v: number) => padT + (1 - v / maxLoad) * (H - padT - padB);
  const yAcwr = (v: number) => padT + (1 - (v - minAcwr) / (maxAcwr - minAcwr)) * (H - padT - padB);

  const acwrLine = acwrs
    .map((v, i) => `${i === 0 ? "M" : "L"} ${xCenter(i).toFixed(1)} ${yAcwr(Math.max(minAcwr, Math.min(maxAcwr, v))).toFixed(1)}`)
    .join(" ");
  const xTickIdx = [0, Math.floor((n - 1) / 2), n - 1];

  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily training load bars and EWMA acute chronic workload ratio line">
      {/* ACWR sweet-spot band 0.8 - 1.3 */}
      <rect
        x={padL}
        y={yAcwr(1.3)}
        width={W - padL - padR}
        height={Math.max(1, yAcwr(0.8) - yAcwr(1.3))}
        fill="var(--band-ok)"
      />
      <line x1={padL} x2={W - padR} y1={yAcwr(1.0)} y2={yAcwr(1.0)} stroke="var(--grid-strong)" strokeDasharray="3 4" />
      <text x={W - padR + 6} y={yAcwr(1.5) + 4} className="chart-tick">
        1.5
      </text>
      <text x={W - padR + 6} y={yAcwr(1.0) + 4} className="chart-tick">
        1.0
      </text>
      <text x={W - padR + 6} y={yAcwr(0.6) + 4} className="chart-tick">
        0.6
      </text>
      <text x={W - padR + 6} y={padT + 2} className="chart-axis-label">
        ACWR
      </text>

      {loads.map((v, i) => {
        const y = yLoad(v);
        const h = Math.max(1, H - padB - y);
        return (
          <rect
            key={i}
            x={xCenter(i) - bw * 0.32}
            y={y}
            width={bw * 0.64}
            height={h}
            rx={Math.min(2, bw * 0.3)}
            fill={b2b[i] ? "var(--ink-soft)" : "var(--bar-load)"}
            opacity={b2b[i] ? 0.75 : 0.85}
          >
            <title>
              {labels[i]}: load {Math.round(v)} AU{b2b[i] ? " · back-to-back" : ""}
            </title>
          </rect>
        );
      })}

      <path d={acwrLine} fill="none" stroke="var(--accent)" strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      <circle
        cx={xCenter(n - 1)}
        cy={yAcwr(Math.max(minAcwr, Math.min(maxAcwr, acwrs[n - 1])))}
        r={4}
        fill="var(--accent)"
        stroke="var(--surface)"
        strokeWidth={2}
      />

      {xTickIdx.map((idx) => (
        <text key={idx} x={xCenter(idx)} y={H - 8} textAnchor="middle" className="chart-tick">
          {labels[idx]}
        </text>
      ))}
      <text x={padL - 6} y={padT + 8} textAnchor="end" className="chart-axis-label">
        Load
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Feature contribution bars (log-odds)                               */
/* ------------------------------------------------------------------ */
export function DriverBars({ contribs, limit = 5 }: { contribs: FeatureContribution[]; limit?: number }) {
  const shown = contribs.slice(0, limit);
  const maxAbs = Math.max(0.15, ...shown.map((c) => Math.abs(c.logOddsContribution)));
  const W = 420;
  const rowH = 34;
  const H = shown.length * rowH + 10;
  const labelW = 160;
  const zeroX = labelW + 74;
  const barMaxW = W - zeroX - 46;

  return (
    <svg className="chart-svg driver-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Top feature contributions to this player's log-odds">
      {shown.map((c, i) => {
        const y = i * rowH + 6;
        const pos = c.logOddsContribution >= 0;
        const bw = (Math.abs(c.logOddsContribution) / maxAbs) * barMaxW;
        const x = pos ? zeroX : zeroX - bw;
        return (
          <g key={c.key}>
            <text x={0} y={y + 14} className="driver-label">
              {c.label}
            </text>
            <text x={0} y={y + 27} className="driver-sub">
              {num(c.rawValue, c.unit === "ratio" || c.unit === "× baseline" ? 2 : 1)} {c.unit}
            </text>
            <line x1={zeroX} x2={zeroX} y1={y} y2={y + rowH - 6} stroke="var(--grid-line)" />
            <rect
              x={x}
              y={y + 6}
              width={Math.max(2, bw)}
              height={12}
              rx={3}
              fill={pos ? "var(--accent)" : "var(--teal)"}
              opacity={pos ? 0.9 : 0.8}
            />
            <text
              x={W - 2}
              y={y + 17}
              textAnchor="end"
              className="driver-val"
              fill={pos ? "var(--accent-ink)" : "var(--teal-ink)"}
            >
              {c.logOddsContribution > 0 ? "+" : ""}
              {c.logOddsContribution.toFixed(2)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* ROC curve chart                                                    */
/* ------------------------------------------------------------------ */
export function RocChart({
  model,
  ewma,
  rolling,
}: {
  model: RocPoint[];
  ewma: RocPoint[];
  rolling: RocPoint[];
}) {
  const W = 430;
  const H = 320;
  const padL = 46;
  const padR = 16;
  const padT = 18;
  const padB = 42;
  const xOf = (fpr: number) => padL + fpr * (W - padL - padR);
  const yOf = (tpr: number) => padT + (1 - tpr) * (H - padT - padB);
  const toPath = (pts: RocPoint[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(p.fpr).toFixed(1)} ${yOf(p.tpr).toFixed(1)}`).join(" ");

  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Receiver operating characteristic curves comparing the multivariate model to EWMA and rolling ACWR">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={yOf(t)} y2={yOf(t)} stroke="var(--grid-line)" />
          <line x1={xOf(t)} x2={xOf(t)} y1={padT} y2={H - padB} stroke="var(--grid-line)" />
          <text x={padL - 8} y={yOf(t) + 4} textAnchor="end" className="chart-tick">
            {t.toFixed(2).replace(/^0/, "")}
          </text>
          <text x={xOf(t)} y={H - padB + 16} textAnchor="middle" className="chart-tick">
            {t.toFixed(2).replace(/^0/, "")}
          </text>
        </g>
      ))}
      <line
        x1={xOf(0)}
        y1={yOf(0)}
        x2={xOf(1)}
        y2={yOf(1)}
        stroke="var(--grid-strong)"
        strokeDasharray="4 4"
      />
      <path d={toPath(rolling)} fill="none" stroke="var(--ink-muted)" strokeWidth={1.8} strokeDasharray="5 3" />
      <path d={toPath(ewma)} fill="none" stroke="var(--slate)" strokeWidth={2} />
      <path d={toPath(model)} fill="none" stroke="var(--accent)" strokeWidth={2.8} strokeLinejoin="round" />

      <text x={padL + 6} y={padT + 12} className="chart-axis-label">
        True positive rate
      </text>
      <text x={W - padR} y={H - 6} textAnchor="end" className="chart-axis-label">
        False positive rate
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Reliability diagram (predicted vs observed by risk quantile)       */
/* ------------------------------------------------------------------ */
export function ReliabilityChart({ bins }: { bins: ReliabilityBin[] }) {
  const W = 430;
  const H = 320;
  const padL = 46;
  const padR = 16;
  const padT = 18;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxV = Math.max(0.2, ...bins.map((b) => Math.max(b.meanPredicted, b.observedRate))) * 1.15;
  const yOf = (v: number) => padT + (1 - v / maxV) * plotH;
  const groupW = plotW / Math.max(1, bins.length);

  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Calibration reliability diagram comparing predicted and observed soft-tissue event rates by risk quantile">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
        const v = maxV * f;
        return (
          <g key={f}>
            <line x1={padL} x2={W - padR} y1={yOf(v)} y2={yOf(v)} stroke="var(--grid-line)" />
            <text x={padL - 8} y={yOf(v) + 4} textAnchor="end" className="chart-tick">
              {Math.round(v * 100)}%
            </text>
          </g>
        );
      })}
      {bins.map((b, i) => {
        const cx = padL + groupW * (i + 0.5);
        const bw = Math.min(20, groupW * 0.28);
        const yPred = yOf(b.meanPredicted);
        const yObs = yOf(b.observedRate);
        return (
          <g key={b.binIndex}>
            <rect x={cx - bw - 2} y={yPred} width={bw} height={Math.max(1, padT + plotH - yPred)} rx={3} fill="var(--chart-pred)" />
            <rect x={cx + 2} y={yObs} width={bw} height={Math.max(1, padT + plotH - yObs)} rx={3} fill="var(--accent)" />
            <circle cx={cx - bw / 2 - 2} cy={yPred} r={2.5} fill="var(--ink-muted)" />
            <circle cx={cx + bw / 2 + 2} cy={yObs} r={2.5} fill="var(--accent-ink)" />
            <text x={cx} y={H - padB + 16} textAnchor="middle" className="chart-tick">
              Q{b.binIndex}
            </text>
            <text x={cx} y={H - padB + 29} textAnchor="middle" className="chart-tick chart-tick-dim">
              n={b.count}
            </text>
          </g>
        );
      })}
      <g transform={`translate(${padL + 6}, ${padT + 2})`}>
        <rect width={10} height={10} rx={2} fill="var(--chart-pred)" />
        <text x={15} y={9} className="chart-legend-text">
          Predicted
        </text>
        <rect x={96} width={10} height={10} rx={2} fill="var(--accent)" />
        <text x={111} y={9} className="chart-legend-text">
          Observed
        </text>
      </g>
      <text x={padL} y={H - 5} className="chart-axis-label">
        Equal-mass risk quantiles (low → high predicted hazard)
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Counterfactual risk curve across planned minutes                   */
/* ------------------------------------------------------------------ */
export function RiskCurveChart({
  points,
  baselineMinutes,
  currentMinutes,
  capMinutes,
}: {
  points: { minutes: number; probability: number }[];
  baselineMinutes: number;
  currentMinutes: number;
  capMinutes: number;
}) {
  const W = 920;
  const H = 330;
  const padL = 56;
  const padR = 30;
  const padT = 24;
  const padB = 52;
  if (points.length < 2) return null;
  const maxM = Math.max(...points.map((p) => p.minutes));
  const maxP = Math.max(0.25, ...points.map((p) => p.probability)) * 1.12;
  const xOf = (m: number) => padL + (m / maxM) * (W - padL - padR);
  const yOf = (p: number) => padT + (1 - p / maxP) * (H - padT - padB);

  const line = points.map((pt, i) => `${i === 0 ? "M" : "L"} ${xOf(pt.minutes).toFixed(1)} ${yOf(pt.probability).toFixed(1)}`).join(" ");
  const area = `${line} L ${xOf(maxM).toFixed(1)} ${yOf(0).toFixed(1)} L ${xOf(0).toFixed(1)} ${yOf(0).toFixed(1)} Z`;
  const nearest = (m: number) => points.reduce((best, p) => (Math.abs(p.minutes - m) < Math.abs(best.minutes - m) ? p : best), points[0]);

  const current = nearest(currentMinutes);
  const base = nearest(baselineMinutes);
  const cap = nearest(capMinutes);
  const anchor = current.minutes > maxM * 0.72 ? "end" : current.minutes < maxM * 0.2 ? "start" : "middle";

  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Projected 7-day hazard as a function of planned game minutes">
      {[0, 0.2, 0.4, 0.6, 0.8].map((t) =>
        t <= maxP + 1e-6 ? (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={yOf(t)} y2={yOf(t)} stroke="var(--grid-line)" />
            <text x={padL - 8} y={yOf(t) + 4} textAnchor="end" className="chart-tick">
              {Math.round(t * 100)}%
            </text>
          </g>
        ) : null
      )}
      {[0, 8, 16, 24, 32, 40, 46]
        .filter((m) => m <= maxM)
        .map((m) => (
          <g key={m}>
            <line x1={xOf(m)} x2={xOf(m)} y1={padT} y2={H - padB} stroke="var(--grid-line)" strokeDasharray="2 4" />
            <text x={xOf(m)} y={H - padB + 18} textAnchor="middle" className="chart-tick">
              {m}m
            </text>
          </g>
        ))}

      <path d={area} fill="var(--accent-wash)" />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.6} strokeLinejoin="round" />

      {/* Baseline marker */}
      <line x1={xOf(base.minutes)} x2={xOf(base.minutes)} y1={padT} y2={H - padB} stroke="var(--tier-critical)" strokeDasharray="3 3" />
      <circle cx={xOf(base.minutes)} cy={yOf(base.probability)} r={4.5} fill="var(--tier-critical)" />

      {/* Staff cap marker */}
      <line x1={xOf(cap.minutes)} x2={xOf(cap.minutes)} y1={padT} y2={H - padB} stroke="var(--tier-low)" strokeDasharray="3 3" />
      <circle cx={xOf(cap.minutes)} cy={yOf(cap.probability)} r={4.5} fill="var(--tier-low)" />

      {/* Current plan marker */}
      <line x1={xOf(current.minutes)} x2={xOf(current.minutes)} y1={padT} y2={H - padB} stroke="var(--ink)" strokeWidth={1.2} />
      <circle cx={xOf(current.minutes)} cy={yOf(current.probability)} r={6.5} fill="var(--surface)" stroke="var(--ink)" strokeWidth={2.5} />
      <text
        x={anchor === "start" ? xOf(current.minutes) + 10 : anchor === "end" ? xOf(current.minutes) - 8 : xOf(current.minutes)}
        y={Math.max(16, yOf(current.probability) - 14)}
        textAnchor={anchor}
        className="chart-end-label"
        fill="var(--ink)"
      >
        {current.minutes}m · {pct(current.probability)}
      </text>

      <text x={padL} y={H - 8} className="chart-axis-label">
        Planned game minutes · dashed red = baseline plan ({baselineMinutes}m → {pct(base.probability)}) · dashed green = staff cap ({capMinutes}m → {pct(cap.probability)})
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Small horizontal benchmark bar                                     */
/* ------------------------------------------------------------------ */
export function BenchmarkBar({ label, value, max = 1, highlight = false }: { label: string; value: number; max?: number; highlight?: boolean }) {
  const width = Math.max(2, (value / max) * 100);
  return (
    <div className="benchmark-row">
      <span className="benchmark-label">{label}</span>
      <div className="benchmark-track">
        <div className={`benchmark-fill ${highlight ? "is-highlight" : ""}`} style={{ width: `${width}%` }} />
      </div>
      <span className="benchmark-value">{value.toFixed(3)}</span>
    </div>
  );
}
