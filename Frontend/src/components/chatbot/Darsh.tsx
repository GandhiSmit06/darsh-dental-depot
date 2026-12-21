import { useCallback, useState, useEffect, useRef } from "react";

import {
  Mic,
  MicOff,
  ArrowUp,
  AudioLines,
  RotateCcw,
  Volume2,
  Square,
  X,
  ChevronRight,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { Meter } from "./Voice";
import { Draft, type Go } from "./Draft";
import { capture, interpret, speak } from "@/lib/darsh-ai/voice";
import { resolve, type Answer } from "@/lib/darsh-ai/tools";
import type { Plan } from "@/lib/darsh-ai/plan";
import "./darsh.css";
type Turn = { question: string; plan: Plan; answer: Answer; id: number };
const links: Record<string, string> = {
  dashboard: "Home · Simple mode",
  orders: "Orders & delivery",
  invoices: "GST invoices",
  requests: "Requests",
  inventory: "Inventory",
  books: "Books & billing",
  reports: "Reports",
  dues: "Khata & dues",
  customers: "Clinics",
  "request-new": "Review request",
  newProduct: "Prepare new product",
  purchase: "Purchase bill",
  sale: "Sales bill",
  products: "Products",
  browse: "Browse",
  messages: "Messages",
  cart: "Cart",
  wishlist: "Wishlist",
};
function Reveal({ text }: { text: string }) {
  const [length, set] = useState(() =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 1,
  );
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    function show(now: number) {
      const n = Math.ceil(((now - start) / 350) * text.length);
      set(n);
      if (n < text.length) frame = requestAnimationFrame(show);
    }
    frame = requestAnimationFrame(show);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return <p>{length ? text.slice(0, length) : text}</p>;
}
export function Darsh({ uid, role }: { uid: string; role: "doctor" | "shop_owner" }) {
  const [open, toggle] = useState(false),
    [wide, expand] = useState(false),
    [turns, store] = useState<Turn[]>([]),
    [question, type] = useState(""),
    [caption, show] = useState(""),
    [error, warn] = useState(""),
    [phase, state] = useState("Ready"),
    [continuous, auto] = useState(false),
    [online, connect] = useState(true);
  const owner = role === "shop_owner",
    meter = useRef<HTMLDivElement>(null),
    log = useRef<HTMLDivElement>(null),
    field = useRef<HTMLInputElement>(null);
  const session = useRef<ReturnType<typeof capture> | null>(null),
    active = useRef<AbortController | null>(null),
    silence = useRef<(() => void) | void>(undefined),
    sequence = useRef(0),
    memory = useRef(""),
    replyLanguage = useRef<Plan["lang"]>("en"),
    loop = useRef(false);
  const waiting = ["Thinking", "Searching", "Recognising"].includes(phase);
  const halt = useCallback(() => {
    sequence.current++;
    session.current?.stop();
    active.current?.abort();
    silence.current?.();
    silence.current = undefined;
  }, []);
  const stop = useCallback(() => {
    halt();
    loop.current = false;
    auto(false);
    state("Ready");
    show("");
  }, [halt]);
  function close() {
    stop();
    toggle(false);
  }
  function reset() {
    stop();
    memory.current = "";
    replyLanguage.current = "en";
    store([]);
    type("");
    warn("");
  }
  useEffect(() => {
    function offline() {
      connect(false);
      stop();
      warn("Offline. Reconnect to check live records.");
    }
    function back() {
      connect(true);
      warn("");
    }
    function visibility() {
      if (document.hidden) stop();
    }
    window.addEventListener("offline", offline);
    window.addEventListener("online", back);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      halt();
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", back);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [stop, halt]);
  useEffect(() => {
    if (log.current) {
      const last = log.current.lastElementChild as HTMLElement | null;
      log.current.scrollTop = last ? last.offsetTop - 8 : 0;
    }
  }, [turns, open]);
  const go: Go = (tab, seed, lines, qty) => {
    close();
    if (tab === "messages") {
      document.querySelector<HTMLButtonElement>(".dm-trigger")?.click();
      return;
    }
    window.dispatchEvent(new CustomEvent("darsh-go", { detail: { tab, seed, lines, qty } }));
  };
  function listen() {
    halt();
    const seq = sequence.current;
    show("");
    warn("");
    state("Listening");
    session.current = capture(
      meter.current,
      show,
      (file) => {
        if (seq === sequence.current) void send(file);
      },
      (msg) => {
        if (seq === sequence.current) {
          stop();
          warn(msg);
        }
      },
    );
  }
  function play(turn: Turn) {
    halt();
    const seq = sequence.current;
    if (!window.speechSynthesis) {
      stop();
      warn("Speech playback unavailable. Use text.");
      return;
    }
    state("Speaking");
    silence.current = speak(
      [turn.answer.text, ...(turn.answer.facts || []).slice(0, 3)].join(". "),
      turn.plan.lang,
      (failed) => {
        if (seq !== sequence.current) return;
        if (failed) {
          stop();
          warn("Playback unavailable. Read the answer or try a different device voice.");
          return;
        }
        state("Ready");
        if (loop.current)
          setTimeout(() => {
            if (seq === sequence.current) listen();
          }, 330);
      },
    );
  }
  async function send(input: string | Blob) {
    if (typeof input === "string" && !input.trim()) return;
    halt();
    const seq = sequence.current,
      controller = new AbortController();
    active.current = controller;
    warn("");
    state(typeof input === "string" ? "Thinking" : "Recognising");
    const timer = setTimeout(() => controller.abort(), 23000);
    let transcript = typeof input === "string" ? input.trim() : "";
    try {
      let plan: Plan;
      try {
        plan = await interpret(
          input,
          memory.current,
          controller.signal,
          "talk",
          replyLanguage.current,
        );
      } catch (err) {
        if (controller.signal.aborted || !transcript || /Please sign/.test(String(err))) throw err;
        plan = {
          intent: "search",
          lang: replyLanguage.current,
          transcript,
          items: [{ name: transcript, quantity: 1 }],
          period: "unspecified",
          under: 0,
          index: 0,
        };
        warn("AI unavailable. Showing direct catalogue matches only.");
      }
      if (seq !== sequence.current) return;
      transcript = plan.transcript;
      show(transcript);
      state("Searching");
      const answer = await resolve(plan, role, controller.signal, memory.current);
      if (seq !== sequence.current) return;
      if (typeof input !== "string" && answer.groups) {
        for (const group of answer.groups) group.checkCount = group.quantity > 1;
        if (answer.groups.some((g) => g.checkCount))
          answer.text +=
            " · " +
            (plan.lang === "gu"
              ? "જથ્થો તપાસો"
              : plan.lang === "hi"
                ? "मात्रा जाँचें"
                : "Check quantities") +
            " · " +
            answer.groups.map((g) => g.term + " × " + g.quantity).join(", ");
      }
      const turn = { question: transcript, plan, answer, id: seq };
      const context = {
        intent: plan.intent,
        items: plan.items,
        period: plan.period,
        under: plan.under,
        choices: answer.groups?.[0]?.options.map((p) => p.name),
      };
      if (!owner) replyLanguage.current = plan.lang;
      if (plan.intent !== "language")
        memory.current = Array.from(JSON.stringify(context)).slice(0, 440).join("");
      store((prev) => [...prev.slice(-14), turn]);
      type("");
      show("");
      state("Ready");
      if (typeof input !== "string" || loop.current) play(turn);
    } catch (err) {
      if (seq !== sequence.current) return;
      stop();
      type(transcript);
      warn(
        err instanceof Error &&
          /^(No speech|Voice limit|Please sign|Could not understand)/.test(err.message)
          ? err.message
          : "Couldn't verify the result. Check your connection and retry.",
      );
    } finally {
      clearTimeout(timer);
    }
  }
  const tips = owner
    ? [
        "આજે કેટલો ધંધો થયો?",
        "Low stock",
        "Clinic dues",
        "Expiry next month",
        "Prepare a bill",
        "Add a product",
        "Supplier balances",
      ]
    : [
        "Find two packs of alginate",
        "Track my order",
        "Previous invoices",
        "My balance",
        "Reorder last month",
        "Talk to the owner",
        "Payment options",
      ];
  return (
    <div className="depot-chat fixed bottom-5 right-5 z-50 print:hidden">
      {!open ? (
        <button
          className="assistant-launch da-launch"
          aria-label="Open Darsh AI"
          title="Darsh AI"
          onClick={() => toggle(true)}
        >
          <AudioLines />
        </button>
      ) : null}
      {(open || turns.length > 0) && (
        <section
          hidden={!open}
          className={"da-panel" + (wide ? " da-wide" : "")}
          role="dialog"
          aria-label="Darsh AI"
          data-phase={phase}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
        >
          <header>
            <AudioLines />
            <div>
              <strong>Darsh AI</strong>
              <small>
                {owner ? "Shop owner" : "Doctor"} · {online ? phase : "Offline"}
              </small>
            </div>
            <button aria-label="Clear conversation" onClick={reset}>
              <RotateCcw />
            </button>
            <button aria-label="Resize" onClick={() => expand(!wide)}>
              {wide ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button aria-label="Close assistant" onClick={close}>
              <X />
            </button>
          </header>
          <div className="da-log" ref={log}>
            {!turns.length && (
              <div className="da-intro">
                <h2>{owner ? "How’s the shop doing?" : "What does your clinic need?"}</h2>
                <p>
                  {owner
                    ? "Ask in English, हिन्दी or ગુજરાતી."
                    : "I reply in English. Ask me to switch to Gujarati or Hindi anytime."}
                </p>
                <div>
                  {tips.map((s) => (
                    <button disabled={waiting} key={s} onClick={() => send(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((turn) => (
              <article key={turn.id}>
                <button
                  className="da-question"
                  title="Edit and resend"
                  onClick={() => {
                    stop();
                    type(turn.question);
                    field.current?.focus();
                  }}
                >
                  {turn.question}
                </button>
                <div className="da-answer">
                  <Reveal text={turn.answer.text} />
                  {turn.answer.facts?.map((fact, i) => (
                    <div className="da-fact" key={i}>
                      {fact}
                    </div>
                  ))}
                  {!!turn.answer.groups?.length && (
                    <Draft
                      groups={turn.answer.groups}
                      uid={uid}
                      go={go}
                      owner={owner}
                      kind={turn.plan.intent}
                      index={turn.plan.index}
                    />
                  )}
                  <div className="da-row">
                    {turn.answer.tab && (
                      <button
                        onClick={() =>
                          go(
                            turn.answer.tab!,
                            turn.answer.seed,
                            undefined,
                            turn.plan.items[0]?.quantity,
                          )
                        }
                      >
                        {links[turn.answer.tab]}
                        <ChevronRight />
                      </button>
                    )}
                    {turn.answer.url && /^\/(?!\/)/.test(turn.answer.url) && (
                      <a href={turn.answer.url}>View details</a>
                    )}
                    <button
                      aria-label="Replay answer"
                      disabled={waiting}
                      onClick={() => play(turn)}
                    >
                      <Volume2 />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <footer>
            {error && <div role="alert">{error}</div>}
            {caption && <p className="da-caption">{caption}</p>}
            <div className="da-row">
              <button
                className="da-orb"
                aria-label={
                  phase === "Listening"
                    ? "Finish speaking"
                    : phase === "Speaking"
                      ? "Interrupt and speak"
                      : "Start voice conversation"
                }
                disabled={waiting || !online}
                onClick={() => {
                  if (phase === "Listening") session.current?.finish();
                  else {
                    loop.current = true;
                    auto(true);
                    listen();
                  }
                }}
              >
                <Meter meter={meter} />
              </button>
              <div className="da-status" role="status">
                {phase === "Ready"
                  ? "Voice conversation"
                  : phase === "Speaking"
                    ? "Tap orb to interrupt"
                    : phase === "Listening"
                      ? "Listening · tap to send"
                      : phase + "…"}
                <small>
                  {continuous
                    ? "Mic resumes after each answer"
                    : "Gemini audio · No patient details"}
                </small>
              </div>
              {continuous && (
                <button
                  aria-label="Mute microphone"
                  onClick={() => {
                    loop.current = false;
                    auto(false);
                    if (phase === "Listening") stop();
                  }}
                >
                  <MicOff />
                </button>
              )}
              {(continuous || phase !== "Ready") && (
                <button aria-label="End voice session" onClick={stop}>
                  <Square />
                </button>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(question);
              }}
            >
              <input
                ref={field}
                aria-label="Ask Darsh AI"
                maxLength={500}
                placeholder="Ask Darsh AI…"
                value={question}
                disabled={waiting}
                onChange={(e) => {
                  if (phase !== "Ready") stop();
                  type(e.target.value);
                }}
              />
              <button
                type={question.trim() ? "submit" : "button"}
                disabled={waiting || !online}
                aria-label={question.trim() ? "Send" : "Speak once"}
                onClick={() => {
                  if (!question.trim()) {
                    loop.current = false;
                    auto(false);
                    if (phase === "Listening") session.current?.finish();
                    else listen();
                  }
                }}
              >
                {question.trim() ? <ArrowUp /> : <Mic />}
              </button>
            </form>
          </footer>
        </section>
      )}
    </div>
  );
}
