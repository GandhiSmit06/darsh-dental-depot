import { Handoff } from "../billing/ClinicTermsAndHandoff";
import { Settlement } from "./Settlement";
import { deliveryLabel } from "@/lib/delivery/delivery-payment";
import type { ReactNode } from "react";
import { Boxes, Package, Truck, CheckCircle2, Ban, Clock3, ChevronDown } from "lucide-react";
import type { DoctorOrderHistoryItem, ShopOrder, ShopInventoryItem } from "@/lib/api";
import { Tracking } from "./Tracking";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const stages = ["pending", "processing", "shipped", "delivered"];
const labels = ["Placed", "Packing", "On the way", "Delivered"];
function Photo({ src }: { src?: string }) {
  return (
    <div className="goods-photo">
      {src ? (
        <img
          loading="lazy"
          decoding="async"
          src={src}
          alt=""
          onError={(e) => {
            e.currentTarget.onerror = null;
            if (!e.currentTarget.src.endsWith("logo-mark-64.png"))
              e.currentTarget.src = "/site/assets/img/brand/logo-mark-64.png";
          }}
        />
      ) : (
        <Package size={25} />
      )}
    </div>
  );
}
export function DispatchCard({
  order: o,
  refresh,
  manage = false,
  autoOpen = false,
  children,
}: {
  refresh?: () => void;
  manage?: boolean;
  autoOpen?: boolean;
  order: DoctorOrderHistoryItem | ShopOrder;
  children: ReactNode;
}) {
  const staff = manage && "_id" in o;
  const id = "_id" in o ? o._id : o.id;
  const step = stages.indexOf(o.status);
  const Icon = [Clock3, Boxes, Truck, CheckCircle2][step] || Ban;
  const items = o.items || [],
    first = items[0];
  return (
    <article className="dispatch-card" data-state={o.status}>
      <header>
        <span className="waybill">
          <Icon size={17} />
          {labels[step] || "Cancelled"}
        </span>
        <span>{o.date}</span>
      </header>
      <section>
        <div className="dispatch-main">
          <Photo src={first?.image} />
          <div>
            <small>{o.orderId}</small>
            <h2>{staff ? o.clinicName || o.customerName : first?.name || "Clinic order"}</h2>
            {staff && (
              <p>
                {o.clinicName && o.customerName}
                {o.contactPhone && (
                  <>
                    {" "}
                    · <a href={"tel:" + o.contactPhone}>{o.contactPhone}</a>
                  </>
                )}
              </p>
            )}
            <p>
              {o.itemCount} {o.itemCount === 1 ? "item" : "items"}
              {staff && first ? " · " + first.name : ""}
              {items.length > 1 ? " + " + (items.length - 1) + " more" : ""}
            </p>
          </div>
        </div>
        {step >= 0 && (
          <div className="delivery-path" aria-label={labels[step]}>
            {labels.map((text, i) => (
              <span key={text} data-on={i <= step} aria-current={i === step ? "step" : undefined}>
                {text}
              </span>
            ))}
          </div>
        )}
        {items.length > 0 && (
          <details>
            <summary>
              Package details <ChevronDown size={15} />
            </summary>
            {items.map((item, i) => (
              <div key={i} className="goods-line">
                <Photo src={item.image} />
                <span>{item.name}</span>
                <strong>× {item.quantity}</strong>
              </div>
            ))}
            {o.shippingAddress?.street && (
              <p>
                {[o.shippingAddress.street, o.shippingAddress.city, o.shippingAddress.pincode]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
          </details>
        )}
        {staff && o.notes && (
          <p className="rounded-xl bg-muted p-3 text-sm break-words">{o.notes}</p>
        )}
        <div className="dispatch-pay">
          <strong>{currency.format(o.total)}</strong>
          <span>
            {o.paymentMethod === "cod"
              ? deliveryLabel(o)
              : o.paymentMethod === "razorpay"
                ? "Razorpay"
                : o.paymentMethod}{" "}
            ·{" "}
            <b>
              {o.paymentStatus === "paid"
                ? "Paid"
                : o.status === "cancelled"
                  ? "Cancelled"
                  : o.paymentStatus || "Pending"}
            </b>
          </span>
        </div>
        {o.settlement && id && o.status !== "cancelled" && (
          <Settlement order={o} id={id} staff={staff} refresh={refresh} />
        )}
        {id && (o.status === "shipped" || o.status === "delivered") && (
          <Handoff id={id} staff={!!staff} delivered={o.status === "delivered"} />
        )}
        {o.paymentId && <small>Payment ID · {o.paymentId}</small>}
        {o.status === "shipped" && id && o.dispatchVersion && (
          <Tracking
            key={o.dispatchVersion}
            id={id}
            updated={o.dispatchVersion}
            staff={staff}
            autoOpen={autoOpen}
          />
        )}
      </section>
      <footer>
        {!manage && (
          <button
            type="button"
            className="rounded-full px-3 py-2 text-sm font-bold"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("depot-compose", { detail: "About order " + o.orderId + " — " }),
              )
            }
          >
            Chat about order
          </button>
        )}
        {children}
      </footer>
    </article>
  );
}
export function stockGroup(p: ShopInventoryItem) {
  return p.stock <= 0 ? "Empty" : p.stock <= (p.threshold ?? 4) ? "Low stock" : "In stock";
}
export function StockCard({ product: p }: { product: ShopInventoryItem }) {
  const group = stockGroup(p),
    limit = p.threshold ?? 4;
  return (
    <article className="dispatch-card stock-tile" data-state={group}>
      <section>
        <div className="dispatch-main">
          <Photo src={p.image} />
          <div>
            <small>{p.sku}</small>
            <h2>{p.productName}</h2>
            <p>{[p.brand, p.category].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="dispatch-pay">
          <div>
            <strong>{p.stock}</strong> {p.unit || "units"}
          </div>
          <span className="waybill">
            <Boxes size={16} />
            {group}
          </span>
        </div>
        <meter
          aria-label="Stock relative to twice the reorder threshold"
          min={0}
          max={Math.max(1, limit * 2, p.stock)}
          value={p.stock}
        />
        <div className="stock-note">
          <span>Low at {limit} or fewer</span>
          <span>{p.status?.replaceAll("_", " ")}</span>
        </div>
        {p.expiry && <small>Batch expiry · {p.expiry}</small>}
      </section>
    </article>
  );
}
