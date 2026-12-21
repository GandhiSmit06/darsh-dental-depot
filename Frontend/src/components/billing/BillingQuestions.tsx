import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { type Bill, ist, summarize, money, balanceMap } from "@/lib/billing/books";
import { Voice } from "../delivery/SavedAddresses";
export function AskBooks({ rows, day }: { rows: Bill[]; day: string }) {
  const [question, ask] = useState(""),
    [answer, reply] = useState(""),
    [busy, wait] = useState(false);
  async function run() {
    wait(true);
    reply("");
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/book-question", {
        method: "POST",
        headers: { Authorization: "Bearer " + data.session?.access_token },
        body: question,
      });
      if (!r.ok) throw Error();
      const { metric, period } = await r.json();
      if (metric === "highestClinicDue" || metric === "highestSupplierDue") {
        const balances = balanceMap(rows),
          group = new Map<string, number>();
        for (const b of rows)
          if ((metric === "highestClinicDue" ? ["sale", "web"] : ["purchase"]).includes(b.kind)) {
            const amount = balances.get(b.id) || 0;
            if (amount > 0) group.set(b.party, (group.get(b.party) || 0) + amount);
          }
        const highest = Array.from(group).sort((a, b) => b[1] - a[1])[0];
        reply(
          (metric === "highestClinicDue" ? "Largest clinic balance" : "Largest supplier balance") +
            " · Current by billing name · " +
            (highest ? highest[0] + " · " + money(highest[1] / 100) : "None"),
        );
        return;
      }
      const today = ist();
      const date =
        period === "today"
          ? today
          : period === "yesterday"
            ? ist(new Date(Date.parse(today) - 86400000))
            : period === "month"
              ? today.slice(0, 7)
              : period === "lastMonth"
                ? ist(new Date(Date.parse(today.slice(0, 7) + "-01") - 86400000)).slice(0, 7)
                : day;
      if (!date) throw Error();
      const result = summarize(rows.filter((b) => b.day.startsWith(date)));
      const fields: Record<string, [string, number | null]> = {
        cash: ["Cash movement", result.cash],
        bank: ["Bank & UPI movement", result.bank],
        expenses: ["Expenses", result.expenses],
        sales: ["Sales before tax", result.sales],
        profit: ["Profit / loss", result.profit],
        purchases: ["Purchases before tax", result.purchases],
      };
      const [label, value] = fields[metric];
      reply(
        date + " · " + label + " · " + (value === null ? "Missing cost records" : money(value)),
      );
    } catch {
      reply("No reliable match. Try one metric for today, yesterday, this month or last month.");
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy} className="min-w-0 mt-4">
      <strong>Ask Books</strong>
      <p>
        Gemini interprets just your question. Leave out private details. Totals come from these
        books.
      </p>
      <Voice books write={ask} />
      <input
        className="w-full"
        maxLength={200}
        placeholder="What was last month’s profit?"
        value={question}
        onChange={(e) => {
          ask(e.target.value);
          reply("");
        }}
      />
      <button type="button" className="hot my-2" disabled={!question.trim()} onClick={run}>
        {busy ? "Checking…" : "Ask Gemini"}
      </button>
      <p role="status">{answer}</p>
    </fieldset>
  );
}
