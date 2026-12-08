"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";

export type AskFirstTheme = "auto" | "light" | "dark";

/** The palette as CSS variables, so the card follows the theme. Written out in full so Tailwind sees every class. */
const THEME: Record<AskFirstTheme, string> = {
  light:
    "[--af-bg:#ffffff] [--af-well:#f2f2f5] [--af-text:#1d1d1f] [--af-sub:#6e6e73] [--af-line:rgba(0,0,0,.16)] [--af-ink:#1d1d1f] [--af-on:#ffffff] [--af-good:#248a3d] [--af-shadow:0_0_0_1px_rgba(0,0,0,.06),0_12px_32px_-16px_rgba(0,0,0,.18)]",
  dark:
    "[--af-bg:#1c1c1e] [--af-well:#2c2c2e] [--af-text:#f5f5f7] [--af-sub:#a1a1a6] [--af-line:rgba(255,255,255,.26)] [--af-ink:#f5f5f7] [--af-on:#1d1d1f] [--af-good:#30d158] [--af-shadow:0_0_0_1px_rgba(255,255,255,.09),0_12px_32px_-16px_rgba(0,0,0,.8)]",
  auto:
    "[--af-bg:#ffffff] [--af-well:#f2f2f5] [--af-text:#1d1d1f] [--af-sub:#6e6e73] [--af-line:rgba(0,0,0,.16)] [--af-ink:#1d1d1f] [--af-on:#ffffff] [--af-good:#248a3d] [--af-shadow:0_0_0_1px_rgba(0,0,0,.06),0_12px_32px_-16px_rgba(0,0,0,.18)] dark:[--af-bg:#1c1c1e] dark:[--af-well:#2c2c2e] dark:[--af-text:#f5f5f7] dark:[--af-sub:#a1a1a6] dark:[--af-line:rgba(255,255,255,.26)] dark:[--af-ink:#f5f5f7] dark:[--af-on:#1d1d1f] dark:[--af-good:#30d158] dark:[--af-shadow:0_0_0_1px_rgba(255,255,255,.09),0_12px_32px_-16px_rgba(0,0,0,.8)]",
};

/** A choice in the sentence. The first option is what the agent asked for. */
export type AskFirstChoice = { id: string; name: string; options: string[] };
/** An amount in the sentence. It can be lowered from what was asked, never raised. */
export type AskFirstAmount = { id: string; name: string; asked: number; min?: number; step?: number; format?: (n: number) => string };
/** The request as a sentence: plain words, with the parts a person may change in between. */
export type AskFirstPart = string | AskFirstChoice | AskFirstAmount;
export type AskFirstTerms = Record<string, string | number>;

export interface AskFirstProps {
  /** Who is asking. */
  agent?: string;
  /** A mark beside the name. */
  icon?: ReactNode;
  ask?: AskFirstPart[];
  /** One line on why. */
  reason?: string;
  /** Called once the chance to undo has passed, with the terms as they were left. */
  onAllow?: (terms: AskFirstTerms) => void;
  onDeny?: () => void;
  /** Seconds to change your mind. 0 answers at once. */
  undoFor?: number;
  theme?: AskFirstTheme;
  /** Plays by itself until someone touches it. */
  autoplay?: boolean;
  className?: string;
}

const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
const ASK: AskFirstPart[] = [
  "Pay ",
  { id: "invoices", name: "Which invoices", options: ["3 invoices", "only the overdue one"] },
  " from ",
  { id: "account", name: "Which account", options: ["Operating", "Savings"] },
  ", up to ",
  { id: "limit", name: "The most it may spend", asked: 4860, min: 60, step: 100, format: dollars },
  ".",
];

const SPRING = { type: "spring" as const, stiffness: 420, damping: 36 };
const isAmount = (p: AskFirstPart): p is AskFirstAmount => typeof p !== "string" && "asked" in p;
const askedFor = (p: AskFirstChoice | AskFirstAmount) => (isAmount(p) ? p.asked : p.options[0]);
const say = (p: AskFirstChoice | AskFirstAmount, v: string | number) => (isAmount(p) ? (p.format ?? String)(Number(v)) : String(v));
const firstTerms = (ask: AskFirstPart[]): AskFirstTerms => Object.fromEntries(ask.flatMap((p) => (typeof p === "string" ? [] : [[p.id, askedFor(p)]])));

/**
 * An agent asking before it acts, in one sentence. The parts that matter are underlined: press one and the card
 * opens to let you allow less than was asked for, a smaller amount or a narrower choice. Allow, and the card folds into a one-line
 * receipt of exactly what was agreed, with a few seconds to take it back. Nothing is sent until those have passed.
 */
export function AskFirst({ agent = "Ledger", icon, ask = ASK, reason = "All three are due on Friday.", onAllow, onDeny, undoFor = 5, theme = "auto", autoplay = false, className = "" }: AskFirstProps) {
  const still = !!useReducedMotion();
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  const visible = useInView(root, { amount: 0.5 });
  const [terms, setTerms] = useState<AskFirstTerms>(() => firstTerms(ask));
  const [open, setOpen] = useState<string | null>(null);
  const [answer, setAnswer] = useState<"allowed" | "denied" | null>(null);
  const [settled, setSettled] = useState(false);
  const [touched, setTouched] = useState(false);
  const demo = autoplay && !touched && visible && !still;

  const parts = ask.filter((p): p is AskFirstChoice | AskFirstAmount => typeof p !== "string");
  const changed = parts.filter((p) => terms[p.id] !== askedFor(p));
  const part = parts.find((p) => p.id === open);
  // refused, it is the whole request that was refused, not the smaller one
  const sentence = ask.map((p) => (typeof p === "string" ? p : say(p, answer === "denied" ? askedFor(p) : terms[p.id]))).join("");

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !(e.target as Element).closest?.("[data-part]") && setOpen(null);
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);

  // the answer only counts once the time to undo is over
  const tell = useRef({ onAllow, onDeny, terms });
  useEffect(() => {
    tell.current = { onAllow, onDeny, terms };
  });
  useEffect(() => {
    if (!answer || settled) return;
    const t = setTimeout(() => {
      setSettled(true);
      if (demo) return;
      if (answer === "allowed") tell.current.onAllow?.(tell.current.terms);
      else tell.current.onDeny?.();
    }, undoFor * 1000);
    return () => clearTimeout(t);
  }, [answer, settled, undoFor, demo]);

  const decide = (a: "allowed" | "denied") => {
    setOpen(null);
    setSettled(false);
    setAnswer(a);
  };
  const set = useCallback((id: string, v: string | number) => setTerms((t) => ({ ...t, [id]: v })), []);

  // ---- the demo: lower the amount, allow it, start again ----
  useEffect(() => {
    if (!demo) return;
    let alive = true;
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    const amount = ask.find(isAmount);
    (async () => {
      while (alive) {
        setAnswer(null);
        setSettled(false);
        setTerms(firstTerms(ask));
        await wait(1500);
        if (!alive) return;
        if (amount) {
          setOpen(amount.id);
          await wait(700);
          const min = amount.min ?? 0;
          const step = amount.step ?? 1;
          const goal = min + Math.round(((amount.asked - min) * 0.4) / step) * step;
          for (let i = 1; i <= 24 && alive; i++) {
            const k = 1 - Math.pow(1 - i / 24, 3);
            set(amount.id, i === 24 ? goal : min + Math.round((amount.asked - min + (goal - amount.asked) * k) / step) * step);
            await wait(26);
          }
          await wait(800);
          if (!alive) return;
          setOpen(null);
          await wait(700);
        }
        if (!alive) return;
        setAnswer("allowed");
        await wait(undoFor * 1000 + 1800);
      }
    })();
    return () => {
      alive = false;
      setOpen(null);
    };
  }, [demo, ask, set, undoFor]);

  const word = (id: string) => root.current?.querySelector<HTMLElement>(`button[data-part="${id}"]`);
  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      word(open)?.focus({ preventScroll: true });
      setOpen(null);
    }
    const radios = [...(root.current?.querySelectorAll<HTMLElement>("[role=radio]") ?? [])];
    const at = radios.indexOf(document.activeElement as HTMLElement);
    const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (at < 0 || !way) return;
    e.preventDefault();
    const to = radios[(at + way + radios.length) % radios.length];
    to.focus();
    to.click();
  };

  const quick = still ? { duration: 0 } : SPRING;
  const moves = still ? false : ("position" as const);
  const focus = "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071e3]";
  return (
    <div
      ref={root}
      role="group"
      aria-labelledby={titleId}
      onKeyDown={keys}
      onPointerDownCapture={() => setTouched(true)}
      onFocusCapture={(e) => e.target.matches(":focus-visible") && setTouched(true)}
      className={`w-full max-w-[440px] text-left text-[var(--af-text)] ${THEME[theme]} ${className}`}
    >
      <motion.div layout={!still} transition={quick} className="relative overflow-hidden bg-[var(--af-bg)] [box-shadow:var(--af-shadow)]" style={{ borderRadius: 22 }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {answer ? (
            <motion.div
              key="receipt"
              layout={moves}
              className="flex items-start gap-3 p-4"
              initial={still ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: still ? 0 : 0.1 } }}
              transition={still ? { duration: 0 } : { ...SPRING, delay: 0.06 }}
            >
              <span aria-hidden className={`mt-[3px] grid size-[18px] shrink-0 place-items-center ${answer === "allowed" ? "text-[var(--af-good)]" : "text-[var(--af-sub)]"}`}>
                {answer === "allowed" ? <Check className="size-[18px]" strokeWidth={2.4} /> : <X className="size-[18px]" strokeWidth={2.4} />}
              </span>
              <p id={titleId} role="status" className="min-w-0 flex-1 text-[15px] leading-6 tracking-[-0.01em]">
                <span className="text-[var(--af-sub)]">{answer === "allowed" ? `${agent} may ` : `${agent} may not `}</span>
                {sentence.charAt(0).toLowerCase() + sentence.slice(1)}
              </p>
              <AnimatePresence>
                {settled ? null : (
                  <motion.button
                    key="undo"
                    type="button"
                    onClick={() => setAnswer(null)}
                    exit={{ opacity: 0, transition: { duration: still ? 0 : 0.15 } }}
                    className={`relative -my-1 grid h-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--af-well)] px-3.5 text-[13.5px] font-medium ${focus}`}
                  >
                    {/* the time left, draining out of the button */}
                    <motion.span aria-hidden className="absolute inset-0 origin-left bg-[var(--af-text)] opacity-[.09]" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: undoFor, ease: "linear" }} />
                    <span className="relative">Undo</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </motion.div>
          ) : (
            <motion.div key="ask" layout={moves} className="p-5" initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: still ? 0 : 0.1 } }} transition={quick}>
              <p className="flex items-center gap-2 text-[14px] leading-5 text-[var(--af-sub)]">
                {icon ? (
                  <span aria-hidden className="grid size-5 place-items-center [&_svg]:size-[18px]">
                    {icon}
                  </span>
                ) : null}
                {agent} wants to
              </p>
              <p id={titleId} className="mt-2 text-[20px] font-medium leading-[1.55] tracking-[-0.02em]">
                {ask.map((p, i) =>
                  typeof p === "string" ? (
                    <span key={i}>{p}</span>
                  ) : (
                    <button
                      key={p.id}
                      type="button"
                      data-part={p.id}
                      aria-label={`${p.name}: ${say(p, terms[p.id])}. Change`}
                      aria-expanded={open === p.id}
                      onClick={(e) => {
                        setOpen(open === p.id ? null : p.id);
                        if (open !== p.id && e.detail === 0) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-panel] input,[data-panel] [aria-checked=true]")?.focus({ preventScroll: true }));
                      }}
                      className="inline rounded-[6px] text-left tabular-nums underline decoration-[var(--af-line)] decoration-[1.5px] underline-offset-[5px] outline-none transition-[text-decoration-color] hover:decoration-[var(--af-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071e3] aria-expanded:decoration-[var(--af-text)]"
                    >
                      {say(p, terms[p.id])}
                    </button>
                  ),
                )}
              </p>
              <AnimatePresence mode="popLayout" initial={false}>
                {part ? (
                  <motion.div key={part.id} data-part={part.id} data-panel layout={moves} className="pb-1 pt-3" initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: still ? 0 : 0.08 } }} transition={quick}>
                    {isAmount(part) ? (
                      <Lower part={part} value={Number(terms[part.id])} onChange={(v) => set(part.id, v)} />
                    ) : (
                      <div role="radiogroup" aria-label={part.name} className="flex flex-wrap gap-1.5">
                        {part.options.map((o) => {
                          const on = o === terms[part.id];
                          return (
                            <button key={o} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => set(part.id, o)} className={`h-8 rounded-full px-3.5 text-[14px] tracking-[-0.01em] transition-colors ${on ? "bg-[var(--af-ink)] text-[var(--af-on)]" : "bg-[var(--af-well)]"} ${focus}`}>
                              {o}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </motion.div>
                ) : null}
              </AnimatePresence>
              <motion.p layout={moves} transition={quick} className="mt-2 text-[14px] leading-5 text-[var(--af-sub)]">
                {changed.length ? `${agent} asked for ${changed.map((p) => say(p, askedFor(p))).join(" and ")}.` : reason}
              </motion.p>
              <motion.div layout={moves} transition={quick} className="mt-5 flex gap-2">
                <button type="button" onClick={() => decide("denied")} className={`h-10 flex-1 rounded-full bg-[var(--af-well)] text-[14.5px] font-medium transition-transform active:scale-[.98] ${focus}`}>
                  Don&apos;t allow
                </button>
                <button type="button" onClick={() => decide("allowed")} className={`h-10 flex-1 rounded-full bg-[var(--af-ink)] text-[14.5px] font-medium text-[var(--af-on)] transition-transform active:scale-[.98] ${focus}`}>
                  {changed.length ? "Allow this much" : "Allow once"}
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

/** A slider that starts full: what was asked is the most there is. */
function Lower({ part, value, onChange }: { part: AskFirstAmount; value: number; onChange: (v: number) => void }) {
  const { asked, min = 0, step = 1 } = part;
  const at = asked > min ? (value - min) / (asked - min) : 1;
  return (
    <span className="relative block h-8">
      <span aria-hidden className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--af-well)]" />
      <span aria-hidden className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--af-ink)]" style={{ width: `calc(10px + ${at} * (100% - 20px))` }} />
      <span aria-hidden className="absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_.5px_rgba(0,0,0,.14),0_2px_6px_rgba(0,0,0,.24)]" style={{ left: `calc(${at} * (100% - 20px))` }} />
      <input
        type="range"
        aria-label={part.name}
        aria-valuetext={say(part, value)}
        min={0}
        max={Math.ceil((asked - min) / step)}
        step={1}
        value={Math.ceil((value - min) / step)}
        onChange={(e) => onChange(Math.min(asked, min + Number(e.target.value) * step))}
        className="peer absolute inset-0 m-0 size-full cursor-grab opacity-0 active:cursor-grabbing"
      />
      <span aria-hidden className="pointer-events-none absolute -inset-x-1.5 inset-y-0 rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-[#0071e3]" />
    </span>
  );
}
