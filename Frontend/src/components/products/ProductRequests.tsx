import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  Inbox,
  PackageSearch,
  RefreshCw,
  Search,
  Send,
  ShoppingCart,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { addProduct } from "@/components/site/ProductActions";
import "./requests.css";

type Product = {
  id: string;
  name: string;
  sku: string;
  stock: number;
  status: string;
  selling_price: number;
  discount_price: number | null;
  expiry_date: string | null;
};
type Row = {
  id: string;
  item: string;
  quantity: number;
  details: string;
  photo: string | null;
  status: string;
  updated_at: string;
  created_at: string;
  reply: string;
  profiles: { clinic_name: string; full_name: string };
  products: Product | null;
};
const fields = "id,name,sku,stock,status,selling_price,discount_price,expiry_date";
const labels: Record<string, string> = {
  pending: "Requested",
  checking: "Checking stock",
  available: "Product found",
  unavailable: "Unavailable",
  closed: "Closed",
};
const bucket = () => supabase.storage.from("request-images");
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const price = (p: Product) =>
  Number(
    p.discount_price && p.discount_price > 0 && p.discount_price < p.selling_price
      ? p.discount_price
      : p.selling_price,
  );
const rupees = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR" });
async function jpeg(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 10485760)
    throw Error("Choose a JPG, PNG or WebP up to 10 MB.");
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b && b.size <= 2097152 ? resolve(b) : reject(Error("Try a smaller photo."))),
      "image/jpeg",
      0.82,
    ),
  );
}
function RequestForm({
  seed,
  uid,
  done,
  initialQty,
}: {
  initialQty: number;
  seed: string;
  uid: string;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, warn] = useState(""),
    [photo, setPhoto] = useState<File>();
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      className="rq-panel"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget),
          item = String(data.get("item")).trim();
        if (item.length < 2) {
          warn("Enter a product name or brand.");
          return;
        }
        setBusy(true);
        warn("");
        try {
          const id = crypto.randomUUID(),
            path = photo ? uid + "/" + id + ".jpg" : null;
          if (photo && path) {
            const { error } = await bucket().upload(path, await jpeg(photo));
            if (error) throw Error("Photo upload failed. Retry or remove the photo.");
          }
          const { error } = await supabase.from("product_requests").insert({
            id,
            item,
            quantity: Number(data.get("quantity")),
            details: String(data.get("details")).trim(),
            photo: path,
          });
          if (error) {
            if (path) await bucket().remove([path]);
            throw Error(
              error.code === "23505"
                ? "You already have an open request for this item."
                : "Could not send. Check your requests before retrying.",
            );
          }
          toast.success("Request sent to Darsh Dental Depot");
          done();
        } catch (err) {
          warn(err instanceof Error ? err.message : "Could not send request.");
          setBusy(false);
        }
      }}
    >
      <h2>What do you need?</h2>
      <p>We’ll notify you here when the shop replies. This won’t place an order.</p>
      <fieldset disabled={busy}>
        <div className="rq-pair">
          <label>
            Product or brand
            <input
              name="item"
              defaultValue={seed.slice(0, 160)}
              required
              maxLength={160}
              placeholder="e.g. GC Gold Label 2"
            />
          </label>
          <label>
            Quantity
            <input
              type="number"
              name="quantity"
              defaultValue={initialQty}
              min={1}
              max={1000}
              required
            />
          </label>
        </div>
        <label>
          Details (optional)
          <textarea
            name="details"
            maxLength={500}
            placeholder="Shade, pack size or preferred brand"
            rows={2}
          />
        </label>
        <input
          ref={input}
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            setPhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => (photo ? setPhoto(undefined) : input.current?.click())}
        >
          {photo ? (
            <>
              <X />
              Remove {photo.name}
            </>
          ) : (
            <>
              <Camera />
              Add product photo
            </>
          )}
        </button>
        <small>Product only. Leave out any patient details.</small>
        {error && <p role="alert">{error}</p>}
        <button className="rq-main" type="submit">
          <Send />
          {busy ? "Sending…" : "Send request"}
        </button>
      </fieldset>
    </form>
  );
}
function Photo({ path }: { path: string }) {
  const [url, set] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      {" "}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Requested product, open full photo" className="max-h-44 rounded-xl" />
    </a>
  ) : (
    <button
      onClick={async () => {
        const { data } = await bucket().download(path);
        if (data) set(URL.createObjectURL(data));
        else toast.error("Photo unavailable");
      }}
    >
      <Camera />
      View photo
    </button>
  );
}

function Match({ quantity, choose }: { quantity: number; choose: (p: Product) => void }) {
  const [term, search] = useState(""),
    [results, set] = useState<Product[]>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      const q = term.trim().replace(/[%_]/g, "");
      const { data, error } = await supabase
        .from("products")
        .select(fields)
        .eq("status", "active")
        .gte("stock", quantity)
        .or("expiry_date.is.null,expiry_date.gte." + today())
        .ilike("name", "%" + q + "%")
        .order("name")
        .limit(8);
      if (alive) {
        set(data || []);
        fail(!!error);
      }
    }, 220);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [term, quantity]);
  return (
    <div className="rq-match">
      <label>
        Find a stocked product
        <input
          type="search"
          value={term}
          onChange={(e) => {
            search(e.target.value);
            set(undefined);
          }}
          placeholder="Search by product name"
        />
      </label>
      {!results
        ? "Searching…"
        : failed
          ? "Search failed. Try again."
          : results.length
            ? results.map((p) => (
                <button key={p.id} onClick={() => choose(p)}>
                  <span>
                    {p.name}
                    <small>
                      {p.sku} · {p.stock} in stock · {rupees(price(p))}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))
            : "No matching items with enough stock."}
    </div>
  );
}

type Navigate = (tab: string) => void;
function Ticket({
  row: r,
  owner,
  refresh,
  go,
}: {
  row: Row;
  owner: boolean;
  refresh: () => void;
  go: Navigate;
}) {
  const [editing, edit] = useState(false),
    [note, write] = useState(r.reply),
    [status, pick] = useState(r.status === "pending" ? "checking" : r.status),
    [match, set] = useState(r.products),
    [busy, wait] = useState(false),
    [added, mark] = useState(false);
  const p = r.products;
  const valid =
    p &&
    p.status === "active" &&
    p.stock >= r.quantity &&
    (!p.expiry_date || p.expiry_date >= today());
  async function update() {
    if (busy) return;
    wait(true);
    const changes = owner
      ? { status, reply: note.trim(), product_id: status === "available" ? match?.id : null }
      : { status: "closed" };
    const { data, error } = await supabase
      .from("product_requests")
      .update(changes)
      .eq("id", r.id)
      .eq("updated_at", r.updated_at)
      .select("id");
    wait(false);
    if (error || !data?.length) {
      toast.error("Check current stock or refresh this request before retrying.");
      return;
    }
    toast.success(owner ? "Reply sent" : "Request closed");
    edit(false);
    refresh();
  }
  return (
    <article className="rq-panel">
      <div className="rq-bar">
        <span data-stage={r.status}>{labels[r.status]}</span>
        <small>
          {new Date(r.created_at).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </small>
      </div>
      {owner && <strong>{r.profiles?.clinic_name || r.profiles?.full_name}</strong>}
      <h2>
        {r.item} × {r.quantity}
      </h2>
      {r.details && <p>{r.details}</p>}
      {r.photo && <Photo path={r.photo} />}
      {r.reply && (
        <blockquote>
          <strong>Shop reply</strong>
          <p>{r.reply}</p>
        </blockquote>
      )}
      {r.status === "available" &&
        (valid && p ? (
          <div className="rq-offer">
            <strong>{p.name}</strong>
            <small>
              {p.sku} · {p.stock} available
            </small>
            <p>
              {rupees(price(p))} × {r.quantity} · <b>{rupees(price(p) * r.quantity)}</b>
            </p>
            {!owner &&
              (added ? (
                <button className="rq-main" onClick={() => go("cart")}>
                  <Check />
                  View cart
                </button>
              ) : (
                <button
                  disabled={busy}
                  className="rq-main"
                  onClick={async e => {
                    wait(true);
                    try {
                      if(!await addProduct(e.currentTarget,p.id,r.quantity,price(p))) return;
                      mark(true);
                      toast.success("Added to cart");
                    } catch {
                      toast.error(
                        "Price or availability changed, or cart limit reached. Check your cart and refresh.",
                      );
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  <ShoppingCart />
                  Add {r.quantity} to cart
                </button>
              ))}
          </div>
        ) : (
          <p>Stock has changed. Check availability with the shop.</p>
        ))}
      {r.status !== "closed" &&
        (editing ? (
          <fieldset disabled={busy}>
            {owner ? (
              <>
                <label>
                  Response
                  <select value={status} onChange={(e) => pick(e.target.value)}>
                    <option value="checking">Checking with supplier</option>
                    <option value="available">Offer a product</option>
                    <option value="unavailable">Unavailable</option>
                  </select>
                </label>
                {status === "available" &&
                  (match ? (
                    <button onClick={() => set(null)}>
                      {match.name} · {rupees(price(match))} <X />
                    </button>
                  ) : (
                    <Match quantity={r.quantity} choose={set} />
                  ))}
                <label>
                  Message to clinic
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={note}
                    onChange={(e) => write(e.target.value)}
                    placeholder="Expected arrival or alternative pack size"
                  />
                </label>
              </>
            ) : (
              <p>Close this request? Any items already in your cart will stay there.</p>
            )}
            <div className="rq-bar">
              <button onClick={() => edit(false)}>Cancel</button>
              <button
                className="rq-main"
                disabled={owner && status === "available" && !match}
                onClick={update}
              >
                {owner ? "Send reply" : "Confirm close"}
              </button>
            </div>
          </fieldset>
        ) : (
          <button className={owner ? "rq-main" : ""} onClick={() => edit(true)}>
            {owner ? (r.status === "pending" ? "Respond" : "Update reply") : "Close request"}
          </button>
        ))}
    </article>
  );
}
export function Requests({
  owner = false,
  uid,
  seed,
  initialQty = 1,
  go,
}: {
  owner?: boolean;
  uid: string;
  seed?: string;
  initialQty?: number;
  go: Navigate;
}) {
  const [form, open] = useState(!owner && seed !== undefined),
    [rows, set] = useState<Row[]>([]),
    [filter, choose] = useState("all"),
    [limit, more] = useState(12),
    [busy, wait] = useState(true),
    [error, fail] = useState(false),
    [extra, next] = useState(false),
    [version, bump] = useState(0);
  const refresh = useCallback(() => bump((v) => v + 1), []);
  useEffect(() => {
    let alive = true;
    async function load() {
      let q = supabase
        .from("product_requests")
        .select(`*,profiles(clinic_name,full_name),products(${fields})`)
        .order("updated_at", { ascending: false })
        .order("id")
        .limit(limit + 1);
      if (filter !== "all") q = q.eq("status", filter);
      const { data, error } = await q;
      if (!alive) return;
      wait(false);
      fail(!!error);
      if (!error) {
        set(data.slice(0, limit) as unknown as Row[]);
        next(data.length > limit);
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, [version, filter, limit]);
  return (
    <div className="rq">
      <div className="rq-bar">
        <button onClick={() => go(owner ? "products" : "browse")}>
          <ArrowLeft />
          Products
        </button>
        {!owner && (
          <button className="rq-main" onClick={() => open(!form)}>
            {form ? "View requests" : "New request"}
          </button>
        )}
      </div>
      <div className="rq-title">
        <PackageSearch />
        <div>
          <h1>{owner ? "Clinic requests" : "Product requests"}</h1>
          <p>
            {owner
              ? "Check what clinics need and offer items from your stock."
              : "Ask the shop to find a product for your clinic."}
          </p>
        </div>
      </div>
      {form ? (
        <RequestForm
          uid={uid}
          seed={seed ?? ""}
          initialQty={initialQty}
          done={() => {
            open(false);
            choose("all");
            refresh();
          }}
        />
      ) : (
        <>
          <div className="rq-bar">
            <select
              aria-label="Filter requests"
              value={filter}
              onChange={(e) => {
                choose(e.target.value);
                more(12);
                wait(true);
              }}
            >
              <option value="all">All requests</option>
              {Object.entries(labels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <button onClick={refresh}>
              <RefreshCw />
              Refresh
            </button>
          </div>
          {busy ? (
            <p>Loading requests…</p>
          ) : error ? (
            <p role="alert">Couldn’t load requests. Tap Refresh to retry.</p>
          ) : !rows.length ? (
            <div className="rq-panel rq-empty">
              <Inbox />
              <h2>No requests here</h2>
              {!owner && <button onClick={() => open(true)}>Request a product</button>}
            </div>
          ) : (
            <div className="rq-grid">
              {rows.map((r) => (
                <Ticket key={r.id + r.updated_at} row={r} owner={owner} refresh={refresh} go={go} />
              ))}
            </div>
          )}
          {extra && !error && <button onClick={() => more(limit + 12)}>Load more</button>}
        </>
      )}
    </div>
  );
}
