"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Boxes,
  CheckCheck,
  CreditCard,
  FileText,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Truck,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { ask, type Message, type Role } from "@/lib/chatbot/chat-engine";
import { ChatOrderCard } from "./ChatOrderCard";
import { ChatProductCard } from "./ChatProductCard";
import "./guide.css";

function Mark() {
  return (
    <svg viewBox="0 0 44 44" width="34" height="34" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 15 21 8l5 2.5M7 15v15l14 7 14-7V19M7 15l14 7 8-4M21 22v15M14 12l9 4.5" />
      </g>
      <path
        d="M34 2c1.2 6 2.6 7.3 8.5 8.5C36.6 11.7 35.2 13 34 19c-1.2-6-2.6-7.3-8.5-8.5C31.4 9.3 32.8 8 34 2Z"
        fill="#efb76f"
      />
    </svg>
  );
}
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
const Darsh = dynamic(() => import("./Darsh").then((m) => m.Darsh), { ssr: false });
export function DentalAiChatbot() {
  const { user, isLoading } = useAuth();
  const path = usePathname();
  if (isLoading || path === "/install") return null;
  if (
    (user?.role === "doctor" && path === "/doctor") ||
    (user?.role === "shop_owner" && path === "/shop")
  )
    return <Darsh key={user._id + user.role} role={user.role} uid={user._id} />;
  return <Guide key={(user?._id || "visitor") + user?.role} role={user?.role || "visitor"} />;
}
function Guide({ role }: { role: Role }) {
  const staff = role === "shop_owner" || role === "admin";
  const doctor = role === "doctor";
  const [open, toggle] = useState(false);
  const [large, expand] = useState(false);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const launch = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const tips: [LucideIcon, string, string][] = [
    [Search, "Find products", "Show available products"],
    staff
      ? [Boxes, "Low stock", "Which products are running low?"]
      : doctor
        ? [Truck, "Track order", "Track my active order"]
        : [MapPin, "Visit us", "Where is the depot?"],
    staff
      ? [Truck, "Dispatch queue", "How many pending orders?"]
      : doctor
        ? [FileText, "GST bills", "When can I download my GST invoice?"]
        : [Truck, "Delivery", "How fast do you deliver?"],
    [CreditCard, "Ways to pay", "What are the payment options?"],
  ];
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (open && log.current) {
      const last = log.current.lastElementChild as HTMLElement | null;
      log.current.scrollTop = last ? last.offsetTop - 12 : 0;
    }
  }, [open, turns, busy]);
  function close() {
    toggle(false);
    requestAnimationFrame(() => launch.current?.focus());
  }
  function reset() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setTurns([]);
    setInput("");
    field.current?.focus();
  }
  async function send(value: string) {
    const question = value.trim();
    if (!question || active.current) return;
    const req = new AbortController();
    active.current = req;
    const time = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    const prior = turns.at(-1)?.replies.find((r) => r.products?.length)?.query || "";
    const base = turns.slice(-24);
    setInput("");
    setBusy(true);
    setTurns([...base, { question, replies: [], time }]);
    const timeout = window.setTimeout(() => req.abort(), 15000);
    try {
      const replies = await ask(question, role, prior, req.signal);
      if (active.current === req) setTurns([...base, { question, time, replies }]);
    } catch {
      if (active.current === req)
        setTurns([
          ...base,
          {
            question,
            time,
            replies: [
              {
                source: "Depot Guide",
                topic: "unknown",
                text: "I couldn’t verify that just now. Please try again or contact the depot.",
                link: "/contact",
                label: "Contact the depot",
              },
            ],
          },
        ]);
    } finally {
      clearTimeout(timeout);
      if (active.current === req) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <div className="depot-chat fixed bottom-5 right-5 z-50 print:hidden">
      {!open ? (
        <button
          ref={launch}
          type="button"
          aria-label="Open Darsh Depot Guide"
          title="Darsh Depot Guide"
          className="assistant-launch"
          onClick={() => toggle(true)}
        >
          <Mark />
        </button>
      ) : (
        <section
          role="dialog"
          aria-label="Darsh Depot Guide"
          className={"dd-guide" + (large ? " dd-wide" : "")}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
        >
          <header>
            <span className="dd-mark">
              <Mark />
            </span>
            <div>
              <strong>Darsh Depot Guide</strong>
              <small>
                {staff ? "Shop workspace" : doctor ? "Doctor portal" : "Store assistance"}
              </small>
            </div>
            <button title="New chat" aria-label="New chat" onClick={reset}>
              <RotateCcw />
            </button>
            <button
              className="dd-size"
              aria-label={large ? "Restore chat" : "Expand chat"}
              onClick={() => expand(!large)}
            >
              {large ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button aria-label="Close chat" onClick={close}>
              <X />
            </button>
          </header>
          <div className="dd-log" role="log" aria-label="Conversation" ref={log}>
            {!turns.length ? (
              <div className="dd-intro">
                <span className="dd-kicker">DARSH DENTAL DEPOT</span>
                <h2>{staff ? "What needs attention?" : "How can I help?"}</h2>
                <p>
                  {staff
                    ? "Check stock levels and see what’s waiting for dispatch."
                    : "Ask about a product, its price or delivery to your clinic."}
                </p>
                <div className="dd-tips">
                  {tips.map(([Icon, label, q]) => (
                    <button key={label} onClick={() => send(q)}>
                      <Icon />
                      <ArrowUpRight />
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  className="dd-example"
                  onClick={() =>
                    send(staff ? "Show products under ₹1500" : "How does Pay Later work?")
                  }
                >
                  {staff ? "Show products under ₹1,500" : "How does Pay Later work?"}
                  <ArrowUpRight size={16} />
                </button>
              </div>
            ) : (
              turns.map(({ question, time, replies }, i) => (
                <div className="dd-turn" key={i}>
                  <div className="dd-ask">{question}</div>
                  {replies.map((a, j) => (
                    <div className="dd-answer" key={j}>
                      <div className="dd-source">
                        <CheckCheck size={15} />
                        {a.source}
                        <time>{time}</time>
                      </div>
                      <p>{a.text}</p>
                      {a.products?.map((p) => (
                        <ChatProductCard key={p.id} product={p} />
                      ))}
                      {a.order && <ChatOrderCard order={a.order} />}
                      {a.link && (
                        <a
                          href={a.link}
                          target={a.link.startsWith("https") ? "_blank" : undefined}
                          rel="noopener noreferrer"
                        >
                          {a.label}
                          <ArrowUpRight size={15} />
                        </a>
                      )}
                    </div>
                  ))}
                  {!replies.length && busy && (
                    <div className="dd-thinking" role="status">
                      Checking the depot <i />
                      <i />
                      <i />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
          <footer>
            {!!turns.length && (
              <div className="dd-shortcuts">
                {tips.map(([, label, q]) => (
                  <button key={label} disabled={busy} onClick={() => send(q)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
            >
              <input
                ref={field}
                autoFocus={
                  typeof window !== "undefined" && window.matchMedia("(pointer:fine)").matches
                }
                value={input}
                maxLength={500}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask the depot…"
                aria-label="Ask the depot"
              />
              <button disabled={busy || !input.trim()} aria-label="Send question">
                <ArrowUp size={20} />
              </button>
            </form>
            <small>
              {turns.at(-1)?.replies.some((a) => a.assisted) ? "Gemini · " : ""}Depot questions only
              · Keep PINs and OTPs private
            </small>
          </footer>
        </section>
      )}
    </div>
  );
}
