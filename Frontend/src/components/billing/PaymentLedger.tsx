import { Statement } from "./AccountStatement";
import { AskBooks } from "./BillingQuestions";
import { useState } from "react";
import {
  money,
  ist,
  names,
  methods,
  exportCsv,
  summarize,
  balanceMap,
  type Bill,
} from "@/lib/billing/books";
import type { DoctorActiveOrder } from "@/lib/api";
import "../shop/counter.css";
export function Ledger({
  closing,
  rows,
  view,
  expanded,
}: {
  closing?: string;
  rows: Bill[];
  view: (b: Bill) => void;
  expanded: boolean;
}) {
  const [filter, set] = useState(""),
    [party, choose] = useState(""),
    [supplier, toggle] = useState(false);
  const [day, date] = useState(closing || ist()),
    [amount, count] = useState(""),
    [opening, start] = useState("");
  const daily = rows.filter((b) => b.day === day),
    report = summarize(daily);
  const selected = rows.filter((b) =>
    supplier ? b.kind === "purchase" : ["sale", "web"].includes(b.kind),
  );
  const parties = Array.from(new Set(selected.map((b) => b.party))).sort();
  const bills = selected.filter(
    (b) =>
      (!party || party === b.party) &&
      [b.party, b.gstin, b.number, b.reference]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  const ids = new Set(bills.map((b) => b.id));
  const entries = rows.filter((b) => ids.has(b.id) || (b.parent && ids.has(b.parent)));
  const balances = balanceMap(rows);
  const due = (b: Bill) => Math.max(0, balances.get(b.id) || 0) / 100;

  const rank = new Map<string, number>();
  for (const b of bills) rank.set(b.party, (rank.get(b.party) || 0) + due(b));
  const top = Array.from(rank).sort((a, b) => b[1] - a[1])[0];
  const stats = [
    ["Net sales before tax", money(report.sales)],
    ["Cash movement", money(report.cash)],
    ["Bank & UPI movement", money(report.bank)],
    ["Profit / loss", report.profit === null ? "Missing costs" : money(report.profit)],
  ];
  return (
    <div className="desk">
      <details className="desk-box" open={expanded}>
        <summary>Khata · Clinic & supplier statements</summary>
        <div className="line">
          {["Clinics", "Suppliers"].map((s, i) => (
            <button
              key={s}
              aria-pressed={supplier === !!i}
              onClick={() => {
                toggle(!!i);
                choose("");
                set("");
              }}
            >
              {s}
            </button>
          ))}
          <select aria-label="Account" value={party} onChange={(e) => choose(e.target.value)}>
            <option value="">All accounts</option>
            {parties.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <input
            value={filter}
            onChange={(e) => set(e.target.value)}
            placeholder="Name, GSTIN or bill"
          />
        </div>
        <p>All dates · Grouped by billing name. Check GSTIN and bill number for similar names.</p>
        <div className="line my-3">
          <strong>
            {supplier ? "To pay" : "To collect"} · {money(bills.reduce((n, b) => n + due(b), 0))}
          </strong>
          <button
            onClick={() =>
              exportCsv("khata", [
                ["Day", "Party", "GSTIN", "Voucher", "Type", "Amount", "Mode", "Still due"],
                ...entries.map((b) => [
                  b.day,
                  b.party,
                  b.gstin || "",
                  b.number,
                  names[b.kind],
                  b.total,
                  methods[b.method],
                  due(b),
                ]),
              ])
            }
          >
            Export statement
          </button>
          <Statement
            title={
              (supplier ? "Supplier" : "Clinic") +
              " · " +
              (party || "All accounts") +
              " · Filter " +
              (filter || "all")
            }
            head={["Date", "Party", "Voucher", "Type", "Amount", "Mode", "Due"]}
            rows={() =>
              entries.map((b) => [
                b.day,
                b.party,
                b.number,
                names[b.kind],
                money(b.total),
                methods[b.method],
                money(due(b)),
              ])
            }
          />
        </div>
        {top && top[1] > 0 && (
          <p>
            Largest balance · {top[0]} · {money(top[1])}
          </p>
        )}
        <div className="scroll">
          {entries.map((b) => (
            <div key={b.id} className="item line">
              <span>
                {b.party} · {money(b.total)}
                <small>
                  {b.day} · {b.number} · {names[b.kind]} · {methods[b.method]}
                </small>
              </span>
              <button onClick={() => view(b)}>
                {due(b) > 0 ? "Due " + money(due(b)) : "View"}
              </button>
            </div>
          ))}
        </div>
      </details>
      <details className="desk-box mt-3" open={!!closing}>
        <summary>Daily summary & cash check</summary>
        <div className="line">
          <input
            aria-label="Summary date"
            type="date"
            value={day}
            onChange={(e) => date(e.target.value)}
          />
          <small>{daily.length} entries · India time</small>
        </div>
        <div className="line my-3">
          {stats.map(([label, value]) => (
            <div className="stat" key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        <div className="line">
          <label>
            Opening cash{" "}
            <input
              type="number"
              min="0"
              step=".01"
              value={opening}
              onChange={(e) => start(e.target.value)}
            />
          </label>
          <label>
            Counted cash{" "}
            <input
              type="number"
              min="0"
              step=".01"
              value={amount}
              onChange={(e) => count(e.target.value)}
            />
          </label>
        </div>
        {opening && amount && (
          <strong>Difference · {money(Number(amount) - Number(opening) - report.cash)}</strong>
        )}
        <p>For checking only. No adjustment will be posted.</p>
        <AskBooks rows={rows} day={day} />
      </details>
    </div>
  );
}
export function MyKhata({ orders }: { orders: DoctorActiveOrder[] }) {
  const rows = orders.filter((o) => o.status !== "cancelled" && o.paymentStatus !== "refunded");
  const pending = rows.filter((o) => o.paymentStatus === "pending");
  const sum = (items: DoctorActiveOrder[]) => money(items.reduce((n, o) => n + o.total, 0));
  return (
    <details className="desk desk-box">
      <summary>My Khata · {sum(pending)} pending</summary>
      <p>Website orders only. Includes payments awaiting verification. Please don’t pay twice.</p>
      <div className="line my-3">
        <strong>Paid · {sum(rows.filter((o) => o.paymentStatus === "paid"))}</strong>
        <button
          onClick={() =>
            exportCsv("clinic-statement", [
              ["Order", "Date", "Total", "Payment", "Delivery"],
              ...rows.map((o) => [o.orderId, o.date, o.total, o.paymentStatus, o.status]),
            ])
          }
        >
          Download statement
        </button>
        <Statement
          title={"Website orders · Pending " + sum(pending)}
          head={["Order", "Date", "Total", "Payment", "Delivery"]}
          rows={() =>
            rows.map((o) => [o.orderId, o.date, money(o.total), o.paymentStatus, o.status])
          }
        />
      </div>
      <div className="scroll">
        {rows.map((o) => (
          <div key={o.orderId} className="item line">
            <span>
              {o.orderId}
              <small>
                {o.date} · {o.status}
                {o.paymentStatus === "pending" &&
                  o.settlement?.dueAt &&
                  " · Due " + ist(new Date(o.settlement.dueAt))}
              </small>
            </span>
            <strong>
              {money(o.total)} · {o.paymentStatus}
            </strong>
          </div>
        ))}
      </div>
    </details>
  );
}
