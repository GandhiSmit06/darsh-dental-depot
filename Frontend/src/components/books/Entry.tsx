import { useEffect, useState, useRef, type FormEvent } from "react";
import { ArrowLeft, Check, Plus, Trash2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getGoods,
  ist,
  methods,
  money,
  names,
  post,
  quote,
  type Bill,
  type Kind,
  type Method,
  type Product,
} from "@/lib/books";
export type Draft = { kind: Kind; parent?: Bill; due?: number };
type Row = { p: Product; qty: string; rate: string };
export default function Entry({
  draft,
  rows,
  done,
  close,
}: {
  draft: Draft;
  rows: Bill[];
  done: (v: Bill) => void;
  close: () => void;
}) {
  const { kind, parent, due } = draft;
  const trade = kind === "sale" || kind === "purchase",
    purchase = kind === "purchase",
    transfer = kind === "deposit" || kind === "withdrawal",
    back = kind.endsWith("_return");
  const [id] = useState(() => crypto.randomUUID());
  const [goods, setGoods] = useState<Product[]>(),
    [lines, setLines] = useState<Row[]>([]),
    [q, search] = useState("");
  const [day, date] = useState(ist()),
    [party, setParty] = useState(parent?.party || (transfer ? names[kind] : "")),
    [reference, ref] = useState(""),
    [address, addr] = useState(""),
    [gstin, gst] = useState(""),
    [amount, amt] = useState(String(due ?? "")),
    [note, notes] = useState("");
  const [method, pay] = useState<Method>(back && parent ? parent.method : "cash");
  const [review, setReview] = useState(false),
    [busy, saving] = useState(false),
    [error, warn] = useState("");
  const pending = useRef(false);
  useEffect(() => {
    if (trade)
      void getGoods()
        .then(setGoods)
        .catch(() => warn("Couldn’t load products. Reopen this bill to retry."));
  }, [trade]);
  const previous = rows.filter((b) => b.kind === kind);
  const picks = goods
    ?.filter((p) => [p.name, p.sku].join(" ").toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 7);
  function add(p: Product) {
    if (
      !purchase &&
      (!p.stock || p.status !== "active" || !p.hsn_code || (p.expiry_date && p.expiry_date < ist()))
    ) {
      warn("Check availability, HSN and expiry in Products.");
      return;
    }
    if (lines.some((l) => l.p.id === p.id)) {
      warn("Already added. Change the quantity below.");
      return;
    }
    setLines([
      ...lines,
      {
        p,
        qty: "1",
        rate: purchase
          ? ""
          : String(
              p.discount_price && p.discount_price < p.selling_price
                ? p.discount_price
                : p.selling_price,
            ),
      },
    ]);
    search("");
    warn("");
  }
  const parts = lines.map((l) =>
    quote(Number(l.rate), Number(l.qty), l.p.gst_percentage, purchase),
  );
  const gross = trade
    ? parts.reduce((n, l) => n + Math.round(l.gross * 100), 0) / 100
    : back
      ? parent!.total
      : Number(amount);
  const net = parts.reduce((n, l) => n + Math.round(l.net * 100), 0) / 100;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    warn("");
    if (trade && !lines.length) {
      warn("Add a product first.");
      return;
    }
    if (!review) {
      setReview(true);
      return;
    }
    pending.current = true;
    saving(true);
    try {
      const result = await post({
        id,
        kind,
        parent: parent?.id,
        day,
        party,
        address,
        reference,
        gstin,
        note,
        method,
        amount: back ? undefined : Number(amount),
        expected: gross,
        expectedNet: net,
        lines: lines.map((l) => ({
          productId: l.p.id,
          quantity: Number(l.qty),
          rate: Number(l.rate),
        })),
      });
      done(result);
    } catch (e) {
      warn(
        e instanceof Error
          ? e.message
          : "Couldn’t confirm the save. Check your day book before retrying.",
      );
    } finally {
      pending.current = false;
      saving(false);
    }
  }
  return (
    <form onSubmit={submit} className="book-entry book-panel">
      <div className="book-row">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            if (review) setReview(false);
            else if ((!lines.length && !amount && !party) || confirm("Discard this unsaved entry?"))
              close();
          }}
        >
          <ArrowLeft />
          {review ? "Edit" : "Books"}
        </Button>
        <h2>
          {review ? "Review · " : ""}
          {names[kind]}
        </h2>
      </div>
      {parent && (
        <p>
          {parent.party} · {parent.number} · {money(parent.total)}
        </p>
      )}
      {back && (
        <p>
          This returns the entire bill, reverses the stock movement and{" "}
          {parent?.method === "credit"
            ? "closes the unpaid balance."
            : "records a refund by the original method. Confirm the money has changed hands."}
        </p>
      )}
      <fieldset disabled={review || busy} className="book-fields">
        <label>
          Date
          <input
            type="date"
            required
            min={parent?.day || "2000-04-01"}
            max={ist()}
            value={day}
            onChange={(e) => date(e.target.value)}
          />
        </label>
        {!transfer && !back && (
          <label>
            Payment method
            <select value={method} onChange={(e) => pay(e.target.value as Method)}>
              {Object.entries(methods)
                .filter(([k]) => trade || k !== "credit")
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          </label>
        )}
        {!parent && !transfer && (
          <label>
            {purchase ? "Supplier" : trade ? "Doctor or clinic" : "Name or category"}
            <input
              required
              maxLength={150}
              list="parties"
              placeholder={
                kind === "expense" ? "Rent, salary, electricity…" : "Type or choose a name"
              }
              value={party}
              onChange={(e) => {
                const name = e.target.value;
                setParty(name);
                const prev = previous.find((b) => b.party === name);
                if (trade) {
                  addr(prev?.address || "");
                  gst(prev?.gstin || "");
                }
              }}
            />
            <datalist id="parties">
              {[...new Set(previous.map((b) => b.party))].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </datalist>
          </label>
        )}
        {!back && (
          <label>
            {purchase ? "Supplier bill number" : "Reference (optional)"}
            <input
              required={purchase}
              maxLength={90}
              value={reference}
              onChange={(e) => ref(e.target.value)}
            />
          </label>
        )}
        {trade ? (
          <>
            <label>
              {purchase ? "Supplier address" : "Clinic address with city and PIN"}
              <input
                required={!purchase}
                maxLength={500}
                value={address}
                onChange={(e) => addr(e.target.value)}
              />
            </label>
            <label>
              Gujarat GSTIN (if registered)
              <input
                maxLength={15}
                value={gstin}
                onChange={(e) => gst(e.target.value.toUpperCase())}
              />
            </label>
          </>
        ) : (
          !back && (
            <label>
              Amount (₹)
              <input
                type="number"
                required
                min=".01"
                max={due || 999999999}
                step=".01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => amt(e.target.value)}
              />
            </label>
          )
        )}
        <label>
          Note (optional)
          <input maxLength={500} value={note} onChange={(e) => notes(e.target.value)} />
        </label>
      </fieldset>
      {trade && (
        <>
          {!review && (
            <div className="book-picker">
              <label>
                <Search size={16} /> Add products
                <input
                  type="search"
                  placeholder={goods ? "Search name or SKU…" : "Loading catalogue…"}
                  value={q}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (picks?.length === 1) add(picks[0]);
                    }
                  }}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {(q || !lines.length) &&
                picks?.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={
                      !purchase &&
                      (!p.stock ||
                        p.status !== "active" ||
                        !p.hsn_code ||
                        (!!p.expiry_date && p.expiry_date < ist()))
                    }
                    onClick={() => add(p)}
                  >
                    <span>
                      {p.name}
                      <small>
                        {p.sku} · {p.stock} available · GST {p.gst_percentage}%{" "}
                        {!p.hsn_code && " · Missing HSN"}
                      </small>
                    </span>
                    <Plus size={17} />
                  </button>
                ))}
              {q && !picks?.length && goods && (
                <small>No match. Add new items in Products first.</small>
              )}
            </div>
          )}
          <p>
            {purchase
              ? "Enter supplier rates before GST. Stock increases when you post."
              : "Selling prices include GST. Posting reduces available stock."}
          </p>
          {lines.map((l, i) => (
            <fieldset key={l.p.id} disabled={review || busy} className="book-line">
              <div>
                <strong>{l.p.name}</strong>
                <small>
                  {l.p.sku} · {l.p.gst_percentage}% GST
                </small>
              </div>
              <label>
                Quantity
                <input
                  required
                  inputMode="numeric"
                  type="number"
                  min={1}
                  max={purchase ? 1000000 : l.p.stock}
                  value={l.qty}
                  onChange={(e) =>
                    setLines(lines.map((x) => (x === l ? { ...x, qty: e.target.value } : x)))
                  }
                />
              </label>
              <label>
                {purchase ? "Before GST" : "Incl. GST"} (₹)
                <input
                  type="number"
                  required
                  min=".01"
                  step=".01"
                  inputMode="decimal"
                  value={l.rate}
                  onChange={(e) =>
                    setLines(lines.map((x) => (x === l ? { ...x, rate: e.target.value } : x)))
                  }
                />
              </label>
              <strong>{money(parts[i].gross)}</strong>
              {!review && (
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={"Remove " + l.p.name}
                  onClick={() => setLines(lines.filter((x) => x !== l))}
                >
                  <Trash2 />
                </Button>
              )}
            </fieldset>
          ))}
        </>
      )}
      <div className="book-total">
        <span>
          {trade ? "Taxable " + money(net) + " · GST " + money(gross - net) : names[kind]} ·{" "}
          {methods[method]}
        </span>
        <strong>{money(gross)}</strong>
      </div>
      {error && <p role="alert">{error}</p>}
      {review && <p>Check the date, party and amount. This creates a permanent entry.</p>}
      <Button type="submit" disabled={busy}>
        {review && <Check />}
        {busy ? "Saving…" : review ? "Confirm & post" : "Review entry"}
      </Button>
    </form>
  );
}
