import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { money, ist, exportCsv } from "@/lib/billing/books";
import type { ShopOrder } from "@/lib/api";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
type Run = {
  order_id: string;
  rider: string;
  planned: string;
  stop_number: number;
  outcome: string;
  note: string;
};
export function Runs({ orders }: { orders: ShopOrder[] }) {
  const { user } = useAuth();
  const [runs, set] = useState<Run[]>([]),
    [day, date] = useState(ist()),
    [rider, filter] = useState(""),
    [busy, wait] = useState(false),
    [chosen, pick] = useState(""),
    [draft, edit] = useState<Run>();
  if (user?.role !== "shop_owner") return null;
  const active = orders.filter((o) => o.status === "processing" || o.status === "shipped");
  async function load(value: string) {
    wait(true);
    date(value);
    set([]);
    const { data, error } = await supabase
      .from("depot_runs")
      .select("*")
      .eq("planned", value)
      .order("stop_number");
    wait(false);
    if (error) toast.error("Couldn’t load the run.");
    else set(data);
  }
  async function choose(id: string) {
    pick(id);
    edit(undefined);
    if (!id) return;
    wait(true);
    const { data, error } = await supabase
      .from("depot_runs")
      .select("*")
      .eq("order_id", id)
      .maybeSingle();
    wait(false);
    if (error) toast.error("Check this order again.");
    else
      edit(
        data || {
          order_id: id,
          planned: day,
          stop_number: runs.length + 1,
          rider,
          outcome: "assigned",
          note: "",
        },
      );
  }
  async function save() {
    if (!draft) return;
    wait(true);
    const { error } = await supabase
      .from("depot_runs")
      .upsert({ ...draft, rider: draft.rider.trim() });
    wait(false);
    if (error) {
      toast.error("Could not assign this order. Refresh its status.");
      return;
    }
    edit(undefined);
    pick("");
    filter(draft.rider.trim());
    await load(draft.planned);
  }
  const map = new Map(orders.map((o) => [o._id, o]));
  const stops = runs
    .filter((r) => !rider || r.rider === rider)
    .flatMap((r) => {
      const o = map.get(r.order_id);
      if (!o || o.status === "cancelled") return [];
      const a = o.shippingAddress;
      const cash = o.paymentMethod === "cod" && !o.settlement && a?.collection !== "upi";
      return [
        {
          ...r,
          o,
          address: a?.street
            ? [a.street, a.city || "Vadodara", a.pincode].filter(Boolean).join(", ")
            : "",
          cash: cash && o.paymentStatus === "paid" && o.collectedAt ? o.total : 0,
        },
      ];
    });
  const route = stops
    .filter((s) => s.address && s.o.status === "shipped" && s.outcome !== "retry")
    .map((s) => s.address);
  return (
    <details
      className="desk desk-box"
      onToggle={(e) => {
        if (e.currentTarget.open) void load(day);
      }}
    >
      <summary>Delivery runs & cash collection</summary>
      <p>
        Assign packed or dispatched orders. Confirm delivery and payment separately on the order
        card. A failed attempt doesn’t cancel the order.
      </p>
      <fieldset disabled={busy} className="space-y-3 min-w-0">
        <div className="line">
          <input
            aria-label="Run date"
            type="date"
            value={day}
            onChange={(e) => {
              filter("");
              void load(e.target.value);
            }}
          />
          <select
            value={rider}
            aria-label="Delivery partner"
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All partners</option>
            {Array.from(new Set(runs.map((r) => r.rider))).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <button onClick={() => load(day)}>Refresh</button>
        </div>
        <select aria-label="Assign order" value={chosen} onChange={(e) => choose(e.target.value)}>
          <option value="">Choose order to assign or reschedule</option>
          {active.map((o) => (
            <option key={o._id} value={o._id}>
              {o.orderId} · {o.clinicName || o.customerName}
            </option>
          ))}
        </select>
        {draft && (
          <form
            className="line"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <input
              required
              maxLength={80}
              aria-label="Rider name"
              placeholder="Rider name"
              value={draft.rider}
              onChange={(e) => edit({ ...draft, rider: e.target.value })}
            />
            <input
              type="date"
              required
              aria-label="Delivery day"
              value={draft.planned}
              onChange={(e) => edit({ ...draft, planned: e.target.value })}
            />
            <label>
              Stop{" "}
              <input
                className="w-20"
                type="number"
                required
                min="1"
                max="500"
                value={draft.stop_number}
                onChange={(e) => edit({ ...draft, stop_number: +e.target.value })}
              />
            </label>
            <select
              aria-label="Attempt"
              value={draft.outcome}
              onChange={(e) => edit({ ...draft, outcome: e.target.value })}
            >
              <option value="assigned">Assigned</option>
              <option value="retry">Failed attempt</option>
              <option value="rescheduled">Rescheduled</option>
            </select>
            <input
              maxLength={300}
              placeholder="Note or expected arrival"
              value={draft.note}
              onChange={(e) => edit({ ...draft, note: e.target.value })}
            />
            <button className="hot">Save assignment</button>
          </form>
        )}
        <p>
          {stops.length} stops · Recorded cash on these orders{" "}
          {money(stops.reduce((n, s) => n + s.cash, 0))}
        </p>
        <div className="scroll">
          {stops.map((s) => (
            <div className="item line" key={s.order_id}>
              <span>
                {s.stop_number} · {s.o.clinicName || s.o.customerName}
                <small>
                  {s.rider} · {s.o.orderId} · {s.o.status} · {s.outcome} · {s.note}
                </small>
              </span>
              {s.address && (
                <a
                  className="underline"
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://www.google.com/maps/dir/?api=1&destination=" +
                    encodeURIComponent(s.address)
                  }
                >
                  Directions
                </a>
              )}
            </div>
          ))}
        </div>
        {rider && route.length > 0 && route.length <= 4 && (
          <a
            className="underline"
            target="_blank"
            rel="noreferrer"
            href={
              "https://www.google.com/maps/dir/?api=1&destination=" +
              encodeURIComponent(route.at(-1)!) +
              (route.length > 1
                ? "&waypoints=" + encodeURIComponent(route.slice(0, -1).join("|"))
                : "")
            }
          >
            Open dispatched stops in Google Maps
          </a>
        )}
        <button
          disabled={!stops.length}
          onClick={() =>
            exportCsv("delivery-" + day, [
              ["Rider", "Stop", "Order", "Delivery", "Payment", "Cash recorded"],
              ...stops.map((s) => [
                s.rider,
                s.stop_number,
                s.o.orderId,
                s.o.status,
                s.o.paymentStatus,
                s.cash,
              ]),
            ])
          }
        >
          Export cash check
        </button>
      </fieldset>
    </details>
  );
}
