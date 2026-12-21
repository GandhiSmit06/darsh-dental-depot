"use client";
import { invoiceReady } from "@/lib/billing/invoice-release";
import { useRef, useEffect, useState, useMemo, useCallback } from "react";
import {
  BookOpen,
  ChartColumn,
  Boxes,
  Wallet,
  ShoppingBag,
  Truck,
  Plus,
  RefreshCw,
  Download,
  ArrowUpRight,
  ArrowDownLeft,
  FileText,
  Printer,
} from "lucide-react";
import { shopApi, type ShopOrder } from "@/lib/api";
import { InvoiceModal } from "@/components/invoice/InvoiceModal";
import { Button } from "@/components/ui/button";
import { usePages } from "@/components/dashboard/usePages";
import {
  getBooks,
  getStock,
  balanceMap,
  detail,
  exportCsv,
  ist,
  methods,
  money,
  names,
  yearOf,
  fy,
  summarize,
  type Kind,
  type Bill,
  type Move,
} from "@/lib/billing/books";
import { Ledger } from "../billing/PaymentLedger";
import Entry, { type Draft } from "./Entry";
import Reports from "./Reports";

const tabs = [
  ["Day book", BookOpen],
  ["Dues", Wallet],
  ["Reports", ChartColumn],
  ["Stock register", Boxes],
] as const;
const quick = [
  ["sale", ShoppingBag, "Bill a clinic"],
  ["purchase", Truck, "Receive stock"],
  ["expense", ArrowUpRight, "Record spending"],
  ["income", ArrowDownLeft, "Other earnings"],
] as const;
const next = (s: string) => new Date(Date.parse(s) + 86400000).toISOString().slice(0, 10);
const pretty = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

function Stock({ range, query }: { range: string[]; query: string }) {
  const [moves, setMoves] = useState<Move[]>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    void getStock(range)
      .then((r) => {
        if (live) setMoves(r.reverse());
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [range]);
  const list =
    moves?.filter((x) =>
      [x.name, x.sku, x.source].join(" ").toLowerCase().includes(query.toLowerCase()),
    ) || [];
  const page = usePages(list, query);
  return (
    <div className="book-panel">
      <div className="book-row">
        <h2>Stock movements</h2>
        <Button
          variant="outline"
          onClick={() =>
            exportCsv("stock", [
              ["Time IST", "SKU", "Product", "From", "To", "Change", "Source"],
              ...list.map((x) => [
                new Date(x.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
                x.sku,
                x.name,
                x.before_qty,
                x.after_qty,
                x.after_qty - x.before_qty,
                x.source,
              ]),
            ])
          }
        >
          Export CSV
        </Button>
      </div>
      <small>By actual posting time. Movement history starts when Books is enabled.</small>
      {error
        ? "Unable to load stock movements."
        : !moves
          ? "Loading…"
          : !list.length
            ? "No movements in this period."
            : page.rows.map((x) => (
                <div className="book-row" key={x.id}>
                  <div>
                    <b>{x.name}</b>
                    <small>
                      {x.sku} · {x.source} ·{" "}
                      {new Date(x.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </small>
                  </div>
                  <div>
                    <b>
                      {x.before_qty} → {x.after_qty}
                    </b>
                    <small>
                      {x.after_qty > x.before_qty ? "+" : ""}
                      {x.after_qty - x.before_qty} units
                    </small>
                  </div>
                </div>
              ))}
      {page.controls}
    </div>
  );
}
export default function Books({
  navigate,
  shortcut,
  prepared,
}: {
  prepared?: import("@/lib/darsh-ai/tools").Line[];
  shortcut?: string;
  navigate: (p: string) => void;
}) {
  const [webInvoice, setWebInvoice] = useState<ShopOrder | null>(null);
  const closing = shortcut?.startsWith("closing-") ? shortcut.slice(8) : undefined;
  const today = ist(),
    [period, setPeriod] = useState(closing || shortcut === "today" ? "day" : "year"),
    [date, setDate] = useState(closing || today);
  const year = yearOf(date),
    month = date.slice(0, 7);
  const range = useMemo(
    () =>
      period === "day"
        ? [date, next(date)]
        : period === "month"
          ? [
              month + "-01",
              new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 1)).toISOString().slice(0, 10),
            ]
          : [year + "-04-01", year + 1 + "-04-01"],
    [period, month, date, year],
  );
  const [tab, selectTab] = useState<string>(
      shortcut === "dues" ? "Dues" : shortcut === "reports" ? "Reports" : "Day book",
    ),
    [query, search] = useState(""),
    [filter, filterBy] = useState("all");
  const [data, setData] = useState<Awaited<ReturnType<typeof getBooks>>>(),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false);
  const [draft, compose] = useState<Draft>(),
    [current, show] = useState<Bill>(),
    [printing, print] = useState(false);
  const launch = useRef(shortcut),
    initialLines = useRef(prepared);
  const load = useCallback(async () => {
    setBusy(true);
    warn("");
    try {
      const result = await getBooks();
      setData(result);
      if (result.ready && (launch.current === "sale" || launch.current === "purchase")) {
        compose({ kind: launch.current, prepared: initialLines.current });
        launch.current = undefined;
      }
    } catch {
      warn("Could not refresh the books. Check your connection and retry.");
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const rows = data?.rows || [],
    ready = data?.ready;
  const dated = rows.filter((b) => b.day >= range[0] && b.day < range[1]);
  const t = summarize(dated);
  const balances = balanceMap(rows);
  const dues = rows.filter((b) => (balances.get(b.id) || 0) > 0 && b.method === "credit");
  const owed = (supplier: boolean) =>
    dues
      .filter((b) => (b.kind === "purchase") === supplier)
      .reduce((n, b) => n + (balances.get(b.id) || 0), 0) / 100;
  const listing = (tab === "Dues" ? dues : dated).filter(
    (b) =>
      (filter === "all" || b.kind === filter) &&
      [b.number, b.party, b.reference, b.note, b.gstin]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const page = usePages(listing, JSON.stringify([query, filter, range, tab]));
  const years = [
    ...new Set([yearOf(today), yearOf(today) - 1, year, ...rows.map((b) => yearOf(b.day))]),
  ].sort((a, b) => b - a);
  function start(kind: Kind, parent?: Bill, due?: number) {
    compose({ kind, parent, due });
    show(undefined);
    window.scrollTo(0, 0);
  }
  async function view(b: Bill) {
    if (["web", "online"].includes(b.kind)) {
      setBusy(true);
      try {
        const order = await shopApi.getBookOrder(b.parent || b.id);
        if (!invoiceReady(order))
          return warn("GST bills are available after delivery and payment confirmation.");
        setWebInvoice(order);
      } catch {
        warn("Unable to open this invoice. Try Orders.");
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    try {
      show(await detail(b.id));
      window.scrollTo(0, 0);
    } catch {
      warn("Could not open this entry. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }
  function finish(b: Bill) {
    compose(undefined);
    show(b);
    setDate(b.day);
    selectTab("Day book");
    filterBy("all");
    search("");
    void load();
    window.scrollTo(0, 0);
  }
  function download() {
    exportCsv("darsh-" + tab, [
      [
        "Date",
        "Number",
        "Type",
        "Party",
        "Reference",
        "Mode",
        "Taxable / amount",
        "GST",
        "Total",
        "Outstanding",
        "Notes",
      ],
      ...listing.map((b) => [
        b.day,
        b.number,
        names[b.kind],
        b.party,
        b.reference,
        methods[b.method],
        b.net,
        b.tax,
        b.total,
        Math.max(0, balances.get(b.id) || 0) / 100,
        b.note || "",
      ]),
    ]);
  }
  const outstanding = current ? (balances.get(current.id) || 0) / 100 : 0;
  const linked = current ? rows.filter((b) => b.parent === current.id) : [];
  return (
    <section className="books">
      {webInvoice && (
        <InvoiceModal isOpen onClose={() => setWebInvoice(null)} orderData={webInvoice} />
      )}
      {error && (
        <p role="alert">
          {error} <button onClick={() => void load()}>Retry</button>
        </p>
      )}
      {draft ? (
        <Entry draft={draft} rows={rows} close={() => compose(undefined)} done={finish} />
      ) : current ? (
        <article className="book-panel">
          <div className="book-row">
            <Button variant="outline" onClick={() => show(undefined)}>
              ← Books
            </Button>
            <span>{pretty(current.day)}</span>
          </div>
          <h1>
            {names[current.kind]} · {current.number}
          </h1>
          <h2>{current.party}</h2>
          <p>
            {[current.address, current.gstin, current.reference, current.note]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {current.lines?.map((l) => (
            <div key={l.productId} className="book-row">
              <div>
                <strong>{l.name}</strong>
                <small>
                  {l.sku} {l.batch} · {l.quantity} × {money(l.rate)} · GST {l.gstRate}%
                </small>
              </div>
              <b>{money(l.gross)}</b>
            </div>
          ))}
          <div className="book-total">
            <div>
              {methods[current.method]} · GST {money(current.tax)}
              {outstanding > 0 && <small>Due {money(outstanding)}</small>}
            </div>
            <strong>{money(current.total)}</strong>
          </div>
          {linked.map((b) => (
            <button key={b.id} onClick={() => view(b)}>
              {names[b.kind]} · {b.number} · {money(b.total)}
            </button>
          ))}
          <div className="book-actions">
            {current.kind === "sale" && (
              <Button onClick={() => print(true)}>
                <Printer />
                Print or save PDF
              </Button>
            )}
            {outstanding > 0 && (
              <Button
                disabled={busy || !!error}
                onClick={() =>
                  start(current.kind === "sale" ? "receipt" : "payment", current, outstanding)
                }
              >
                {current.kind === "sale" ? "Receive money" : "Pay supplier"}
              </Button>
            )}
            {["sale", "purchase"].includes(current.kind) && !linked.length && (
              <Button
                disabled={busy || !!error}
                variant="outline"
                onClick={() =>
                  start(current.kind === "sale" ? "sale_return" : "purchase_return", current)
                }
              >
                Return entire bill
              </Button>
            )}
          </div>
          {printing && (
            <InvoiceModal
              isOpen
              manualEntry
              onClose={() => print(false)}
              orderData={{
                orderId: current.number,
                invoiceNumber: current.number,
                invoiceDate: current.day,
                rawDate: current.day,
                date: current.day,
                shippingAddress: {
                  clinicName: current.party,
                  street: current.address,
                  gstin: current.gstin,
                  city: "Vadodara",
                },
                items: current.lines,
                itemCount: current.lines?.reduce((n, l) => n + l.quantity, 0) || 0,
                subtotal: current.net,
                taxAmount: current.tax,
                total: current.total,
                status: "delivered",
                paymentStatus: linked.some((b) => b.kind === "sale_return")
                  ? "refunded"
                  : outstanding
                    ? "pending"
                    : "paid",
                paymentMethod: methods[current.method],
              }}
            />
          )}
        </article>
      ) : (
        <>
          <header className="books-hero">
            <div>
              <span>Darsh Dental Depot · FY {fy(year)}</span>
              <h1>Books & billing</h1>
              <p>Counter sales, purchases and clinic accounts</p>
            </div>
            <Button variant="outline" disabled={busy} onClick={() => void load()}>
              <RefreshCw size={16} />
              {busy ? "Updating…" : "Refresh"}
            </Button>
          </header>
          {data && !ready && (
            <p role="alert">
              Web orders only. Private books aren’t enabled on this database. Posting and historical
              costs are unavailable. Receipt dates use available payment or invoice dates.
            </p>
          )}
          {data && (
            <>
              <Ledger closing={closing} rows={rows} view={view} expanded={shortcut === "ledger"} />
              {ready && (
                <div className="book-cards">
                  {quick.map(([key, Icon, hint]) => (
                    <button key={key} onClick={() => start(key)} disabled={busy || !!error}>
                      <Icon />
                      <div>
                        <strong>{names[key]}</strong>
                        <small>{hint}</small>
                      </div>
                      <Plus size={17} />
                    </button>
                  ))}
                </div>
              )}
              <div className="book-actions">
                <Button variant="outline" onClick={() => navigate("products")}>
                  <Plus />
                  Products
                </Button>
                <Button variant="outline" onClick={() => navigate("inventory")}>
                  Stock levels
                </Button>
                {ready && (
                  <select
                    aria-label="Other entries"
                    value=""
                    onChange={(e) => start(e.target.value as Kind)}
                  >
                    <option value="" disabled>
                      More entries
                    </option>
                    {(["deposit", "withdrawal", "capital", "drawing"] as const).map((k) => (
                      <option key={k} value={k}>
                        {names[k]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="book-tabs">
                {tabs
                  .filter(([key]) => ready || key !== "Stock register")
                  .map(([key, Icon]) => (
                    <button
                      key={key}
                      aria-pressed={tab === key}
                      onClick={() => {
                        selectTab(key);
                        filterBy("all");
                        search("");
                      }}
                    >
                      <Icon size={17} />
                      {key}
                    </button>
                  ))}
              </div>
              {tab === "Dues" ? (
                <>
                  <div className="book-pair">
                    {["To collect", "To pay"].map((text, i) => (
                      <article className="book-panel" key={text}>
                        {text}
                        <h2>{money(owed(i === 1))}</h2>
                      </article>
                    ))}
                  </div>
                  <p>
                    Open balances across all years. Open a bill to settle it. Record web collections
                    in Orders.
                  </p>
                </>
              ) : (
                <>
                  <div className="book-actions">
                    <select
                      value={period}
                      aria-label="Period"
                      onChange={(e) => setPeriod(e.target.value)}
                    >
                      <option value="year">Financial year</option>
                      <option value="month">Month</option>
                      <option value="day">Day</option>
                    </select>
                    {period === "year" ? (
                      <select
                        aria-label="Financial year"
                        value={year}
                        onChange={(e) => setDate(e.target.value + "-04-01")}
                      >
                        {years.map((y) => (
                          <option value={y} key={y}>
                            {fy(y)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={period === "day" ? "date" : "month"}
                        aria-label="Select date"
                        value={period === "day" ? date : month}
                        onChange={(e) => {
                          if (e.target.value)
                            setDate(e.target.value + (period === "day" ? "" : "-01"));
                        }}
                      />
                    )}
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDate(today);
                        setPeriod("day");
                      }}
                    >
                      Today
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDate(today);
                        setPeriod("month");
                      }}
                    >
                      This month
                    </Button>
                  </div>
                  {tab !== "Stock register" && (
                    <>
                      <div className="book-cards">
                        {[
                          ["Sales", money(t.sales)],
                          ["Purchases", money(t.purchases)],
                          ["Expenses", money(t.expenses)],
                          ["Profit / loss", t.profit == null ? "Incomplete" : money(t.profit)],
                        ].map(([label, value]) => (
                          <div key={label}>
                            <small>{label}</small>
                            <strong>{value}</strong>
                          </div>
                        ))}
                      </div>
                      <small>
                        Sales and purchases exclude GST and returns.{" "}
                        {t.missing > 0 &&
                          "Missing historical cost on " +
                            t.missing +
                            " bill(s). Profit is hidden for this period."}
                      </small>
                    </>
                  )}
                </>
              )}
              {tab === "Reports" ? (
                <Reports rows={dated} all={rows} year={year} month={month} />
              ) : (
                <>
                  <div className="book-actions">
                    <input
                      type="search"
                      aria-label="Search records"
                      placeholder={
                        tab === "Stock register"
                          ? "Product, SKU or source"
                          : "Party, invoice or reference"
                      }
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                    {tab !== "Stock register" && (
                      <>
                        <select
                          aria-label="Entry type"
                          value={filter}
                          onChange={(e) => filterBy(e.target.value)}
                        >
                          <option value="all">All entries</option>
                          {Object.entries(names)
                            .filter(
                              ([k]) => tab !== "Dues" || ["web", "sale", "purchase"].includes(k),
                            )
                            .map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                        </select>
                        <Button variant="outline" onClick={download}>
                          <Download />
                          CSV
                        </Button>
                      </>
                    )}
                  </div>
                  {tab === "Stock register" ? (
                    <Stock key={range.join()} range={range} query={query} />
                  ) : (
                    <>
                      <div className="book-panel">
                        <div className="book-row">
                          <h2>{tab}</h2>
                          <small>{listing.length} entries</small>
                        </div>
                        {!listing.length && <p>No entries match this period or search.</p>}
                        {page.rows.map((b) => (
                          <button
                            className="book-record"
                            key={b.id}
                            disabled={busy}
                            onClick={() => view(b)}
                          >
                            <FileText />
                            <span>
                              <b>{b.party}</b>
                              <small>
                                {pretty(b.day)} · {b.number}
                                {b.reference ? " · " + b.reference : ""}
                              </small>
                            </span>
                            <span>
                              {names[b.kind]}
                              <small>{methods[b.method]}</small>
                            </span>
                            <strong>
                              {money(tab === "Dues" ? (balances.get(b.id) || 0) / 100 : b.total)}
                            </strong>
                          </button>
                        ))}
                        {page.controls}
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
