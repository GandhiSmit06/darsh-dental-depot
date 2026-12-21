import { useRef, useState } from "react";
import { ShoppingCart, Check, ChevronRight, Minus, Plus, Trash2 } from "lucide-react";
import { confirmDraftCart } from "@/lib/api";
import { money } from "@/lib/billing/books";
import type { Line, Pick } from "@/lib/darsh-ai/tools";

export type Go = (tab: string, seed?: string, lines?: Line[], qty?: number) => void;
export function Draft({
  groups,
  uid,
  go,
  owner,
  kind,
  index,
}: {
  groups: Pick[];
  uid: string;
  go: Go;
  owner: boolean;
  kind: string;
  index: number;
}) {
  const [choice, select] = useState(() =>
    groups.map((g) =>
      g.uncertain || g.checkCount || g.quantity > 10
        ? -1
        : g.options.length === 1
          ? 0
          : index && g.options[index - 1]
            ? index - 1
            : -1,
    ),
  );
  const [quantity, set] = useState(() => groups.map((g) => g.quantity)),
    [busy, wait] = useState(false),
    [saved, mark] = useState(false),
    [error, warn] = useState("");
  const lock = useRef(false);
  const purchase = kind === "purchase",
    lines: Line[] = [];
  for (const [i, g] of groups.entries()) {
    const p = g.options[choice[i]];
    if (!p || !quantity[i]) continue;
    const existing = lines.find((l) => l.id === p._id);
    if (existing) existing.quantity += quantity[i];
    else
      lines.push({
        id: p._id,
        name: p.name,
        price: p.price ?? p.sellingPrice,
        quantity: quantity[i],
      });
  }
  const blocked = lines.some(
    (l) =>
      l.quantity > 1000 ||
      (!purchase &&
        groups.flatMap((g) => g.options).find((p) => p._id === l.id)!.stock < l.quantity),
  );
  async function confirm() {
    if (lock.current || !lines.length || blocked) return;
    if (owner) {
      go(purchase ? "purchase" : "sale", undefined, lines);
      return;
    }
    lock.current = true;
    wait(true);
    warn("");
    try {
      await confirmDraftCart(uid, lines);
      mark(true);
    } catch {
      lock.current = false;
      warn("Check price, quantity and current cart. Nothing was added.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="da-draft">
      {groups.map(
        (g, i) =>
          quantity[i] > 0 && (
            <fieldset key={i} disabled={busy || saved}>
              <legend>
                {g.term || "Matches"} × {quantity[i]}
                {g.uncertain ? " · check shade" : ""}
                {g.checkCount ? " · verify quantity" : ""}
              </legend>
              {g.options.map((p, j) => (
                <button
                  className="da-product"
                  key={p._id}
                  aria-pressed={choice[i] === j}
                  onClick={() =>
                    select((old) => old.map((v, n) => (n === i ? (v === j ? -1 : j) : v)))
                  }
                >
                  {p.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} width="50" height="50" loading="lazy" alt="" />
                  )}
                  <span>
                    {p.name}
                    <small>
                      {money(p.price ?? p.sellingPrice)} incl. GST · {p.stock} available
                    </small>
                  </span>
                  {choice[i] === j ? <Check /> : <ChevronRight />}
                </button>
              ))}
              {(!g.options.length ||
                g.uncertain ||
                !g.options.some((p) => p.stock >= quantity[i])) && (
                <button
                  onClick={() =>
                    go(owner ? "newProduct" : "request-new", g.term, undefined, quantity[i])
                  }
                >
                  {owner ? "Open new product form" : "Request from shop"}
                  <ChevronRight />
                </button>
              )}
              {!!g.options.length && (
                <div className="da-step">
                  <button
                    aria-label="Fewer"
                    disabled={quantity[i] <= 1}
                    onClick={() => set((q) => q.map((v, n) => (n === i ? v - 1 : v)))}
                  >
                    <Minus />
                  </button>
                  <input
                    aria-label={"Quantity for " + g.term}
                    key={quantity[i]}
                    defaultValue={quantity[i]}
                    type="number"
                    min={1}
                    max={1000}
                    onBlur={(e) => {
                      const value = e.currentTarget.valueAsNumber;
                      if (Number.isInteger(value) && value >= 1 && value <= 1000)
                        set((q) => q.map((v, n) => (n === i ? value : v)));
                      else e.currentTarget.value = String(quantity[i]);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                  <button
                    aria-label="More"
                    disabled={quantity[i] >= 1000}
                    onClick={() => set((q) => q.map((v, n) => (n === i ? v + 1 : v)))}
                  >
                    <Plus />
                  </button>
                  <button
                    aria-label="Remove from draft"
                    onClick={() => set((q) => q.map((v, n) => (n === i ? 0 : v)))}
                  >
                    <Trash2 />
                  </button>
                </div>
              )}
            </fieldset>
          ),
      )}
      {saved ? (
        <button onClick={() => go("cart")}>
          <Check />
          Added · View cart
        </button>
      ) : lines.length ? (
        <>
          <small>
            Selected · {lines.length}{" "}
            {purchase
              ? " · Enter purchase rates on bill"
              : " · " + money(lines.reduce((s, l) => s + l.price * l.quantity, 0))}
          </small>
          {blocked ? (
            <p>Check quantity and stock before continuing.</p>
          ) : (
            <button disabled={busy} className="da-primary" onClick={confirm}>
              <ShoppingCart />
              {owner
                ? purchase
                  ? "Review purchase bill"
                  : "Review sales bill"
                : "Confirm add to cart"}
            </button>
          )}
        </>
      ) : (
        <small>Select a match to prepare a draft.</small>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
