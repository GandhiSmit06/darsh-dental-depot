import { useRef, useState, useEffect } from "react";
import { Mic, Square, X } from "lucide-react";
import { capture, interpret } from "@/lib/darsh-ai/voice";
import "./darsh.css";
export function Meter({ meter }: { meter: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div className="da-meter" ref={meter} aria-hidden>
      {Array.from({ length: 13 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}
export function Voice({ write, books = false }: { write: (s: string) => void; books?: boolean }) {
  const meter = useRef<HTMLDivElement>(null),
    session = useRef<ReturnType<typeof capture> | null>(null),
    request = useRef<AbortController | null>(null);
  const [phase, set] = useState(""),
    [caption, show] = useState("");
  useEffect(
    () => () => {
      session.current?.stop();
      request.current?.abort();
    },
    [],
  );
  function start() {
    set("Listening");
    show("");
    const controller = new AbortController();
    request.current = controller;
    session.current = capture(
      meter.current,
      show,
      async (file) => {
        set("Recognising…");
        try {
          const plan = await interpret(file, "", controller.signal, "search");
          if (!controller.signal.aborted) {
            set("");
            write(!books && plan.items.length === 1 ? plan.items[0].name : plan.transcript);
            show("");
          }
        } catch (err) {
          if (!controller.signal.aborted) {
            set("");
            show((err as Error).message);
          }
        }
      },
      (msg) => {
        set("");
        show(msg);
      },
    );
  }
  return (
    <div className="da-dictate">
      <button
        type="button"
        disabled={phase === "Recognising…"}
        onClick={() => (phase ? session.current?.finish() : start())}
      >
        {phase ? <Square /> : <Mic />}
        {phase || "Speak"}
      </button>
      <div hidden={!phase}>
        <Meter meter={meter} />
      </div>
      {phase && (
        <>
          <button
            type="button"
            aria-label="Stop microphone"
            onClick={() => {
              session.current?.stop();
              request.current?.abort();
              set("");
              show("");
            }}
          >
            <X />
          </button>
        </>
      )}
      <small role="status">
        {caption || "English · ગુજરાતી · हिन्दी · Audio to Gemini. No patient details."}
      </small>
    </div>
  );
}
