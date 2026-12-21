import { useState, useEffect } from "react";
import {
  Receipt,
  PackagePlus,
  Wallet,
  ShoppingBag,
  Warehouse,
  BookOpen,
  Bell,
  ChartColumn,
  MessagesSquare,
  ArrowUpRight,
} from "lucide-react";
import "./counter.css";

const actions = [
  ["sale", "Create bill", "બિલ બનાવો", "बिल बनाएं", Receipt],
  ["purchase", "Add purchase", "ખરીદી ઉમેરો", "खरीद दर्ज करें", PackagePlus],
  ["dues", "Receive payment", "ચુકવણી લો", "भुगतान लें", Wallet],
  ["orders", "Manage orders", "ઓર્ડર જુઓ", "ऑर्डर देखें", ShoppingBag],
  ["today", "Today's sales", "આજનું વેચાણ", "आज की बिक्री", ChartColumn],
  ["inventory", "Check stock", "સ્ટોક જુઓ", "स्टॉक देखें", Warehouse],
  ["ledger", "Khata & suppliers", "ખાતાવહી", "खाता बही", BookOpen],
  ["notifications", "Stock alerts", "સ્ટોક સૂચના", "स्टॉक अलर्ट", Bell],
  ["requests", "Clinic requests", "ક્લિનિકની માંગ", "क्लिनिक अनुरोध", PackagePlus],
  ["messages", "Messages", "સંદેશા", "संदेश", MessagesSquare],
  ["reports", "Reports", "અહેવાલ", "रिपोर्ट", ChartColumn],
] as const;

export function Counter({
  uid,
  go,
  children,
}: {
  uid: string;
  go: (key: string) => void;
  children: React.ReactNode;
}) {
  const key = "counter." + uid;
  const [mode, set] = useState("advanced");
  useEffect(() => {
    const timer = setTimeout(() => set(localStorage.getItem(key) || "advanced"), 0);
    return () => clearTimeout(timer);
  }, [key]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        mode === "advanced" ||
        e.repeat ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.shiftKey ||
        document.querySelector('[role="dialog"]') ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,textarea,select,[contenteditable=true]"))
      )
        return;
      const target = ({ F6: "dues", F8: "sale", F9: "purchase" } as Record<string, string>)[e.key];
      if (target) {
        e.preventDefault();
        go(target);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [mode, go]);
  const lang = mode === "gu" ? 2 : mode === "hi" ? 3 : 1;
  return (
    <>
      <div className="desk mode">
        <strong>
          {mode === "advanced"
            ? "Dashboard"
            : "Darsh · " + ["", "Quick counter", "ઝડપી કાઉન્ટર", "आसान काउंटर"][lang]}
        </strong>
        <select
          aria-label="Dashboard mode"
          value={mode}
          onChange={(e) => {
            set(e.target.value);
            localStorage.setItem(key, e.target.value);
          }}
        >
          <option value="advanced">Advanced</option>
          <option value="en">Simple · English</option>
          <option value="gu">સરળ · ગુજરાતી</option>
          <option value="hi">सरल · हिन्दी</option>
        </select>
      </div>
      {mode === "advanced" ? (
        children
      ) : (
        <div className="desk desk-grid">
          {actions.map((action) => {
            const [target, , , , Icon] = action;
            return (
              <button
                key={target}
                onClick={() =>
                  target === "messages"
                    ? document.querySelector<HTMLButtonElement>(".dm-trigger")?.click()
                    : go(target)
                }
              >
                <Icon />
                <strong>
                  {action[lang]}
                  <small className="hidden md:block">
                    {target === "sale"
                      ? "F8"
                      : target === "purchase"
                        ? "F9"
                        : target === "dues"
                          ? "F6"
                          : ""}
                  </small>
                </strong>
                <ArrowUpRight size={16} />
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
