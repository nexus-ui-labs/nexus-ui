"use client";

/* eslint-disable react-hooks/set-state-in-effect -- sizes, entrances and demos are only known once the chart is on screen */

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { animate, motion, useInView, useMotionValueEvent, useReducedMotion, useSpring } from "framer-motion";

export type ChartTheme = "auto" | "light" | "dark";

/**
 * The palette as CSS variables, so the drawing follows the theme. Six series colours in a fixed order that stays readable
 * for colour-blind eyes in light and in dark. Written out in full so Tailwind sees every class.
 */
const THEME: Record<ChartTheme, string> = {
  light:
    "[--ct-card:#ffffff] [--ct-text:#1d1d1f] [--ct-sub:#6e6e73] [--ct-grid:#ececf0] [--ct-base:#c7c7cc] [--ct-soft:#f2f2f5] [--ct-pop:#ffffff] [--ct-good:#006c10] [--ct-bad:#c2282a] [--ct-edge:0_0_0_0.5px_rgba(0,0,0,.08),0_24px_48px_-30px_rgba(0,0,0,.35)] [--ct-1:#257de0] [--ct-2:#f47230] [--ct-3:#00b894] [--ct-4:#f2a600] [--ct-5:#ee7fac] [--ct-6:#6a4ce2]",
  dark:
    "[--ct-card:#1c1c1e] [--ct-text:#f5f5f7] [--ct-sub:#98989d] [--ct-grid:#2c2c2e] [--ct-base:#48484a] [--ct-soft:#2c2c2e] [--ct-pop:#2c2c2e] [--ct-good:#53c556] [--ct-bad:#ff7a75] [--ct-edge:0_0_0_0.5px_rgba(255,255,255,.1),0_24px_48px_-30px_rgba(0,0,0,.9)] [--ct-1:#338ced] [--ct-2:#e76624] [--ct-3:#00a888] [--ct-4:#d28e05] [--ct-5:#e24d8b] [--ct-6:#9887ef]",
  auto:
    "[--ct-card:#ffffff] [--ct-text:#1d1d1f] [--ct-sub:#6e6e73] [--ct-grid:#ececf0] [--ct-base:#c7c7cc] [--ct-soft:#f2f2f5] [--ct-pop:#ffffff] [--ct-good:#006c10] [--ct-bad:#c2282a] [--ct-edge:0_0_0_0.5px_rgba(0,0,0,.08),0_24px_48px_-30px_rgba(0,0,0,.35)] [--ct-1:#257de0] [--ct-2:#f47230] [--ct-3:#00b894] [--ct-4:#f2a600] [--ct-5:#ee7fac] [--ct-6:#6a4ce2] dark:[--ct-card:#1c1c1e] dark:[--ct-text:#f5f5f7] dark:[--ct-sub:#98989d] dark:[--ct-grid:#2c2c2e] dark:[--ct-base:#48484a] dark:[--ct-soft:#2c2c2e] dark:[--ct-pop:#2c2c2e] dark:[--ct-good:#53c556] dark:[--ct-bad:#ff7a75] dark:[--ct-edge:0_0_0_0.5px_rgba(255,255,255,.1),0_24px_48px_-30px_rgba(0,0,0,.9)] dark:[--ct-1:#338ced] dark:[--ct-2:#e76624] dark:[--ct-3:#00a888] dark:[--ct-4:#d28e05] dark:[--ct-5:#e24d8b] dark:[--ct-6:#9887ef]",
};
const CARD = "rounded-[26px] bg-[var(--ct-card)] p-5 shadow-[var(--ct-edge)] sm:p-6";
const colorOf = (i: number, own?: string) => own ?? `var(--ct-${(i % 6) + 1})`;

export type LineSeries = {
  name: string;
  /** One value per label. */
  values: number[];
  /** Any CSS colour. Left out, the series takes the next colour of the palette. */
  color?: string;
};
export interface LineChartProps {
  title?: string;
  subtitle?: string;
  /** Along the bottom, one per value. */
  labels?: string[];
  series?: LineSeries[];
  /** Fill softly under the lines. The scale then starts at zero. */
  area?: boolean;
  /** Height of the drawing in px. */
  height?: number;
  /** How values are written on the axis and in the readout. */
  format?: (value: number) => string;
  theme?: ChartTheme;
  /** Drop the card: just the chart, on whatever is behind it. */
  bare?: boolean;
  /** Runs along the lines by itself until someone touches the chart. */
  autoplay?: boolean;
  className?: string;
}

const LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SERIES: LineSeries[] = [
  { name: "This year", values: [31200, 33800, 32900, 38400, 42100, 40800, 47600, 52300, 50900, 58700, 64200, 71500] },
  { name: "Last year", values: [24100, 25900, 28300, 27600, 30200, 33700, 32400, 36100, 39800, 38900, 43200, 45600] },
];

/** Round axis values that cover lo to hi. */
function niceTicks(lo: number, hi: number, want = 4): number[] {
  if (!(hi > lo)) {
    const room = Math.abs(lo) * 0.1 || 1;
    lo -= room;
    hi += room;
  }
  const raw = (hi - lo) / want;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const first = Math.floor(lo / step), last = Math.ceil(hi / step);
  return Array.from({ length: last - first + 1 }, (_, i) => +((first + i) * step).toPrecision(12));
}
/** In full up to ten thousand, then 12.4K and 3.1M. */
const compact = (n: number) => new Intl.NumberFormat("en-US", { notation: Math.abs(n) < 10000 ? "standard" : "compact", maximumFractionDigits: Math.abs(n) < 100 ? 2 : 1 }).format(n);

/** Where the readout goes: right of the point, left of it when that would run out, and never past the chart's edge. */
function beside(x: number, gap: number, tip: number, width: number): number {
  if (x + gap + tip <= width) return x + gap;
  return Math.max(0, x - gap - tip >= 0 ? x - gap - tip : width - tip);
}

/** Slopes for a curve that never swings past its own points (Fritsch and Carlson), so a dip is always a real dip. */
function slopes(xs: number[], ys: number[]): number[] {
  const n = xs.length;
  if (n < 2) return [0];
  const d = Array.from({ length: n - 1 }, (_, i) => (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1));
  const m = [d[0], ...d.slice(1).map((v, i) => (d[i] * v <= 0 ? 0 : (d[i] + v) / 2)), d[n - 2]];
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m;
}
function curvePath(xs: number[], ys: number[], m: number[]): string {
  let d = `M${xs[0].toFixed(2)} ${ys[0].toFixed(2)}`;
  for (let i = 1; i < xs.length; i++) {
    const h = (xs[i] - xs[i - 1]) / 3;
    d += `C${(xs[i - 1] + h).toFixed(2)} ${(ys[i - 1] + m[i - 1] * h).toFixed(2)} ${(xs[i] - h).toFixed(2)} ${(ys[i] - m[i] * h).toFixed(2)} ${xs[i].toFixed(2)} ${ys[i].toFixed(2)}`;
  }
  return d;
}
/** The curve's height at any x, so a dot can ride it between two points. */
function curveAt(xs: number[], ys: number[], m: number[], x: number): number {
  let i = xs.length - 2;
  while (i > 0 && xs[i] > x) i--;
  if (i < 0) return ys[0];
  const h = xs[i + 1] - xs[i] || 1, t = Math.max(0, Math.min(1, (x - xs[i]) / h)), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
}

/** The width the chart really has, so text and strokes are never stretched. */
function useWidth(ref: RefObject<HTMLElement | null>, fallback: number) {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth || fallback);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fallback]);
  return width;
}

/** Moves a list of numbers to a new list together, on one spring. A list of another length is taken as it is. */
function useTween(target: number[], still: boolean): number[] {
  const [shown, setShown] = useState(target);
  const now = useRef(target);
  const key = target.join(",");
  useEffect(() => {
    const from = now.current;
    const set = (v: number[]) => {
      now.current = v;
      setShown(v);
    };
    if (still || from.length !== target.length) {
      set(target);
      return;
    }
    const run = animate(0, 1, {
      type: "spring",
      stiffness: 170,
      damping: 26,
      restDelta: 0.0005,
      onUpdate: (t) => set(target.map((to, i) => from[i] + (to - from[i]) * t)),
      onComplete: () => set(target),
    });
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for the numbers in target
  }, [key, still]);
  return shown.length === target.length ? shown : target;
}

/**
 * A line or area chart. Move along it and one hairline finds the nearest point while a dot rides each line to get there.
 * Press a name to hide its line: the scale and the lines that are left glide to their new places. New data morphs in the
 * same way. Arrow keys read it point by point, and a table of the same numbers is there for screen readers.
 */
export function LineChart({
  title = "Monthly revenue",
  subtitle,
  labels = LABELS,
  series = SERIES,
  area = false,
  height = 260,
  format = compact,
  theme = "auto",
  bare = false,
  autoplay = false,
  className = "",
}: LineChartProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const still = !!useReducedMotion();
  const seen = useInView(root, { once: true, amount: 0.3 });
  const visible = useInView(root, { amount: 0.2 });
  const width = useWidth(plot, 640);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [at, setAt] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const tip = useRef<HTMLDivElement>(null);
  const [tipW, setTipW] = useState(170);
  const n = labels.length;
  const under = subtitle ?? (series === SERIES ? "Compared with last year" : "");

  const shown = series.filter((s) => !hidden.has(s.name));
  const all = shown.flatMap((s) => s.values);
  const ticks = niceTicks(area ? Math.min(0, ...all) : Math.min(...all), Math.max(...all));
  // scale, then how present each series is, then every value: all on one spring, so they move as one thing
  const flat = useTween([ticks[0], ticks[ticks.length - 1], ...series.map((s) => (hidden.has(s.name) ? 0 : 1)), ...series.flatMap((s) => s.values)], still);
  const [lo, hi] = flat;

  const left = Math.max(...ticks.map((t) => format(t).length)) * 7 + 12, right = 10, top = 12, bottom = 28;
  const w = Math.max(40, width - left - right), h = height - top - bottom;
  const xs = labels.map((_, i) => left + (n > 1 ? (i / (n - 1)) * w : w / 2));
  const yOf = (v: number) => top + (1 - (v - lo) / (hi - lo || 1)) * h;
  const lines = series.map((s, k) => {
    const start = 2 + series.length + k * n;
    const ys = flat.slice(start, start + n).map(yOf);
    return { ...s, ys, m: slopes(xs, ys), on: flat[2 + k], color: colorOf(k, s.color) };
  });

  // the hairline glides to the point; the dots follow the curve under it
  const spring = useSpring(xs[n - 1], { stiffness: 420, damping: 38 });
  const [cx, setCx] = useState(xs[n - 1]);
  useMotionValueEvent(spring, "change", setCx);
  const targetX = at === null ? null : xs[at];
  const wasOff = useRef(true);
  useEffect(() => {
    if (targetX === null) {
      wasOff.current = true;
      return;
    }
    if (still || wasOff.current) {
      spring.jump(targetX);
      setCx(targetX);
    } else spring.set(targetX);
    wasOff.current = false;
  }, [targetX, still, spring]);

  // the lines draw themselves once
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    if (!seen) return;
    if (still) {
      setDrawn(1);
      return;
    }
    const run = animate(0, 1, { duration: 1.1, ease: [0.22, 1, 0.36, 1], onUpdate: setDrawn });
    return () => run.stop();
  }, [seen, still]);

  const play = autoplay && !touched && visible && !still && drawn === 1;
  useEffect(() => {
    if (!play) return;
    const timer = setInterval(() => setAt((i) => (i === null || i >= n - 1 ? 0 : i + 1)), 850);
    return () => clearInterval(timer);
  }, [play, n]);

  useEffect(() => {
    if (at !== null && tip.current) setTipW(tip.current.offsetWidth);
  }, [at, hidden]);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // the chart may be shown scaled
    const x = ((e.clientX - r.left) / (r.width || 1)) * width;
    setTouched(true);
    setAt(Math.max(0, Math.min(n - 1, Math.round(((x - left) / w) * (n - 1)))));
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowRight: (at ?? -1) + 1, ArrowLeft: (at ?? n) - 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === "Escape") setAt(null);
    if (to === undefined) return;
    e.preventDefault();
    setTouched(true);
    setAt(Math.max(0, Math.min(n - 1, to)));
  };
  const toggle = (name: string) => {
    setTouched(true);
    setHidden((was) => {
      const next = new Set(was);
      if (!next.delete(name) && shown.length > 1) next.add(name);
      return next;
    });
  };

  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 52))));
  return (
    <div ref={root} className={`w-full text-[var(--ct-text)] ${THEME[theme]} ${bare ? "" : CARD} ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h3 className="text-[17px] font-semibold leading-tight tracking-[-0.02em]">{title}</h3>
          {under ? <p className="mt-1 text-[13.5px] text-[var(--ct-sub)]">{under}</p> : null}
        </div>
        {series.length > 1 ? (
          <div role="group" aria-label="Lines shown" className="-mx-2 flex flex-wrap">
            {lines.map((s) => {
              const off = hidden.has(s.name);
              return (
                <button
                  key={s.name}
                  type="button"
                  aria-pressed={!off}
                  onClick={() => toggle(s.name)}
                  className={`flex items-center gap-2 rounded-full px-2.5 py-1.5 text-[13px] transition-opacity hover:bg-[var(--ct-soft)] focus-visible:outline-2 focus-visible:outline-[var(--ct-1)] ${off ? "opacity-45" : ""}`}
                >
                  <span aria-hidden className="h-[3px] w-3.5 rounded-full" style={{ background: s.color }} />
                  <span className={off ? "line-through" : ""}>{s.name}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div
        ref={plot}
        tabIndex={0}
        role="group"
        aria-label={`${title}. Use the arrow keys to read each point.`}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={(e) => e.pointerType !== "touch" && setAt(null)}
        onKeyDown={keys}
        onBlur={() => setAt(null)}
        className="relative mt-4 cursor-crosshair touch-pan-y select-none rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ct-1)]"
        style={{ height }}
      >
        <svg aria-hidden width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 overflow-visible">
          <defs>
            <clipPath id={`${id}-draw`}>
              <rect x={left - 6} y={0} width={(w + 12) * drawn} height={height} />
            </clipPath>
            {lines.map((s, k) => (
              <linearGradient key={k} id={`${id}-${k}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={s.color} stopOpacity={0.22} />
                <stop offset="1" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={left + w} y1={yOf(t)} y2={yOf(t)} stroke={t === 0 ? "var(--ct-base)" : "var(--ct-grid)"} />
              <text x={left - 10} y={yOf(t) + 4} textAnchor="end" fontSize={12} fill="var(--ct-sub)" className="tabular-nums">
                {format(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            i % every === 0 || i === at ? (
              <text
                key={i}
                x={xs[i]}
                y={height - 6}
                textAnchor={n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
                fontSize={12}
                fontWeight={i === at ? 600 : 400}
                fill={i === at ? "var(--ct-text)" : "var(--ct-sub)"}
                // the picked label takes the place of a neighbour it would run into
                opacity={at !== null && i !== at && Math.abs(i - at) * (w / Math.max(1, n - 1)) < 34 ? 0 : 1}
              >
                {l}
              </text>
            ) : null,
          )}
          <motion.line x1={cx} x2={cx} y1={top} y2={top + h} stroke="var(--ct-base)" initial={false} animate={{ opacity: at === null ? 0 : 1 }} transition={{ duration: 0.15 }} />
          <g clipPath={`url(#${id}-draw)`}>
            {area
              ? lines.map((s, k) => <path key={k} d={`${curvePath(xs, s.ys, s.m)}L${xs[n - 1]} ${yOf(Math.max(lo, 0))}L${xs[0]} ${yOf(Math.max(lo, 0))}Z`} fill={`url(#${id}-${k})`} opacity={s.on} />)
              : null}
            {[...lines].reverse().map((s) => (
              <path key={s.name} d={curvePath(xs, s.ys, s.m)} fill="none" stroke={s.color} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" opacity={s.on} />
            ))}
          </g>
          {lines.map((s) => {
            const on = at !== null;
            const x = on ? cx : xs[n - 1];
            return (
              <circle
                key={s.name}
                cx={x}
                cy={on ? curveAt(xs, s.ys, s.m, x) : s.ys[n - 1]}
                r={(on ? 5 : 4) * s.on * (on ? 1 : Math.max(0, drawn * 5 - 4))}
                fill={s.color}
                stroke="var(--ct-card)"
                strokeWidth={2}
              />
            );
          })}
        </svg>

        {at !== null ? (
          <div
            ref={tip}
            className="pointer-events-none absolute top-1 z-10 min-w-[136px] rounded-2xl bg-[var(--ct-pop)] px-3.5 py-2.5 shadow-[0_0_0_0.5px_rgba(0,0,0,.1),0_12px_30px_-12px_rgba(0,0,0,.4)]"
            style={{ left: beside(cx, 14, tipW, width) }}
          >
            <p className="text-[12px] text-[var(--ct-sub)]">{labels[at]}</p>
            {lines.map((s) =>
              hidden.has(s.name) ? null : (
                <p key={s.name} className="mt-1 flex items-center gap-2 whitespace-nowrap text-[13px]">
                  <span aria-hidden className="h-[3px] w-3 rounded-full" style={{ background: s.color }} />
                  <span className="font-semibold tabular-nums">{format(s.values[at])}</span>
                  <span className="text-[var(--ct-sub)]">{s.name}</span>
                </p>
              ),
            )}
          </div>
        ) : null}
      </div>

      <p className="sr-only" aria-live="polite">
        {touched && at !== null ? `${labels[at]}: ${shown.map((s) => `${s.name} ${format(s.values[at])}`).join(", ")}` : ""}
      </p>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {series.map((s) => (
              <th key={s.name} scope="col">{s.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((l, i) => (
            <tr key={i}>
              <th scope="row">{l}</th>
              {series.map((s) => (
                <td key={s.name}>{format(s.values[i])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
