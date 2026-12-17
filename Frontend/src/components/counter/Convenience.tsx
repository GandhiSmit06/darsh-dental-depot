import { useState, useRef, useEffect } from "react";
import { doctorApi, type DoctorActiveOrder } from "@/lib/api";
import { toast } from "sonner";
type Address = NonNullable<DoctorActiveOrder["shippingAddress"]>;
export function Addresses({ apply }: { apply: (a: Address) => void }) {
  const [rows, set] = useState<Address[]>(),
    [busy, load] = useState(false);
  async function fetchAddresses() {
    load(true);
    try {
      const { data } = await doctorApi.getOrderHistory();
      const unique = new Map<string, Address>();
      for (const { shippingAddress: a } of data) {
        if (!a?.street) continue;
        const key = [a.clinicName, a.street, a.pincode].join("|");
        if (!unique.has(key)) unique.set(key, a);
      }
      set(Array.from(unique.values()));
    } catch {
      toast.error("Could not load previous addresses.");
    } finally {
      load(false);
    }
  }
  return (
    <div className="desk">
      {!rows ? (
        <button type="button" disabled={busy} onClick={fetchAddresses}>
          {busy ? "Loading…" : "Use a previous clinic address"}
        </button>
      ) : rows.length ? (
        <select
          aria-label="Previous clinic addresses"
          value=""
          onChange={(e) => {
            if (e.target.value) apply(rows[Number(e.target.value)]);
          }}
        >
          <option value="">Choose a previous address</option>
          {rows.map((a, i) => (
            <option key={i} value={i}>
              {a.clinicName} · {a.street} · {a.pincode}
            </option>
          ))}
        </select>
      ) : (
        <p>No previous addresses.</p>
      )}
    </div>
  );
}
type Speech = {
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
};
export function Voice({ write }: { write: (s: string) => void }) {
  const [lang, choose] = useState("en-IN"),
    [active, set] = useState(false);
  const mic = useRef<Speech | null>(null);
  useEffect(() => () => mic.current?.abort(), []);
  function listen() {
    if (active) {
      mic.current?.abort();
      return;
    }
    const browser = window as Window & {
      SpeechRecognition?: new () => Speech;
      webkitSpeechRecognition?: new () => Speech;
    };
    const Engine = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Engine) {
      toast.error("Voice search is unavailable here. Try keyboard dictation.");
      return;
    }
    const speech = new Engine();
    mic.current = speech;
    speech.lang = lang;
    speech.onresult = (e) => write(e.results[0][0].transcript.trim());
    speech.onend = () => set(false);
    speech.onerror = () => set(false);
    try {
      speech.start();
      set(true);
    } catch {
      set(false);
    }
  }
  return (
    <div className="desk">
      <select aria-label="Speech language" value={lang} onChange={(e) => choose(e.target.value)}>
        <option value="en-IN">English</option>
        <option value="gu-IN">ગુજરાતી</option>
        <option value="hi-IN">हिन्दी</option>
      </select>{" "}
      <button type="button" onClick={listen}>
        {active ? "Listening · Stop" : "Voice search"}
      </button>
    </div>
  );
}
