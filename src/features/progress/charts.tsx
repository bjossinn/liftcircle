/*
 * Shared chart plumbing for Progress: theme-token colours, accessible figure wrapper, tooltip. Series follow the Hard
 * Earned chart roles (--c-chart-1…5): each has its own colour, marker shape and line style, so identity never relies
 * on colour alone.
 */
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { TooltipPayloadEntry } from 'recharts';
import { formatDate } from '@/lib/dates';
import { numberText, t, useT } from '@/i18n';
import { Button } from '@/components/ui';
import type { ISODate } from '@/domain/types';

export interface ChartColors {
  /** Series 1 (the main series): --c-chart-1. */
  accent: string;
  /** Series identity colours, --c-chart-1…5. Every series also has its own marker and line style (SERIES). */
  series: [string, string, string, string, string];
  /**
   * Information-status colour (--c-info): for notices about the data, never a series. Series identity comes only from
   * `series` (Workshop PR 3: series 2 used to borrow the blue comparison colour).
   */
  info: string;
  warn: string;
  danger: string;
  text: string;
  muted: string;
  faint: string;
  line: string;
  surface: string;
  /** The raised neutral surface (--c-surface-2): tooltip body and the hover band behind a bar. */
  raised: string;
}

function readColors(): ChartColors {
  // Hard Earned dark-theme values, used only where CSS variables can't be read (tests, SSR).
  const fallback: ChartColors = {
    accent: '#ff694f', series: ['#ff694f', '#aee9dd', '#89bfff', '#c5a7f2', '#e9c16c'], info: '#9cccf5', warn: '#e9c16c', danger: '#ff9c91', text: '#f3efe7', muted: '#b7babb', faint: '#939a9d', line: '#394249', surface: '#1e2326', raised: '#2a3035',
  };
  if (typeof document === 'undefined') return fallback;
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
  const series = fallback.series.map((fb, i) => v(`--c-chart-${i + 1}`, fb)) as ChartColors['series'];
  return {
    accent: series[0],
    series,
    info: v('--c-info', fallback.info),
    warn: v('--c-warn', fallback.warn),
    danger: v('--c-danger', fallback.danger),
    text: v('--c-text', fallback.text),
    muted: v('--c-muted', fallback.muted),
    faint: v('--c-faint', fallback.faint),
    line: v('--c-border', fallback.line),
    surface: v('--c-surface', fallback.surface),
    raised: v('--c-surface-2', fallback.raised),
  };
}

/** Theme colours read from CSS variables; re-read when the theme changes. */
export function useChartColors(): ChartColors {
  const [c, setC] = useState(readColors);
  useEffect(() => {
    const obs = new MutationObserver(() => setC(readColors()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    return () => obs.disconnect();
  }, []);
  return c;
}

/** Axes: 12 px labels in secondary text, no axis or tick lines (the grid carries the scale). */
export const axisProps = (c: ChartColors) => ({
  stroke: c.line,
  tick: { fill: c.muted, fontSize: 12 },
  tickLine: false,
  axisLine: false,
});
/** Flat plot: a solid 1 px grid in the subtle border colour, so dashed lines always mean a series. */
export const gridProps = (c: ChartColors) => ({ stroke: c.line, strokeDasharray: undefined as string | undefined });
/** The band behind the hovered bar/point: the raised neutral surface (never a series or accent wash). */
export const cursorProps = (c: ChartColors) => ({ fill: c.raised });

export const shortDate = (d: ISODate) => formatDate(d, { day: 'numeric', month: 'short' });
export const weekLabel = (d: ISODate) => t('progress.weekOf', { date: formatDate(d, { day: 'numeric', month: 'short' }) });
/** Locale number for axis ticks, table cells and tooltips (62.5 → "62,5" in Icelandic). */
export const num = (v: number, maxDecimals = 2) => numberText(v, maxDecimals);

/**
 * Accessible chart figure with one anatomy for every Progress chart: heading → the relevant value and its change →
 * legend → the plot → a plain-language explanation → the data table (collapsed).
 */
export function ChartFigure({ title, summary, table, children, height = 200, stat, legend }: {
  title: string;
  summary: string;
  table?: { headers: string[]; rows: (string | number)[][] };
  /** The plot; omitted when there is no series with actual values (the summary and table still render). */
  children?: ReactNode;
  height?: number;
  /** The latest value in the selected range and, with two or more points, its change across the range. */
  stat?: { value: string; change?: string | null };
  /** Series key (shown with the plot only). */
  legend?: ReactNode;
}) {
  const { t } = useT();
  return (
    <figure className="m-0" data-testid="chart-figure">
      <figcaption className="type-section break-words">{title}</figcaption>
      {stat && (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2" data-testid="chart-stat">
          <span className="type-metric tabular">{stat.value}</span>
          {stat.change && <span className="text-sm text-muted">{t('progress.changeInPeriod', { change: stat.change })}</span>}
        </p>
      )}
      {children != null && (
        <>
          {legend && <div className="mt-2">{legend}</div>}
          <div role="img" aria-label={`${title}. ${summary}`} style={{ height }} className="w-full mt-1">
            {children}
          </div>
        </>
      )}
      <p className="type-support text-muted mt-2">{summary}</p>
      {table && table.rows.length > 0 && (
        <details className="mt-1">
          <summary className="text-sm font-medium text-ink cursor-pointer min-h-12 inline-flex items-center underline underline-offset-4 decoration-line-input">{t('progress.showDataTable')}</summary>
          <div className="overflow-x-auto max-h-64 overflow-y-auto mt-1 border-y border-line">
            <table className="w-full text-sm tabular">
              <thead className="bg-surface-2 sticky top-0">
                <tr>
                  {table.headers.map((h) => (
                    <th key={h} scope="col" className="text-left font-medium text-muted px-2 py-1.5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    {r.map((cell, j) => (
                      <td key={j} className="px-2 py-1.5">
                        {typeof cell === 'number' ? num(cell) : cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </figure>
  );
}

/** Tooltip body in UI-kit styling. Text uses text tokens; a swatch carries series identity. */
export function ChartTip({ active, payload, label, labelFmt, valueFmt }: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadEntry>;
  label?: unknown;
  labelFmt?: (label: string) => string;
  valueFmt?: (value: number, name: string) => string;
}) {
  if (!active || !payload?.length) return null;
  const l = label == null ? '' : String(label);
  return (
    <div className="rounded-sm border border-line bg-surface-2 px-3 py-2 text-xs" data-testid="chart-tip">
      {l && <div className="font-medium text-ink mb-1">{labelFmt ? labelFmt(l) : l}</div>}
      {payload
        .filter((p) => p.value != null)
        .map((p, i) => {
          const name = String(p.name ?? p.dataKey ?? '');
          const v = typeof p.value === 'number' ? p.value : Number(p.value);
          return (
            <div key={i} className="flex items-center gap-2 text-muted">
              <TipSwatch paint={p.color ?? (p.payload as { fill?: string } | undefined)?.fill} />
              <span>{name}:</span>
              <span className="text-ink tabular">{valueFmt ? valueFmt(v, name) : typeof p.value === 'number' ? num(p.value) : String(p.value)}</span>
            </div>
          );
        })}
    </div>
  );
}

/** Visible cue per series (brand guide): 1 circle/solid, 2 square/dashed, 3 triangle/dotted, 4 diamond/dash-dot, 5 plus/long dash. */
export const SERIES: { shape: MarkerShape; dash?: string }[] = [
  { shape: 'circle' },
  { shape: 'square', dash: '8 4' },
  { shape: 'triangle', dash: '2 4' },
  { shape: 'diamond', dash: '8 3 2 3' },
  { shape: 'plus', dash: '12 5' },
];
export type MarkerShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'plus';

/** One marker, centred on (cx, cy). The outline in the surface colour keeps adjacent marks apart. */
export function Marker({ shape, cx, cy, r = 4, fill, stroke }: { shape: MarkerShape; cx: number; cy: number; r?: number; fill: string; stroke?: string }) {
  const sw = stroke ? 1.5 : 0;
  switch (shape) {
    case 'square':
      return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'triangle':
      return <path d={`M${cx} ${cy - r - 1}L${cx + r + 1} ${cy + r}L${cx - r - 1} ${cy + r}Z`} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'diamond':
      return <path d={`M${cx} ${cy - r - 1}L${cx + r + 1} ${cy}L${cx} ${cy + r + 1}L${cx - r - 1} ${cy}Z`} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'plus':
      return <path d={`M${cx - r} ${cy}H${cx + r}M${cx} ${cy - r}V${cy + r}`} stroke={fill} strokeWidth={2.5} strokeLinecap="round" />;
    default:
      return <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={sw} />;
  }
}

/** Series colour: always the canonical chart-(i+1) (index 1 is series 2: --c-chart-2, square marker, dashed line). */
export const seriesColor = (i: number, c: ChartColors) => c.series[i];

/**
 * Bar fills that carry series identity without colour: series 1 is solid; 2–5 lay a pattern over their colour
 * (2 diagonal hatch, 3 dots, 4 cross-hatch, 5 horizontal rules) in the surface colour. Render `defs` inside the chart
 * and use `fill(i)` / `bar(i)` on each <Bar>; the legend shows the same swatch.
 */
export function useSeriesFills(c: ChartColors) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const pid = (i: number) => `he-series-${id}-${i}`;
  const defs = (
    <defs>
      {[1, 2, 3, 4].map((i) => (
        <pattern key={i} id={pid(i)} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform={i === 1 ? 'rotate(45)' : undefined}>
          <rect width="6" height="6" fill={c.series[i]} />
          <SeriesTexture i={i} color={c.surface} />
        </pattern>
      ))}
    </defs>
  );
  const fill = (i: number) => (i === 0 ? c.series[0] : `url(#${pid(i)})`);
  /** Flat bar props for series i: square corners, a 1 px surface outline between stacked segments. */
  const bar = (i: number) => ({ fill: fill(i), stroke: c.surface, strokeWidth: 1, radius: 0 as const });
  return { defs, fill, bar };
}

/** The pattern drawn over a series colour in a 6×6 tile (series index 1–4). */
function SeriesTexture({ i, color }: { i: number; color: string }) {
  switch (i) {
    case 1:
      return <line x1="0" y1="0" x2="0" y2="6" stroke={color} strokeWidth="2" />;
    case 2:
      return <circle cx="3" cy="3" r="1.2" fill={color} />;
    case 3:
      return <path d="M0 3H6M3 0V6" stroke={color} strokeWidth="1.2" />;
    case 4:
      return <line x1="0" y1="3" x2="6" y2="3" stroke={color} strokeWidth="1.5" />;
    default:
      return null;
  }
}

/**
 * Recharts line props for series i: colour, line style and its marker shape as the dot. With `lastIndex` (the index of
 * the latest point that has a value), that point gets a larger marker in a ring so "where you are now" is clear.
 */
export function seriesLine(i: number, c: ChartColors, lastIndex?: number) {
  const s = SERIES[i];
  const color = seriesColor(i, c);
  const dot = (p: { cx?: number; cy?: number; index?: number }) => {
    if (p.cx == null || p.cy == null) return <g key={p.index} />;
    if (p.index === lastIndex)
      return (
        <g key={p.index} data-latest="true">
          <circle cx={p.cx} cy={p.cy} r={8} fill={c.surface} stroke={color} strokeWidth={2} />
          <Marker shape={s.shape} cx={p.cx} cy={p.cy} r={4} fill={color} />
        </g>
      );
    return <Marker key={p.index} shape={s.shape} cx={p.cx} cy={p.cy} fill={color} stroke={c.surface} />;
  };
  return { stroke: color, strokeDasharray: s.dash, dot, activeDot: { r: 6, fill: color, stroke: c.surface } };
}

/** Index of the last row whose `key` has a value (the latest point), or undefined. */
export function lastIndexOf<T>(rows: T[], key: keyof T): number | undefined {
  for (let i = rows.length - 1; i >= 0; i--) if (rows[i][key] != null) return i;
  return undefined;
}

/** A signed change ("+2,5 kg", "−1 rep"); null when there is no change to report. Uses a real minus sign. */
export function signed(delta: number, fmt: (abs: number) => string): string | null {
  if (!Number.isFinite(delta) || Math.abs(delta) < 1e-9) return null;
  return `${delta > 0 ? '+' : '\u2212'}${fmt(Math.abs(delta))}`;
}

/** A 12 px patterned bar swatch for series i (the same texture as the bars), drawn as SVG so it works anywhere. */
export function BarSwatch({ series, color, size = 12 }: { series: number; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" className="shrink-0" aria-hidden data-swatch={series}>
      <rect width="12" height="12" fill={color} />
      {series > 0 && (
        <g transform={series === 1 ? 'rotate(45 6 6)' : undefined}>
          {series === 1 && [-3, 3, 9, 15].map((x) => <line key={x} x1={x} y1={-6} x2={x} y2={18} stroke="var(--c-surface)" strokeWidth="2" />)}
          {series === 2 && [3, 9].flatMap((x) => [3, 9].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.2" fill="var(--c-surface)" />))}
          {series === 3 && <path d="M0 3H12M0 9H12M3 0V12M9 0V12" stroke="var(--c-surface)" strokeWidth="1.2" />}
          {series === 4 && <path d="M0 3H12M0 9H12" stroke="var(--c-surface)" strokeWidth="1.5" />}
        </g>
      )}
    </svg>
  );
}

/** A series' paint as a tooltip swatch: a patterned bar fill (`url(#he-series-…-i)`, an SVG paint server that CSS
 *  backgrounds can't use) becomes a BarSwatch in that series' colour; a plain colour stays a square. */
export function TipSwatch({ paint }: { paint?: string }) {
  const m = paint?.match(/^url\(#he-series-[^)]*-(\d)\)$/);
  if (m) return <BarSwatch series={Number(m[1])} color={`var(--c-chart-${Number(m[1]) + 1})`} size={10} />;
  return <span className="inline-block size-2.5 shrink-0" style={{ background: paint }} aria-hidden data-swatch="plain" />;
}

/**
 * Small inline legend; identity never relies on colour alone. A line series shows its line style and marker shape; a
 * bar series (`bar`) shows a square swatch with the same pattern as its bars (series 1 solid).
 */
export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean; series?: number; bar?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 px-1 mb-1 text-xs leading-4 text-muted" aria-hidden data-testid="chart-legend">
      {items.map((i) => {
        const s = i.series != null ? SERIES[i.series] : undefined;
        const dash = s ? s.dash : i.dashed ? '4 3' : undefined;
        return (
          <li key={i.label} className="flex items-center gap-1.5" data-series={i.series}>
            {i.bar ? (
              <BarSwatch series={i.series ?? 0} color={i.color} />
            ) : (
              <svg width="22" height="10" viewBox="0 0 22 10" className="shrink-0">
                <line x1="1" y1="5" x2="21" y2="5" stroke={i.color} strokeWidth="2" strokeDasharray={dash} />
                {s && <Marker shape={s.shape} cx={11} cy={5} r={3} fill={i.color} />}
              </svg>
            )}
            {i.label}
          </li>
        );
      })}
    </ul>
  );
}

/** Respect reduced-motion preferences for chart animations. */
export function chartAnimation(): boolean {
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * One compact message for an eligible metric with no data in the selected period, with a "Show all time" control
 * (omitted when all time is already selected). Never a synthetic zero chart.
 */
export function PeriodEmpty({ onShowAll, message }: { onShowAll?: () => void; message?: string }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted">{message ?? t('progress.periodEmpty')}</p>
      {onShowAll && (
        <Button size="sm" variant="outline" onClick={onShowAll}>
          {t('progress.showAllTime')}
        </Button>
      )}
    </div>
  );
}
