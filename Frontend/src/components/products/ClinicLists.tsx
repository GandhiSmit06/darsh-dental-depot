import { useState } from "react";
import { doctorApi, type ProductResponse } from "@/lib/api";
import { money, ist } from "@/lib/billing/books";
import { ReadList } from "./ReadProductList";
import { useAuth } from "@/lib/auth-context";
import { toast } from "sonner";
type List = {
  name: string;
  items: Record<string, number>;
  remind: string;
  prices: Record<string, number>;
};
export function contactShop(text: string) {
  window.dispatchEvent(new CustomEvent("depot-compose", { detail: text.slice(0, 2000) }));
}
export function Lists({ products }: { products: ProductResponse[] }) {
  const { user } = useAuth();
  const key = "supplies." + user?._id;
  const [saved, save] = useState<List[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  const [name, title] = useState("Monthly supplies"),
    [items, set] = useState<Record<string, number>>({}),
    [busy, wait] = useState(false),
    [term, search] = useState(""),
    [remind, date] = useState("");
  const goods = products.filter((p) => !p.sample);
  const selected = goods.filter((p) => items[p._id] !== undefined);
  const price = (p: ProductResponse) => p.price ?? p.sellingPrice;
  const due = saved.filter((l) => l.remind && l.remind <= ist());
  const drops = goods.filter((p) => saved.some((l) => l.prices[p._id] > price(p)));
  const missing = Object.keys(items).length - selected.length;
  function persist(next: List[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      save(next);
      toast.success("Lists updated on this device");
    } catch {
      toast.error("Device storage unavailable");
    }
  }
  async function cart() {
    wait(true);
    const failed: Record<string, number> = {};
    for (const p of selected) {
      try {
        await doctorApi.addToCart(p._id, items[p._id]);
      } catch {
        failed[p._id] = items[p._id];
      }
    }
    set(failed);
    wait(false);
    if (Object.keys(failed).length)
      toast.error("Items left in the draft could not be added. Check stock and cart quantities.");
    else toast.success("Added to cart. Review before checkout.");
  }
  function request(label: string) {
    contactShop(
      [label, ...selected.map((p) => items[p._id] + " × " + p.name + " (" + p.sku + ")")].join(
        "\n",
      ),
    );
  }
  return (
    <details className="desk desk-box">
      <summary>
        Clinic lists & comparison · {saved.length} saved {due.length > 0 && " · Restock reminder"}{" "}
        {drops.length > 0 && " · Price drop"}
      </summary>
      <p>
        Saved on this device for this account. Only real shop products are included. Opening a list
        replaces this draft.
      </p>
      {drops.map((p) => (
        <p key={p._id}>
          Price down · {p.name} · {money(price(p))}
        </p>
      ))}
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        {saved.map((l) => (
          <div className="line item" key={l.name}>
            <button
              onClick={() => {
                title(l.name);
                set(l.items);
                date(l.remind);
              }}
            >
              {l.name} {due.includes(l) ? " · Restock due" : ""}
            </button>
            <button
              onClick={() => {
                if (confirm("Delete this saved list?")) persist(saved.filter((s) => s !== l));
              }}
            >
              Delete
            </button>
          </div>
        ))}
        <ReadList
          goods={goods.map((p) => ({ id: p._id, name: p.name, sku: p.sku }))}
          apply={(sheet) => {
            const next = { ...items };
            for (const i of sheet.items) {
              const qty = Number(i.qty);
              next[i.id] = (next[i.id] || 0) + (Number.isInteger(qty) && qty > 0 ? qty : 0);
            }
            set(next);
          }}
        />
        <div className="line">
          <input
            placeholder="Find shop products"
            aria-label="Find shop products"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
          <button onClick={() => contactShop("Product request — " + term)}>Request product</button>
        </div>
        <div className="line">
          {goods
            .filter(
              (p) =>
                !Object.hasOwn(items, p._id) &&
                [p.name, p.sku, p.brand].join(" ").toLowerCase().includes(term.toLowerCase()),
            )
            .slice(0, 5)
            .map((p) => (
              <button key={p._id} onClick={() => set({ ...items, [p._id]: 1 })}>
                + {p.name}
              </button>
            ))}
        </div>
        {missing > 0 && <p role="alert">{missing} item(s) unavailable in the current catalogue.</p>}
        {selected.map((p) => (
          <div className="line item" key={p._id}>
            <span>
              {p.name}
              <small>
                {p.brand} · {p.unit} · {money(price(p))} · Stock {p.stock}
              </small>
              <small>{p.description?.slice(0, 150)}</small>
            </span>
            <input
              aria-label={"Quantity of " + p.name}
              type="number"
              min="1"
              max="1000"
              className="w-20"
              value={items[p._id] || ""}
              onChange={(e) => set({ ...items, [p._id]: Number(e.target.value) })}
            />
            <button
              onClick={() => {
                const copy = { ...items };
                delete copy[p._id];
                set(copy);
              }}
            >
              Remove
            </button>
          </div>
        ))}
        {selected.length > 0 && (
          <>
            <strong>
              Estimate · {money(selected.reduce((n, p) => n + items[p._id] * price(p), 0))}
            </strong>
            <div className="line">
              <input
                aria-label="List name"
                maxLength={60}
                value={name}
                onChange={(e) => title(e.target.value)}
              />
              <label>
                Remind me{" "}
                <input type="date" value={remind} onChange={(e) => date(e.target.value)} />
              </label>
            </div>
            <div className="line">
              <button
                disabled={!name.trim()}
                onClick={() => {
                  if (saved.some((l) => l.name === name) && !confirm("Replace this saved list?"))
                    return;
                  persist([
                    ...saved.filter((l) => l.name !== name),
                    {
                      name,
                      items,
                      remind,
                      prices: Object.fromEntries(selected.map((p) => [p._id, price(p)])),
                    },
                  ]);
                }}
              >
                Save list
              </button>
              <button onClick={() => request("Please send a quotation for these items")}>
                Ask for quote
              </button>
              <button
                className="hot"
                disabled={selected.some(
                  (p) => !Number.isInteger(items[p._id]) || items[p._id] < 1 || items[p._id] > 1000,
                )}
                onClick={cart}
              >
                {busy ? "Adding…" : "Add to cart"}
              </button>
            </div>
          </>
        )}
      </fieldset>
    </details>
  );
}
