"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ChevronDown, FileText, Globe, PenLine, Search, SquareTerminal } from "lucide-react";

export type ToolTrailTheme = "auto" | "light" | "dark";

/** The palette as CSS variables, so the trail follows the theme. Written out in full so Tailwind sees every class. */
const THEME: Record<ToolTrailTheme, string> = {
  light: "[--tt-well:rgba(0,0,0,.045)] [--tt-text:#1d1d1f] [--tt-sub:#6e6e73] [--tt-line:rgba(0,0,0,.13)] [--tt-bad:#d70015]",
  dark: "[--tt-well:rgba(255,255,255,.07)] [--tt-text:#f5f5f7] [--tt-sub:#a1a1a6] [--tt-line:rgba(255,255,255,.16)] [--tt-bad:#ff6961]",
  auto: "[--tt-well:rgba(0,0,0,.045)] [--tt-text:#1d1d1f] [--tt-sub:#6e6e73] [--tt-line:rgba(0,0,0,.13)] [--tt-bad:#d70015] dark:[--tt-well:rgba(255,255,255,.07)] dark:[--tt-text:#f5f5f7] dark:[--tt-sub:#a1a1a6] dark:[--tt-line:rgba(255,255,255,.16)] dark:[--tt-bad:#ff6961]",
};

export type ToolKind = "read" | "search" | "web" | "edit" | "run";
export type ToolCall = {
  id: string;
  kind: ToolKind;
  /** What it is doing it to: a file, a query, a command. */
  target: string;
  state: "running" | "done" | "failed";
  /** Seconds it took. */
  took?: number;
  /** What went in and what came back, as plain text. */
  input?: string;
  output?: string;
};
export interface ToolTrailProps {
  /** In the order they happened. Add to the end, and change a call's state, as the agent works. */
  calls?: ToolCall[];
  /** Offers Try again on a call that failed. */
  onRetry?: (call: ToolCall) => void;
  /** Start with the calls showing. */
  defaultOpen?: boolean;
  theme?: ToolTrailTheme;
  /** Plays a short run by itself until someone touches it. */
  autoplay?: boolean;
  className?: string;
}

const KINDS: Record<ToolKind, { icon: ReactNode; now: string; past: string; one: string; many: (n: number) => string }> = {
  read: { icon: <FileText />, now: "Reading", past: "Read", one: "read a file", many: (n) => `read ${n} files` },
  search: { icon: <Search />, now: "Searching for", past: "Searched for", one: "searched the code", many: (n) => `searched the code ${n} times` },
  web: { icon: <Globe />, now: "Looking up", past: "Looked up", one: "looked something up", many: (n) => `looked up ${n} things` },
  edit: { icon: <PenLine />, now: "Editing", past: "Edited", one: "edited a file", many: (n) => `edited ${n} files` },
  run: { icon: <SquareTerminal />, now: "Running", past: "Ran", one: "ran a command", many: (n) => `ran ${n} commands` },
};

const CALLS: ToolCall[] = [
  { id: "1", kind: "search", target: "rounding", state: "done", took: 0.4, input: "rounding in src/billing", output: "src/billing/totals.ts, line 42\nsrc/billing/tax.ts, line 18" },
  { id: "2", kind: "read", target: "totals.ts", state: "done", took: 0.2, input: "src/billing/totals.ts", output: "const total = lines.reduce((sum, l) => sum + round(l.price * l.qty), 0);" },
  { id: "3", kind: "read", target: "tax.ts", state: "done", took: 0.2, input: "src/billing/tax.ts", output: "export const tax = (net: number, rate: number) => round(net * rate);" },
  { id: "4", kind: "edit", target: "totals.ts", state: "done", took: 0.9, input: "Round once, after adding up", output: "const total = round(lines.reduce((sum, l) => sum + l.price * l.qty, 0));" },
  { id: "5", kind: "run", target: "npm test", state: "done", took: 3.1, input: "npm test -- billing", output: "18 passed" },
];

const SPRING = { type: "spring" as const, stiffness: 420, damping: 38 };
const seconds = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)}s`;

/** "Searched the code, read 2 files, edited a file and ran a command" */
function summary(calls: ToolCall[]) {
  const counts = new Map<ToolKind, number>();
  for (const c of calls) counts.set(c.kind, (counts.get(c.kind) ?? 0) + 1);
  const said = [...counts].map(([k, n]) => (n === 1 ? KINDS[k].one : KINDS[k].many(n)));
  const text = said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said.at(-1)}` : (said[0] ?? "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Everything an agent did to get an answer, in one line. While it works the line says what it is doing now; when it stops,
 * the same line becomes a sentence that adds it all up. Open it for each call in order along a thin trail, and open a call for
 * what went in and what came back. One that failed says so in the line, so nobody has to open anything to find out.
 */
export function ToolTrail({ calls: given = CALLS, onRetry, defaultOpen = false, theme = "auto", autoplay = false, className = "" }: ToolTrailProps) {
  const still = !!useReducedMotion();
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const visible = useInView(root, { amount: 0.4 });
  const [open, setOpen] = useState(defaultOpen);
  const [shown, setShown] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [played, setPlayed] = useState<ToolCall[] | null>(null);
  const demo = autoplay && !touched && visible && !still;
  const calls = demo && played ? played : given;

  const running = calls.find((c) => c.state === "running");
  const failed = calls.filter((c) => c.state === "failed").length;
  const total = calls.reduce((n, c) => n + (c.took ?? 0), 0);
  const line = useMemo(() => (running ? `${KINDS[running.kind].now} ${running.target}` : summary(calls)), [running, calls]);

  // ---- the demo: work through the calls, add them up, open, close ----
  useEffect(() => {
    if (!demo) return;
    let alive = true;
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    (async () => {
      while (alive) {
        setOpen(false);
        setShown(null);
        for (let i = 0; i < given.length && alive; i++) {
          setPlayed(given.slice(0, i + 1).map((c, j) => (j === i ? { ...c, state: "running" } : c)));
          await wait(1150);
        }
        if (!alive) return;
        setPlayed(given);
        await wait(1700);
        if (!alive) return;
        setOpen(true);
        await wait(1500);
        if (!alive) return;
        setShown(given.at(-2)?.id ?? null);
        await wait(3200);
      }
    })();
    return () => {
      alive = false;
    };
  }, [demo, given]);

  const focus = "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071e3]";
  const quick = still ? { duration: 0 } : SPRING;
  return (
    <div
      ref={root}
      onPointerDownCapture={() => setTouched(true)}
      onFocusCapture={(e) => e.target.matches(":focus-visible") && setTouched(true)}
      className={`w-full max-w-[520px] text-left text-[15px] leading-6 tracking-[-0.01em] text-[var(--tt-text)] ${THEME[theme]} ${className}`}
    >
      <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)} className={`group flex min-h-9 w-full items-start gap-3 rounded-[10px] py-1.5 text-left ${focus}`}>
        <span className="relative min-w-0 flex-1" aria-live={demo ? "off" : "polite"}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={line}
              className={`block ${running ? "truncate" : "text-balance"}`}
              initial={still ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={still ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: 0.14 } }}
              transition={quick}
            >
              {running ? (
                <span className={still ? "text-[var(--tt-sub)]" : "animate-[tool-trail-sheen_1.8s_linear_infinite] bg-[linear-gradient(90deg,var(--tt-sub)_35%,var(--tt-text)_50%,var(--tt-sub)_65%)] bg-[length:220%_100%] bg-clip-text text-transparent"}>{line}</span>
              ) : (
                <>
                  {line}
                  {failed ? <span className="text-[var(--tt-bad)]">{failed === 1 ? ". One didn't work" : `. ${failed} didn't work`}</span> : null}
                </>
              )}
            </motion.span>
          </AnimatePresence>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[13.5px] tabular-nums text-[var(--tt-sub)]">
          {running ? null : seconds(total)}
          <motion.span aria-hidden className="grid" initial={false} animate={{ rotate: open ? 180 : 0 }} transition={quick}>
            <ChevronDown className="size-4 transition-colors group-hover:text-[var(--tt-text)]" strokeWidth={2} />
          </motion.span>
        </span>
      </button>
      <style>{"@keyframes tool-trail-sheen{from{background-position:160% 0}to{background-position:-60% 0}}"}</style>

      <Fold id={listId} open={open} still={still}>
        <ol className="relative pb-1 pt-2">
          {calls.map((c, i) => {
            const k = KINDS[c.kind];
            const on = shown === c.id;
            const more = !!(c.input || c.output);
            return (
              <motion.li key={c.id} className="relative pl-9" initial={still ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={still ? { duration: 0 } : { ...SPRING, delay: demo ? 0 : i * 0.03 }}>
                {/* the trail: from the middle of this icon to the next */}
                {i < calls.length - 1 ? <span aria-hidden className="absolute bottom-[-8px] left-[8.5px] top-[28px] w-px bg-[var(--tt-line)]" /> : null}
                <span aria-hidden className={`absolute left-0 top-[9px] grid size-[18px] place-items-center [&_svg]:size-4 [&_svg]:stroke-[1.75] ${c.state === "failed" ? "text-[var(--tt-bad)]" : "text-[var(--tt-sub)]"}`}>
                  {k.icon}
                </span>
                <div className="flex items-center gap-3">
                  <button type="button" disabled={!more} aria-expanded={more ? on : undefined} onClick={() => setShown(on ? null : c.id)} className={`flex min-h-9 min-w-0 flex-1 items-center gap-3 rounded-[10px] text-left text-[14.5px] ${focus}`}>
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-[var(--tt-sub)]">{c.state === "running" ? k.now : c.state === "failed" ? `Couldn't finish ${k.now.toLowerCase()}` : k.past}</span> {c.target}
                    </span>
                    <span className="shrink-0 text-[13px] tabular-nums text-[var(--tt-sub)]">{c.state === "running" ? "now" : c.took === undefined ? "" : seconds(c.took)}</span>
                  </button>
                  {c.state === "failed" && onRetry ? (
                    <button type="button" onClick={() => onRetry(c)} className={`h-7 shrink-0 rounded-full bg-[var(--tt-well)] px-3 text-[13px] font-medium ${focus}`}>
                      Try again
                    </button>
                  ) : null}
                </div>
                <Fold open={on} still={still}>
                  <dl className="mb-2 mt-0.5 grid gap-2.5 rounded-[14px] bg-[var(--tt-well)] px-4 py-3 text-[13.5px] leading-5">
                    {c.input ? (
                      <div>
                        <dt className="text-[var(--tt-sub)]">Asked</dt>
                        <dd className="whitespace-pre-wrap break-words">{c.input}</dd>
                      </div>
                    ) : null}
                    {c.output ? (
                      <div>
                        <dt className="text-[var(--tt-sub)]">Got back</dt>
                        <dd className="whitespace-pre-wrap break-words">{c.output}</dd>
                      </div>
                    ) : null}
                  </dl>
                </Fold>
              </motion.li>
            );
          })}
        </ol>
      </Fold>
    </div>
  );
}

/** Opens to the height of what is in it. Closed, its contents are out of the page for the keyboard too. */
function Fold({ id, open, still, children }: { id?: string; open: boolean; still: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          id={id}
          className="overflow-hidden"
          initial={still ? false : { height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={still ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
          transition={still ? { duration: 0 } : { ...SPRING, opacity: { duration: 0.16 } }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
