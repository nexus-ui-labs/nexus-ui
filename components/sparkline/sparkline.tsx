"use client";

/* eslint-disable react-hooks/set-state-in-effect -- sizes, entrances and demos are only known once the chart is on screen */

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";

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

export interface SparklineProps {
  values: number[];
  /** Height in px. It is as wide as its container. */
  height?: number;
  /** Any CSS colour. */
  color?: string;
  /** Fill softly under the line. */
  area?: boolean;
  /** The point to mark. Left out, the last one is. */
  at?: number | null;
  /** Called as someone moves along the line, with null when they leave. */
  onAt?: (index: number | null) => void;
  /** What the line shows, for screen readers. Left out, the line is decoration. */
  label?: string;
  className?: string;
}
export interface SparkStatProps {
  label?: string;
  values?: number[];
  /** When each value was, shown while someone moves along the line. */
  labels?: string[];
  /** What the change is measured against. */
  since?: string;
  /** Set to false where a rise is bad news, like refunds. */
  upIsGood?: boolean;
  color?: string;
  area?: boolean;
  format?: (value: number) => string;
  theme?: ChartTheme;
  /** Drop the card: just the figure and its line. */
  bare?: boolean;
  /** Runs along the line by itself until someone touches it. */
  autoplay?: boolean;
  className?: string;
}

const VALUES = [42.1, 42.8, 41.9, 43.6, 45.2, 44.7, 46.9, 48.3, 47.8, 50.4, 52.6, 54.9];
/** In full up to ten thousand, then 12.4K and 3.1M. */
const compact = (n: number) => new Intl.NumberFormat("en-US", { notation: Math.abs(n) < 10000 ? "standard" : "compact", maximumFractionDigits: Math.abs(n) < 100 ? 2 : 1 }).format(n);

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

/** Just the line: a trend the size of a word, for a table row, a card or a sentence. */
export function Sparkline({ values, height = 44, color = "var(--ct-1, #257de0)", area = true, at = null, onAt, label, className = "" }: SparklineProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const still = !!useReducedMotion();
  const seen = useInView(box, { once: true, amount: 0.4 });
  const width = useWidth(box, 160);
  const n = values.length;
  const flat = useTween([Math.min(...values), Math.max(...values), ...values], still);
  const [lo, hi] = flat, pad = 7;
  const xs = values.map((_, i) => pad + (n > 1 ? (i / (n - 1)) * (width - pad * 2) : 0));
  const ys = flat.slice(2).map((v) => pad + (1 - (hi > lo ? (v - lo) / (hi - lo) : 0.5)) * (height - pad * 2));
  const m = slopes(xs, ys), path = curvePath(xs, ys, m);

  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    if (!seen) return;
    if (still) {
      setDrawn(1);
      return;
    }
    const run = animate(0, 1, { duration: 0.9, ease: [0.22, 1, 0.36, 1], onUpdate: setDrawn });
    return () => run.stop();
  }, [seen, still]);

  const [x] = useTween([at === null ? xs[n - 1] : xs[at]], still);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onAt?.(Math.max(0, Math.min(n - 1, Math.round(((((e.clientX - r.left) / (r.width || 1)) * width - pad) / (width - pad * 2)) * (n - 1)))));
  };
  return (
    <div
      ref={box}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      onPointerMove={onAt ? move : undefined}
      onPointerDown={onAt ? move : undefined}
      onPointerLeave={onAt ? () => onAt(null) : undefined}
      className={`relative w-full select-none ${onAt ? "cursor-crosshair touch-pan-y" : ""} ${className}`}
      style={{ height }}
    >
      <svg aria-hidden width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 overflow-visible">
        <defs>
          <clipPath id={`${id}-draw`}>
            <rect x={0} y={-4} width={width * drawn} height={height + 8} />
          </clipPath>
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={0.24} />
            <stop offset="1" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <g clipPath={`url(#${id}-draw)`}>
          {area ? <path d={`${path}L${xs[n - 1]} ${height}L${xs[0]} ${height}Z`} fill={`url(#${id}-fill)`} /> : null}
          <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <circle cx={x} cy={curveAt(xs, ys, m, x)} r={(at === null ? 4 : 5) * Math.max(0, drawn * 5 - 4)} fill={color} stroke="var(--ct-card, #fff)" strokeWidth={2} />
      </svg>
    </div>
  );
}

/**
 * One number and how it got there. Move along the line and the figure counts back to that day, with the change worked out
 * from the start; let go and it returns to now. The change carries an arrow and a sign as well as its colour.
 */
export function SparkStat({
  label = "Recurring revenue",
  values = VALUES,
  labels,
  since,
  upIsGood = true,
  color,
  area = true,
  format = compact,
  theme = "auto",
  bare = false,
  autoplay = false,
  className = "",
}: SparkStatProps) {
  const root = useRef<HTMLDivElement>(null);
  const still = !!useReducedMotion();
  const visible = useInView(root, { amount: 0.3 });
  const [at, setAt] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const n = values.length, value = values[at ?? n - 1], first = values[0];
  const [count] = useTween([value], still);
  // from zero there is no percentage, so the change is given as it is
  const change = first ? ((value - first) / Math.abs(first)) * 100 : value - first;
  const flatLine = first ? Math.abs(change) < 0.05 : change === 0, up = change > 0, good = up === upIsGood;
  const amount = first ? `${Math.abs(change).toFixed(1)}%` : format(Math.abs(change));
  const period = since ?? (values === VALUES ? "in 12 weeks" : "since the start");

  const play = autoplay && !touched && visible && !still;
  useEffect(() => {
    if (!play) return;
    let step = -3;
    const timer = setInterval(() => {
      step = step >= n + 2 ? -1 : step + 1;
      setAt(step < 0 || step >= n ? null : step);
    }, 420);
    return () => clearInterval(timer);
  }, [play, n]);

  const keys = (e: KeyboardEvent) => {
    const to = { ArrowRight: (at ?? n - 1) + 1, ArrowLeft: (at ?? n) - 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === "Escape") setAt(null);
    if (to === undefined) return;
    e.preventDefault();
    setTouched(true);
    setAt(Math.max(0, Math.min(n - 1, to)));
  };
  return (
    <div
      ref={root}
      tabIndex={0}
      role="group"
      aria-label={`${label}: ${format(values[n - 1])}. Use the arrow keys to look back.`}
      onKeyDown={keys}
      onBlur={() => setAt(null)}
      className={`w-full text-[var(--ct-text)] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ct-1)] ${THEME[theme]} ${bare ? "" : `${CARD} !rounded-[22px] !p-5`} ${className}`}
    >
      <p className="truncate text-[13.5px] text-[var(--ct-sub)]">{label}</p>
      <p className="mt-2 text-[30px] font-semibold leading-none tracking-[-0.035em]">{format(count)}</p>
      <p className="mt-2.5 flex items-center gap-1.5 whitespace-nowrap text-[13px]">
        <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${flatLine ? "text-[var(--ct-sub)]" : good ? "text-[var(--ct-good)]" : "text-[var(--ct-bad)]"}`}>
          <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" className="transition-transform duration-300" style={{ transform: flatLine ? "rotate(90deg)" : up ? undefined : "rotate(180deg)" }}>
            <path d="M5 1.2 9 6.4H6.3V9H3.7V6.4H1z" fill="currentColor" />
          </svg>
          {flatLine ? "0%" : `${up ? "+" : "−"}${amount}`}
        </span>
        <span className="truncate text-[var(--ct-sub)]">{at !== null && labels?.[at] ? labels[at] : period}</span>
      </p>
      <Sparkline
        values={values}
        at={at}
        onAt={(i) => {
          setTouched(true);
          setAt(i);
        }}
        color={color}
        area={area}
        height={52}
        className="mt-3"
      />
      <p className="sr-only" aria-live="polite">
        {touched && at !== null ? `${labels?.[at] ?? `Point ${at + 1}`}: ${format(values[at])}` : ""}
      </p>
    </div>
  );
}
