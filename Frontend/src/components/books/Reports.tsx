import { useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
  ReferenceLine,
} from "recharts";
import { money, fy, yearOf, summarize, exportCsv, type Bill } from "@/lib/billing/books";
import { Button } from "@/components/ui/button";

export default function Reports({
  rows,
  all,
  year,
  month,
}: {
  rows: Bill[];
  all: Bill[];
  year: number;
  month: string;
}) {
  const [scale, choose] = useState<"annual" | "monthly" | "daily">("monthly");
  const t = summarize(rows);
  const groups = new Map<string, Bill[]>();
  const m = Number(month.slice(5));
  const keys =
    scale === "annual"
      ? [...new Set([year, ...all.map((b) => yearOf(b.day))])].sort().map(String)
      : scale === "monthly"
        ? Array.from(
            { length: 12 },
            (_, i) =>
              String(year + Math.floor((i + 3) / 12)) +
              "-" +
              String(((i + 3) % 12) + 1).padStart(2, "0"),
          )
        : Array.from(
            { length: new Date(+month.slice(0, 4), m, 0).getDate() },
            (_, i) => month + "-" + String(i + 1).padStart(2, "0"),
          );
  for (const key of keys) groups.set(key, []);
  for (const b of all)
    groups
      .get(
        scale === "annual"
          ? String(yearOf(b.day))
          : scale === "monthly"
            ? b.day.slice(0, 7)
            : b.day,
      )
      ?.push(b);
  const data = keys.map((k) => {
    const s = summarize(groups.get(k)!);
    return {
      period:
        scale === "annual"
          ? fy(+k)
          : scale === "daily"
            ? k.slice(-2)
            : new Date(k + "-01").toLocaleDateString("en-IN", { month: "short" }),
      Sales: s.sales,
      Purchases: s.purchases,
      Profit: s.profit,
      Expenses: s.expenses,
    };
  });
  const accounts = Array.from(t.accounts, ([name, v]) => [name, v.dr / 100, v.cr / 100] as const);
  const dr = accounts.reduce((n, a) => n + Math.round(a[1] * 100), 0),
    cr = accounts.reduce((n, a) => n + Math.round(a[2] * 100), 0);
  return (
    <>
      <article className="book-panel">
        <div className="book-row">
          <h2>Trading trends</h2>
          <select
            aria-label="Chart period"
            value={scale}
            onChange={(e) => choose(e.target.value as typeof scale)}
          >
            <option value="annual">All financial years</option>
            <option value="monthly">Months · {fy(year)}</option>
            <option value="daily">Days · {month}</option>
          </select>
        </div>
        <div className="book-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: 0, right: 6, top: 12 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="period"
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              <YAxis
                width={52}
                tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                tickFormatter={(v) => Intl.NumberFormat("en-IN", { notation: "compact" }).format(v)}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--popover)",
                  borderColor: "var(--border)",
                  borderRadius: 12,
                }}
                formatter={(v) => money(Number(v))}
              />
              <Legend />
              <ReferenceLine y={0} stroke="var(--muted-foreground)" />
              {(["Sales", "Purchases", "Profit", "Expenses"] as const).map((key, i) => (
                <Bar
                  key={key}
                  dataKey={key}
                  radius={[5, 5, 0, 0]}
                  fill={["var(--primary)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"][i]}
                  animationDuration={450}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <small>
          Values in ₹ before GST. Profit is omitted where historical costs are missing. The chart
          uses its own period.
        </small>
        <Button
          variant="outline"
          onClick={() =>
            exportCsv("trends", [
              ["Period", "Sales", "Purchases", "Expenses", "Profit"],
              ...data.map((d) => [
                d.period,
                d.Sales,
                d.Purchases,
                d.Expenses,
                d.Profit ?? "Missing cost",
              ]),
            ])
          }
        >
          Export chart data
        </Button>
      </article>
      <div className="book-pair">
        <article className="book-panel">
          <h2>Profit & loss</h2>
          {(
            [
              ["Net sales", t.sales],
              ["Cost of goods sold", t.missing ? null : t.cost],
              ["Gross profit", t.missing ? null : t.sales - t.cost],
              ["Other income", t.income],
              ["Expenses", t.expenses],
              ["Net profit / loss", t.profit],
            ] as const
          ).map(([label, value]) => (
            <div className="book-row" key={label}>
              {label}
              <strong>{value == null ? "Incomplete" : money(value)}</strong>
            </div>
          ))}
        </article>
        <article className="book-panel">
          <h2>Tax & money movement</h2>
          {(
            [
              ["Sales GST", t.taxOut],
              ["Purchase GST", t.taxIn],
              ["GST difference", t.taxOut - t.taxIn],
              ["Cash change", t.cash],
              ["Bank & UPI change", t.bank],
            ] as const
          ).map(([label, value]) => (
            <div className="book-row" key={label}>
              {label}
              <strong>{money(value)}</strong>
            </div>
          ))}
          <small>Before credit eligibility checks. Cash and bank exclude opening balances.</small>
        </article>
      </div>
      <article className="book-panel">
        <div className="book-row">
          <h2>Trial balance · period activity</h2>
          <Button
            variant="outline"
            onClick={() =>
              exportCsv("trial-balance", [
                ["Account", "Debit", "Credit"],
                ...accounts.map((a) => [...a]),
                ["Total", dr / 100, cr / 100],
              ])
            }
          >
            Export CSV
          </Button>
        </div>
        <div className="book-trial">
          <b>Account</b>
          <b>Debit</b>
          <b>Credit</b>
        </div>
        {accounts.map(([n, d, c]) => (
          <div className="book-trial" key={n}>
            <span>{n}</span>
            <span>{money(d)}</span>
            <span>{money(c)}</span>
          </div>
        ))}
        <div className="book-trial">
          <b>Total</b>
          <b>{money(dr / 100)}</b>
          <b>{money(cr / 100)}</b>
        </div>
        <small>
          Includes recorded entries only. No opening balances or manual stock revaluations. Check
          against Tally before filing.
        </small>
      </article>
    </>
  );
}
