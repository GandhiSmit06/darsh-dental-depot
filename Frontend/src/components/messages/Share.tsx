import { Star, Search, Package, Zap, ChevronDown } from "lucide-react";
import { useState } from "react";
import { addProduct } from "@/components/site/ProductActions";
import { productsApi, type ProductResponse } from "@/lib/api";
import { money } from "@/lib/billing/books";
import { toast } from "sonner";

export function Shared({ body, doctor }: { body: string; doctor: boolean }) {
  const id = body.match(/^Depot product · ([a-f0-9-]{36})\n/)?.[1];
  const [item, set] = useState<ProductResponse>(),
    [busy, wait] = useState(false);
  if (!id) return <>{body}</>;
  return (
    <div>
      {item ? (
        <>
          <strong>{item.name}</strong>
          <div>
            {money(item.price ?? item.sellingPrice)} · {item.stock} available
          </div>
          {doctor && (
            <button
              disabled={busy || item.stock < 1}
              onClick={async e => {
                wait(true);
                try {
                  if(!await addProduct(e.currentTarget,id)) return;
                  toast.success("Added to cart");
                } catch {
                  toast.error("Check current stock and cart");
                } finally {
                  wait(false);
                }
              }}
            >
              Add one to cart
            </button>
          )}
        </>
      ) : (
        <>
          {body.slice(body.indexOf("\n") + 1)}
          <button
            disabled={busy}
            onClick={async () => {
              wait(true);
              try {
                set((await productsApi.getProductById(id)).data);
              } catch {
                toast.error("Product unavailable");
              } finally {
                wait(false);
              }
            }}
          >
            Check current price
          </button>
        </>
      )}
    </div>
  );
}
export function Share({
  starred,
  toggle,
  write,
  doctor,
  find,
  query,
}: {
  starred: boolean;
  toggle: () => void;
  write: (s: string) => void;
  doctor: boolean;
  find: (v: string) => void;
  query: string;
}) {
  const [goods, set] = useState<ProductResponse[]>(),
    [term, search] = useState("");
  return (
    <details
      className="dm-extras"
      onToggle={(e) => {
        if (!e.currentTarget.open) find("");
      }}
    >
      <summary>
        <Search /> Search <Package /> Products <Zap /> Quick replies <ChevronDown />
      </summary>
      <button
        aria-pressed={starred}
        onClick={(e) => {
          toggle();
          e.currentTarget.closest("details")!.open = false;
        }}
      >
        <Star />
        {starred ? "Show all messages" : "Starred messages"}
      </button>
      <input
        type="search"
        aria-label="Search loaded messages"
        placeholder="Search loaded messages"
        value={query}
        onChange={(e) => find(e.target.value)}
      />
      <div>
        {(doctor
          ? ["Please check stock", "Can you share a quote?", "Thank you!"]
          : [
              "I’ll check availability.",
              "Please confirm the quantity.",
              "Quotation for your review — ",
            ]
        ).map((t) => (
          <button key={t} onClick={() => write(t)}>
            {t}
          </button>
        ))}
      </div>
      {!goods ? (
        <button
          onClick={async () => {
            try {
              set((await productsApi.getProducts()).data.filter((p) => !p.sample));
            } catch {
              toast.error("Catalogue unavailable");
            }
          }}
        >
          Choose shop product
        </button>
      ) : (
        <>
          <input
            placeholder="Product or SKU"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
          {goods
            .filter((p) => (p.name + " " + p.sku).toLowerCase().includes(term.toLowerCase()))
            .slice(0, 6)
            .map((p) => (
              <button key={p._id} onClick={() => write("Depot product · " + p._id + "\n" + p.name)}>
                {p.name}
              </button>
            ))}
        </>
      )}
    </details>
  );
}
