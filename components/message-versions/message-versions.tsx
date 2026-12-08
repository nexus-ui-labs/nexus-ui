"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Copy, Pencil } from "lucide-react";

export type MessageVersionsTheme = "auto" | "light" | "dark";

/** The palette as CSS variables, so the messages follow the theme. Written out in full so Tailwind sees every class. */
const THEME: Record<MessageVersionsTheme, string> = {
  light: "[--mv-bubble:rgba(0,0,0,.06)] [--mv-text:#1d1d1f] [--mv-sub:#6e6e73] [--mv-hover:rgba(0,0,0,.06)] [--mv-mark:#cfe5ff] [--mv-ink:#1d1d1f] [--mv-on:#ffffff] [--mv-quiet:rgba(0,0,0,.07)]",
  dark: "[--mv-bubble:rgba(255,255,255,.11)] [--mv-text:#f5f5f7] [--mv-sub:#a1a1a6] [--mv-hover:rgba(255,255,255,.1)] [--mv-mark:#1d4a78] [--mv-ink:#f5f5f7] [--mv-on:#1d1d1f] [--mv-quiet:rgba(255,255,255,.1)]",
  auto: "[--mv-bubble:rgba(0,0,0,.06)] [--mv-text:#1d1d1f] [--mv-sub:#6e6e73] [--mv-hover:rgba(0,0,0,.06)] [--mv-mark:#cfe5ff] [--mv-ink:#1d1d1f] [--mv-on:#ffffff] [--mv-quiet:rgba(0,0,0,.07)] dark:[--mv-bubble:rgba(255,255,255,.11)] dark:[--mv-text:#f5f5f7] dark:[--mv-sub:#a1a1a6] dark:[--mv-hover:rgba(255,255,255,.1)] dark:[--mv-mark:#1d4a78] dark:[--mv-ink:#f5f5f7] dark:[--mv-on:#1d1d1f] dark:[--mv-quiet:rgba(255,255,255,.1)]",
};

export type MessageVersion = { id: string; text: string; /** What came back. Leave it out while it is still being written. */ answer?: string };
export interface MessageVersionsProps {
  /** Oldest first. */
  versions?: MessageVersion[];
  /** Answers an edited message. The new version shows as being written until the promise settles. */
  onSend?: (text: string) => string | Promise<string>;
  /** Called with the version now in view. */
  onShow?: (version: MessageVersion, index: number) => void;
  theme?: MessageVersionsTheme;
  /** Flips through the versions by itself until someone touches it. */
  autoplay?: boolean;
  className?: string;
}

const VERSIONS: MessageVersion[] = [
  { id: "1", text: "Write an invitation to our office opening.", answer: "You are cordially invited to attend the opening of our new office on Thursday 14 May at six o'clock. We would be honoured by your presence." },
  { id: "2", text: "Write a friendly invitation to our office opening.", answer: "We've moved! Come and see the new place on Thursday 14 May, from six. There will be food, a very good playlist and a tour nobody has to take." },
  { id: "3", text: "Write a friendly, two-line invitation to our office opening.", answer: "We've moved, and we'd love to show you round.\nThursday 14 May, from six. Bring a friend." },
];

const SPRING = { type: "spring" as const, stiffness: 420, damping: 38 };

/** `to` in pieces: what was already in `from`, and each run of words that was not (longest common run of words). */
function newWords(from: string, to: string) {
  const a = from.split(/\s+/);
  const b = to.split(/(\s+)/);
  const words = b.flatMap((w, i) => (i % 2 ? [] : [w]));
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(words.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = words.length - 1; j >= 0; j--) best[i][j] = a[i] === words[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const fresh = new Set<number>();
  for (let i = 0, j = 0; j < words.length; ) {
    if (i < a.length && a[i] === words[j]) {
      i++;
      j++;
    } else if (i < a.length && best[i + 1][j] >= best[i][j + 1]) i++;
    else fresh.add(j++);
  }
  const runs: { text: string; fresh: boolean }[] = [];
  b.forEach((text, i) => {
    // a space is new only between two new words
    const on = i % 2 ? fresh.has((i - 1) / 2) && fresh.has((i + 1) / 2) : fresh.has(i / 2);
    const last = runs.at(-1);
    if (last?.fresh === on) last.text += text;
    else runs.push({ text, fresh: on });
  });
  return runs;
}

/**
 * A message you can send again without losing the first try. Edit turns the bubble into a field where it stands; sending makes a
 * new version with its own answer. Step between versions and the message and its answer change together, and for a moment the
 * words that are different light up, so you can see what you changed and what it did.
 */
export function MessageVersions({ versions: given = VERSIONS, onSend, onShow, theme = "auto", autoplay = false, className = "" }: MessageVersionsProps) {
  const still = !!useReducedMotion();
  const fieldId = useId();
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const visible = useInView(root, { amount: 0.5 });
  const [added, setAdded] = useState<MessageVersion[]>([]);
  const versions = useMemo(() => [...given, ...added], [given, added]);
  const [at, setAt] = useState({ now: given.length - 1, was: given.length - 1 });
  const [draft, setDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [touched, setTouched] = useState(false);
  const demo = autoplay && !touched && visible && !still && versions.length > 1;

  const index = Math.min(at.now, versions.length - 1);
  const version = versions[index];
  const way = at.now >= at.was ? 1 : -1;
  const words = useMemo(() => (at.now === at.was ? null : newWords(versions[at.was]?.text ?? "", version.text)), [at, versions, version.text]);

  const show = (to: number, tell = true) => {
    if (to < 0 || to >= versions.length || to === index) return;
    setAt({ now: to, was: index });
    if (tell) onShow?.(versions[to], to);
  };

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(t);
  }, [copied]);

  // the field is as tall as what is in it
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || draft === null) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  const edit = () => {
    setDraft(version.text);
    requestAnimationFrame(() => {
      field.current?.focus({ preventScroll: true });
      field.current?.setSelectionRange(version.text.length, version.text.length);
    });
  };
  const leave = () => {
    setDraft(null);
    requestAnimationFrame(() => editButton.current?.focus({ preventScroll: true }));
  };
  const changed = draft !== null && draft.trim() !== "" && draft.trim() !== version.text;
  const send = async () => {
    if (!changed) return;
    const text = draft.trim();
    const id = `edit-${added.length + 1}`;
    setAdded((v) => [...v, { id, text }]);
    setAt({ now: versions.length, was: index });
    setDraft(null);
    const least = new Promise((r) => setTimeout(r, 900));
    let answer: string;
    try {
      [answer] = await Promise.all([onSend ? onSend(text) : "This is where the new answer goes. Pass onSend to write it.", least]);
    } catch {
      answer = "That didn't get an answer. Edit the message to try again.";
    }
    setAdded((v) => v.map((x) => (x.id === id ? { ...x, answer } : x)));
  };

  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") leave();
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  // ---- the demo: step back to the first version and forward again ----
  const act = useRef({ show, index, last: versions.length - 1 });
  useEffect(() => {
    act.current = { show, index, last: versions.length - 1 };
  });
  useEffect(() => {
    if (!demo) return;
    let way = -1;
    const t = setInterval(() => {
      const { show: go, index: i, last } = act.current;
      if (i + way < 0 || i + way > last) way = -way;
      go(i + way, false);
    }, 2900);
    return () => clearInterval(t);
  }, [demo]);

  const quick = still ? { duration: 0 } : SPRING;
  const tool = "grid size-8 place-items-center rounded-full text-[var(--mv-sub)] outline-none transition-colors hover:bg-[var(--mv-hover)] hover:text-[var(--mv-text)] focus-visible:outline-2 focus-visible:outline-[#0071e3] disabled:pointer-events-none disabled:opacity-35";
  return (
    <div
      ref={root}
      onPointerDownCapture={() => setTouched(true)}
      onFocusCapture={(e) => e.target.matches(":focus-visible") && setTouched(true)}
      className={`w-full max-w-[520px] text-left text-[15.5px] leading-6 tracking-[-0.01em] text-[var(--mv-text)] ${THEME[theme]} ${className}`}
    >
      <div className="flex flex-col items-end">
        <motion.div layout={!still} transition={quick} className={`bg-[var(--mv-bubble)] ${draft === null ? "max-w-[84%]" : "w-full"}`} style={{ borderRadius: 20 }}>
          {draft === null ? (
            <motion.p key={version.id} layout={!still ? "position" : false} className="whitespace-pre-wrap break-words px-4 py-2.5" initial={still ? false : { opacity: 0, x: 14 * way }} animate={{ opacity: 1, x: 0 }} transition={quick}>
              {words
                ? words.map((w, i) =>
                    w.fresh ? (
                      <motion.span
                        key={i}
                        className="rounded-[5px] [box-decoration-break:clone]"
                        initial={{ backgroundColor: "var(--mv-mark)", boxShadow: "0 0 0 2px var(--mv-mark)" }}
                        animate={{ backgroundColor: "rgba(0,0,0,0)", boxShadow: "0 0 0 2px rgba(0,0,0,0)" }}
                        transition={{ duration: still ? 0 : 0.7, delay: 1.3 }}
                      >
                        {w.text}
                      </motion.span>
                    ) : (
                      w.text
                    ),
                  )
                : version.text}
            </motion.p>
          ) : (
            <motion.div layout={!still ? "position" : false} className="p-2">
              <label htmlFor={fieldId} className="sr-only">
                Edit your message
              </label>
              <textarea ref={field} id={fieldId} rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} className="block w-full resize-none overflow-hidden bg-transparent px-2 py-0.5 text-[16px] leading-6 outline-none sm:text-[15.5px]" />
              <div className="mt-2 flex justify-end gap-1.5">
                <button type="button" onClick={leave} className="h-8 rounded-full px-3.5 text-[14px] font-medium outline-none transition-colors hover:bg-[var(--mv-quiet)] focus-visible:outline-2 focus-visible:outline-[#0071e3]">
                  Cancel
                </button>
                <button type="button" disabled={!changed} onClick={() => void send()} className="h-8 rounded-full bg-[var(--mv-ink)] px-3.5 text-[14px] font-medium text-[var(--mv-on)] outline-none transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071e3] disabled:opacity-35">
                  Send
                </button>
              </div>
            </motion.div>
          )}
        </motion.div>

        <div className="mt-1 flex h-8 items-center">
          {draft === null ? (
            <>
              <button
                type="button"
                aria-label={copied ? "Copied" : "Copy message"}
                onClick={() => {
                  void navigator.clipboard?.writeText(version.text).then(
                    () => setCopied(true),
                    () => {},
                  );
                }}
                className={tool}
              >
                {copied ? <Check className="size-4" strokeWidth={2.2} /> : <Copy className="size-[15px]" strokeWidth={1.9} />}
              </button>
              <button ref={editButton} type="button" aria-label="Edit message" onClick={edit} className={tool}>
                <Pencil className="size-[15px]" strokeWidth={1.9} />
              </button>
              {versions.length > 1 ? (
                <div role="group" aria-label="Versions" className="ml-1 flex items-center">
                  <button type="button" aria-label="Earlier version" disabled={index === 0} onClick={() => show(index - 1)} className={tool}>
                    <ChevronLeft className="size-4" strokeWidth={2} />
                  </button>
                  <span aria-live={demo ? "off" : "polite"} className="min-w-[3.2ch] text-center text-[13.5px] tabular-nums text-[var(--mv-sub)]">
                    <span className="sr-only">Version </span>
                    {index + 1}
                    <span aria-hidden>/</span>
                    <span className="sr-only"> of </span>
                    {versions.length}
                  </span>
                  <button type="button" aria-label="Later version" disabled={index === versions.length - 1} onClick={() => show(index + 1)} className={tool}>
                    <ChevronRight className="size-4" strokeWidth={2} />
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <Answer id={version.id} text={version.answer} way={way} dim={draft !== null} still={still} />
    </div>
  );
}

/** The answer to the version in view, as tall as it needs to be. */
function Answer({ id, text, way, dim, still }: { id: string; text?: string; way: number; dim: boolean; still: boolean }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const read = () => setHeight(el.offsetHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <motion.div className="mt-4" initial={false} animate={{ height: height ?? "auto", opacity: dim ? 0.35 : 1 }} transition={still ? { duration: 0 } : SPRING}>
      <div ref={inner} aria-live="polite">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={`${id}-${text === undefined}`}
            className="whitespace-pre-wrap text-pretty"
            initial={still ? false : { opacity: 0, x: 14 * way }}
            animate={{ opacity: 1, x: 0 }}
            exit={still ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: 0.1 } }}
            transition={still ? { duration: 0 } : { ...SPRING, delay: 0.05 }}
          >
            {text ?? (
              <span role="status" className="inline-flex h-6 items-center gap-1.5">
                <span className="sr-only">Writing</span>
                {[0, 1, 2].map((i) => (
                  <motion.span key={i} aria-hidden className="size-1.5 rounded-full bg-[var(--mv-sub)]" animate={still ? undefined : { opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.16 }} />
                ))}
              </span>
            )}
          </motion.p>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
