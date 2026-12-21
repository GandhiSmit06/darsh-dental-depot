import { useState } from "react";
import { ist, exportCsv, demandHistory } from "@/lib/billing/books";
import type { ShopInventoryItem } from "@/lib/api";
import { Label } from "./BarcodeScanner";
export function StockPlan({ items }: { items: ShopInventoryItem[] }) {
  const [history, set] = useState<Awaited<ReturnType<typeof demandHistory>>>(),
    [error, warn] = useState(false),
    [busy, load] = useState(false);
  const [q, search] = useState(""),
    [days, change] = useState(14),
    [lead, wait] = useState(3);
  const today = Date.parse(ist());
  const rows = items
    .filter((p) => p.status !== "Training")
    .map((p) => {
      const life = p.expiry
        ? Math.round((Date.parse(p.expiry.slice(0, 10)) - today) / 86400000)
        : Infinity;
      const sold = Math.max(0, history?.demand.get(p._id) || 0);
      const left = sold ? Math.floor((p.stock * 30) / sold) : null;
      const buy = Math.max(0, Math.ceil(((lead + days) * sold) / 30) - (life < 0 ? 0 : p.stock));
      return { ...p, life, sold, left, buy };
    })
    .sort((a, b) => a.life - b.life || b.buy - a.buy);
  const visible = rows.filter((p) =>
    [p.sku, p.batch, p.productName].join(" ").toLowerCase().includes(q.trim().toLowerCase()),
  );
  async function refresh() {
    load(true);
    warn(false);
    try {
      set(await demandHistory());
    } catch {
      warn(true);
    } finally {
      load(false);
    }
  }
  return (
    <details
      className="desk desk-box"
      onToggle={(e) => {
        if (e.currentTarget.open && !history && !busy) void refresh();
      }}
    >
      <summary>
        Batch planner · {rows.filter((p) => p.life < 0 && p.stock > 0).length} expired ·{" "}
        {rows.filter((p) => p.life >= 0 && p.life <= 90 && p.stock > 0).length} expiring within 90
        days
      </summary>
      <p>
        Use a separate SKU for each batch. Earliest expiry first. Estimates use 30 days of delivered
        web orders by order date and net counter sales. Check stock and outstanding purchases before
        ordering.
      </p>
      <div className="line my-3">
        <input
          placeholder="Product, batch or SKU"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <label>
          Supply days{" "}
          <input
            className="w-20"
            type="number"
            min="1"
            max="180"
            value={days}
            onChange={(e) => change(Math.min(180, Math.max(1, Math.trunc(+e.target.value))))}
          />
        </label>
        <label>
          Lead days{" "}
          <input
            className="w-20"
            type="number"
            min="0"
            max="90"
            value={lead}
            onChange={(e) => wait(Math.min(90, Math.max(0, Math.trunc(+e.target.value))))}
          />
        </label>
        <button disabled={busy} onClick={refresh}>
          {busy ? "Reading history…" : "Refresh"}
        </button>
        <button
          disabled={!history || error || busy}
          onClick={() =>
            exportCsv("purchase-draft", [
              ["SKU", "Product", "Batch", "Available", "Net units sold", "Suggested purchase"],
              ...visible
                .filter((p) => p.buy)
                .map((p) => [p.sku, p.productName, p.batch || "", p.stock, p.sold, p.buy]),
            ])
          }
        >
          Export purchase draft
        </button>
      </div>
      {error && <p role="alert">Sales history unavailable. Retry before ordering.</p>}
      <div className="scroll">
        {visible.map((p) => (
          <details className="item" key={p._id}>
            <summary>
              {p.productName} · {p.batch || p.sku} · {p.stock} left
              <small className="block">
                {!p.expiry
                  ? "Expiry unknown"
                  : p.life < 0
                    ? "Expired · blocked"
                    : (p.life <= 30
                        ? "Urgent"
                        : p.life <= 60
                          ? "Watch"
                          : p.life <= 90
                            ? "Approaching expiry"
                            : "Healthy") +
                      " · " +
                      p.expiry}
                {history &&
                  !error &&
                  " · " +
                    p.sold +
                    " sold · " +
                    (p.left === null ? "No demand estimate" : p.left + " days left · Buy " + p.buy)}
              </small>
            </summary>
            <Label sku={p.sku} name={p.productName} />
            {history?.suppliers.get(p._id)?.map((s, i) => (
              <p key={i}>{s} · before tax</p>
            ))}
          </details>
        ))}
      </div>
    </details>
  );
}
