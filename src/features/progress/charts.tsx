/*
 * Shared chart plumbing for Progress: theme-token colours, accessible figure wrapper, tooltip. Series follow the Hard
 * Earned chart roles (--c-chart-1…5): each has its own colour, marker shape and line style, so identity never relies
 * on colour alone.
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { TooltipPayloadEntry } from 'recharts';
import { formatDate } from '@/lib/dates';
import { numberText, t, useT } from '@/i18n';
import { Button } from '@/components/ui';
import type { ISODate } from '@/domain/types';

export interface ChartColors {
  /** Series 1 (the main series). */
  accent: string;
  /** Series 1–5 colours (--c-chart-1…5). */
  series: [string, string, string, string, string];
  accentSoft: string;
  info: string;
  warn: string;
  danger: string;
  text: string;
  muted: string;
  faint: string;
  line: string;
  surface: string;
  surface3: string;
  /** Comparison series (a second line or stack beside the main one): the chart secondary blue, --c-accent-2. */
  compare: string;
}

function readColors(): ChartColors {
  // Hard Earned dark-theme values, used only where CSS variables can't be read (tests, SSR).
  const fallback: ChartColors = {
    accent: '#ff694f', series: ['#ff694f', '#aee9dd', '#89bfff', '#c5a7f2', '#e9c16c'], accentSoft: '#392b29', info: '#aee9dd', warn: '#e9c16c', danger: '#ff9c91', text: '#f3efe7', muted: '#b7babb', faint: '#939a9d', line: '#394249', surface: '#1e2326', surface3: '#252b2f', compare: '#89bfff',
  };
  if (typeof document === 'undefined') return fallback;
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
  const series = fallback.series.map((fb, i) => v(`--c-chart-${i + 1}`, fb)) as ChartColors['series'];
  return {
    accent: series[0],
    series,
    accentSoft: v('--c-accent-soft', fallback.accentSoft),
    // "info" is the comparison series in the charts (not the information status colour): the secondary blue.
    info: v('--c-accent-2', fallback.compare),
    warn: v('--c-warn', fallback.warn),
    danger: v('--c-danger', fallback.danger),
    text: v('--c-text', fallback.text),
    muted: v('--c-muted', fallback.muted),
    faint: v('--c-faint', fallback.faint),
    line: v('--c-border', fallback.line),
    surface: v('--c-surface', fallback.surface),
    surface3: v('--c-surface-3', fallback.surface3),
    compare: v('--c-accent-2', fallback.compare),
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

/** Axes: 12 px muted labels, no axis or tick lines (the grid carries the scale). */
export const axisProps = (c: ChartColors) => ({
  stroke: c.line,
  tick: { fill: c.muted, fontSize: 12 },
  tickLine: false,
  axisLine: false,
});
/** Light grid: thin, dashed, half-strength lines so the data leads. */
export const gridProps = (c: ChartColors) => ({ stroke: c.line, strokeOpacity: 0.55, strokeDasharray: '2 4' });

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
      <figcaption className="text-[15px] leading-[22px] font-semibold px-1 break-words">{title}</figcaption>
      {stat && (
        <p className="px-1 mt-0.5 flex flex-wrap items-baseline gap-x-2" data-testid="chart-stat">
          <span className="text-[22px] leading-7 font-semibold tabular">{stat.value}</span>
          {stat.change && <span className="text-[13px] text-muted">{t('progress.changeInPeriod', { change: stat.change })}</span>}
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
      <p className="text-[13px] leading-[18px] text-muted px-1 mt-1.5">{summary}</p>
      {table && table.rows.length > 0 && (
        <details className="mt-1 px-1">
          <summary className="text-xs text-accent cursor-pointer min-h-11 inline-flex items-center">{t('progress.showDataTable')}</summary>
          <div className="overflow-x-auto max-h-64 overflow-y-auto mt-1 rounded-lg border border-line">
            <table className="w-full text-xs tabular">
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
    <div className="rounded-lg border border-line bg-surface-3 px-3 py-2 text-xs shadow-lg">
      {l && <div className="font-medium text-ink mb-1">{labelFmt ? labelFmt(l) : l}</div>}
      {payload
        .filter((p) => p.value != null)
        .map((p, i) => {
          const name = String(p.name ?? p.dataKey ?? '');
          const v = typeof p.value === 'number' ? p.value : Number(p.value);
          return (
            <div key={i} className="flex items-center gap-2 text-muted">
              <span className="inline-block size-2 rounded-full" style={{ background: p.color ?? (p.payload as { fill?: string } | undefined)?.fill }} aria-hidden />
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

/** Series colour: the main series is chart-1; series 1 is a comparison and uses the secondary blue; others chart-n. */
export const seriesColor = (i: number, c: ChartColors) => (i === 1 ? c.compare : c.series[i]);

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

/** Small inline legend; identity never relies on colour alone (names, line styles and marker shapes are shown). */
export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean; series?: number }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 px-1 mb-1 text-xs text-muted" aria-hidden>
      {items.map((i) => {
        const s = i.series != null ? SERIES[i.series] : undefined;
        const dash = s ? s.dash : i.dashed ? '4 3' : undefined;
        return (
          <li key={i.label} className="flex items-center gap-1.5">
            <svg width="22" height="10" viewBox="0 0 22 10" className="shrink-0">
              <line x1="1" y1="5" x2="21" y2="5" stroke={i.color} strokeWidth="2" strokeDasharray={dash} />
              {s && <Marker shape={s.shape} cx={11} cy={5} r={3} fill={i.color} />}
            </svg>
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
