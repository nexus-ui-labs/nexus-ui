"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, LayoutGroup, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowUp, Check } from "lucide-react";

export type QuickQuestionTheme = "auto" | "light" | "dark";

/** The palette as CSS variables, so the card follows the theme. Written out in full so Tailwind sees every class. */
const THEME: Record<QuickQuestionTheme, string> = {
  light: "[--qq-bg:#ffffff] [--qq-well:#f5f5f7] [--qq-key:#e8e8ed] [--qq-text:#1d1d1f] [--qq-sub:#6e6e73] [--qq-line:#ececf0] [--qq-ink:#1d1d1f] [--qq-on:#ffffff] [--qq-shadow:0_0_0_1px_rgba(0,0,0,.06),0_12px_32px_-16px_rgba(0,0,0,.18)]",
  dark: "[--qq-bg:#1c1c1e] [--qq-well:#2a2a2c] [--qq-key:#3a3a3d] [--qq-text:#f5f5f7] [--qq-sub:#a1a1a6] [--qq-line:#2f2f32] [--qq-ink:#f5f5f7] [--qq-on:#1d1d1f] [--qq-shadow:0_0_0_1px_rgba(255,255,255,.09),0_12px_32px_-16px_rgba(0,0,0,.8)]",
  auto: "[--qq-bg:#ffffff] [--qq-well:#f5f5f7] [--qq-key:#e8e8ed] [--qq-text:#1d1d1f] [--qq-sub:#6e6e73] [--qq-line:#ececf0] [--qq-ink:#1d1d1f] [--qq-on:#ffffff] [--qq-shadow:0_0_0_1px_rgba(0,0,0,.06),0_12px_32px_-16px_rgba(0,0,0,.18)] dark:[--qq-bg:#1c1c1e] dark:[--qq-well:#2a2a2c] dark:[--qq-key:#3a3a3d] dark:[--qq-text:#f5f5f7] dark:[--qq-sub:#a1a1a6] dark:[--qq-line:#2f2f32] dark:[--qq-ink:#f5f5f7] dark:[--qq-on:#1d1d1f] dark:[--qq-shadow:0_0_0_1px_rgba(255,255,255,.09),0_12px_32px_-16px_rgba(0,0,0,.8)]",
};

export type QuickQuestionItem = {
  id: string;
  ask: string;
  /** Up to nine: each has a number key. */
  options: string[];
  /** A few words for the list of answers ("Audience"). Defaults to the question. */
  short?: string;
  /** What the field for another answer says. Null leaves the field out. */
  other?: string | null;
};
export type QuickAnswer = { id: string; answer: string; /** Written by hand, not picked. */ typed: boolean };
export interface QuickQuestionProps {
  questions?: QuickQuestionItem[];
  /** Called when the last one is answered, and again if an answer is changed after that. */
  onDone?: (answers: QuickAnswer[]) => void;
  onAnswer?: (answer: QuickAnswer) => void;
  /** Said under the answers once they are all in. */
  doneText?: string;
  theme?: QuickQuestionTheme;
  /** Answers by itself until someone touches it. */
  autoplay?: boolean;
  className?: string;
}

const QUESTIONS: QuickQuestionItem[] = [
  { id: "who", ask: "Who will read the report?", short: "For", options: ["The board", "My team", "Customers"], other: "Someone else" },
  { id: "long", ask: "How long should it be?", short: "Length", options: ["One page", "Three to five pages", "As long as it needs"], other: null },
  { id: "tone", ask: "Which numbers should it lead with?", short: "Leads with", options: ["Revenue", "New customers", "Churn"], other: "Something else" },
];

const SPRING = { type: "spring" as const, stiffness: 460, damping: 40 };

/**
 * An agent that asks before it guesses. One question at a time, answered with a press, a number key or a few typed words. The
 * answer you give slides up and joins a short list of what has been settled, and the next question takes its place. Press any
 * settled answer to change it: the rest stay as they were.
 */
export function QuickQuestion({ questions = QUESTIONS, onDone, onAnswer, doneText = "Thanks, that's all I need.", theme = "auto", autoplay = false, className = "" }: QuickQuestionProps) {
  const still = !!useReducedMotion();
  const group = useId();
  const root = useRef<HTMLDivElement>(null);
  const visible = useInView(root, { amount: 0.5 });
  const [answers, setAnswers] = useState<Record<string, QuickAnswer>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [touched, setTouched] = useState(false);
  const demo = autoplay && !touched && visible && !still;

  const now = questions.find((q) => (editing ? q.id === editing : !answers[q.id]));
  const settled = questions.filter((q) => answers[q.id] && q.id !== now?.id);

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const give = (q: QuickQuestionItem, answer: string, byHand: boolean, tell = true) => {
    if (picked) return;
    // the tick is seen before the answer moves
    setPicked(answer);
    timer.current = setTimeout(
      () => {
        const a = { id: q.id, answer, typed: byHand };
        const next = { ...answers, [q.id]: a };
        setAnswers(next);
        setEditing(null);
        setPicked(null);
        setTyped("");
        if (!tell) return;
        onAnswer?.(a);
        if (questions.every((x) => next[x.id])) onDone?.(questions.map((x) => next[x.id]));
        // keep the keyboard on the card, so the next number key works
        root.current?.querySelector<HTMLElement>("[data-card]")?.focus({ preventScroll: true });
      },
      still ? 0 : 340,
    );
  };

  const keys = (e: KeyboardEvent) => {
    if (!now || e.metaKey || e.ctrlKey || e.altKey) return;
    const inField = (e.target as HTMLElement).tagName === "INPUT";
    const n = Number(e.key);
    if (!inField && n >= 1 && n <= now.options.length) {
      e.preventDefault();
      give(now, now.options[n - 1], false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const items = [...(root.current?.querySelectorAll<HTMLElement>("[data-choice]") ?? [])];
      if (!items.length) return;
      e.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      items[at < 0 ? (e.key === "ArrowDown" ? 0 : items.length - 1) : (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    } else if (e.key === "Escape" && editing) setEditing(null);
  };

  // ---- the demo: answer them all, then start again ----
  const act = useRef({ give, now });
  useEffect(() => {
    act.current = { give, now };
  });
  useEffect(() => {
    if (!demo) return;
    let alive = true;
    let turn = 0;
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    (async () => {
      while (alive) {
        await wait(1700);
        if (!alive) return;
        const { give: answer, now: q } = act.current;
        if (q) answer(q, q.options[turn++ % q.options.length], false, false);
        else {
          await wait(1800);
          if (!alive) return;
          setAnswers({});
        }
      }
    })();
    return () => {
      alive = false;
      clearTimeout(timer.current);
      setPicked(null);
    };
  }, [demo]);

  const quick = still ? { duration: 0 } : SPRING;
  const focus = "outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0071e3]";
  return (
    <LayoutGroup id={group}>
      <div
        ref={root}
        onKeyDown={keys}
        onPointerDownCapture={() => setTouched(true)}
        onFocusCapture={(e) => e.target.matches(":focus-visible") && setTouched(true)}
        className={`w-full max-w-[440px] text-left text-[15px] leading-5 tracking-[-0.01em] text-[var(--qq-text)] ${THEME[theme]} ${className}`}
      >
        <motion.div layout={!still} data-card tabIndex={-1} transition={quick} className="relative overflow-hidden bg-[var(--qq-bg)] outline-none [box-shadow:var(--qq-shadow)]" style={{ borderRadius: 22 }}>
          {settled.length ? (
            <motion.ul layout={!still ? "position" : false} transition={quick} className="px-2 pt-2" aria-label="Settled">
              {settled.map((q) => (
                <motion.li key={q.id} layout={!still ? "position" : false} transition={quick}>
                  <button type="button" onClick={() => setEditing(q.id)} aria-label={`${q.short ?? q.ask}: ${answers[q.id].answer}. Change`} className={`group flex min-h-9 w-full items-center gap-3 rounded-[12px] px-3 text-left text-[14.5px] transition-colors hover:bg-[var(--qq-well)] ${focus}`}>
                    <span className="min-w-[84px] max-w-[50%] shrink-0 truncate text-[var(--qq-sub)]">{q.short ?? q.ask}</span>
                    <motion.span layoutId={still ? undefined : `${q.id}-answer`} transition={quick} className="min-w-0 flex-1 truncate">
                      {answers[q.id].answer}
                    </motion.span>
                    <span aria-hidden className="shrink-0 text-[13px] text-[var(--qq-sub)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
                      Change
                    </span>
                  </button>
                </motion.li>
              ))}
            </motion.ul>
          ) : null}

          <AnimatePresence mode="popLayout" initial={false}>
            {now ? (
              <motion.div
                key={now.id}
                layout={!still ? "position" : false}
                role="group"
                aria-labelledby={`${group}-${now.id}`}
                className={settled.length ? "mt-2 border-t border-[var(--qq-line)]" : ""}
                initial={still ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: still ? 0 : 0.12 } }}
                transition={quick}
              >
                <div className="flex items-baseline gap-4 px-5 pb-3 pt-[18px]">
                  <h3 id={`${group}-${now.id}`} className="min-w-0 flex-1 text-[17px] font-medium leading-6 tracking-[-0.015em]" aria-live={demo ? "off" : "polite"}>
                    {now.ask}
                  </h3>
                  {questions.length > 1 ? (
                    <span className="shrink-0 text-[13.5px] tabular-nums text-[var(--qq-sub)]">
                      {questions.indexOf(now) + 1} of {questions.length}
                    </span>
                  ) : null}
                </div>
                <div className="px-2 pb-2">
                  {now.options.map((o, i) => {
                    const on = picked === o;
                    return (
                      <button key={o} type="button" data-choice aria-keyshortcuts={String(i + 1)} onClick={() => give(now, o, false)} className={`flex min-h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left transition-[background-color,opacity] hover:bg-[var(--qq-well)] ${on ? "bg-[var(--qq-well)]" : ""} ${picked && !on ? "opacity-35" : ""} ${focus}`}>
                        <span aria-hidden className={`relative grid size-6 shrink-0 place-items-center rounded-[8px] text-[13px] tabular-nums transition-colors ${on ? "bg-[var(--qq-ink)] text-[var(--qq-on)]" : "bg-[var(--qq-key)] text-[var(--qq-sub)]"}`}>
                          {on ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                        </span>
                        <motion.span layoutId={on && !still ? `${now.id}-answer` : undefined} transition={quick} className="min-w-0 flex-1">
                          {o}
                        </motion.span>
                      </button>
                    );
                  })}
                  {now.other === null ? null : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (typed.trim()) give(now, typed.trim(), true);
                      }}
                      className={`flex h-11 items-center gap-3 rounded-[14px] pl-3 pr-1.5 transition-[background-color,opacity] focus-within:bg-[var(--qq-well)] hover:bg-[var(--qq-well)] ${picked && picked !== typed.trim() ? "opacity-35" : ""}`}
                    >
                      <span aria-hidden className="grid size-6 shrink-0 place-items-center">
                        <span className="h-[15px] w-[1.5px] rounded-full bg-[var(--qq-sub)] opacity-70" />
                      </span>
                      <input
                        data-choice
                        value={typed}
                        onChange={(e) => setTyped(e.target.value)}
                        aria-label={now.other ?? "Something else"}
                        placeholder={now.other ?? "Something else"}
                        className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[var(--qq-sub)] sm:text-[15px]"
                      />
                      <button type="submit" aria-label="Answer" tabIndex={typed.trim() ? 0 : -1} className={`grid size-8 shrink-0 place-items-center rounded-full bg-[var(--qq-ink)] text-[var(--qq-on)] transition-[opacity,transform] ${typed.trim() ? "" : "pointer-events-none scale-75 opacity-0"} ${focus}`}>
                        <ArrowUp aria-hidden className="size-4" strokeWidth={2.4} />
                      </button>
                    </form>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.p
                key="done"
                role="status"
                layout={!still ? "position" : false}
                className="mt-2 flex items-center gap-2.5 border-t border-[var(--qq-line)] px-5 py-4 text-[var(--qq-sub)]"
                initial={still ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: still ? 0 : 0.12 } }}
                transition={quick}
              >
                <Check aria-hidden className="size-4 shrink-0" strokeWidth={2.4} />
                {doneText}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </LayoutGroup>
  );
}
