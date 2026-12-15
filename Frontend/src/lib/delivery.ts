import { supabase } from "./supabase";

export type Fix = { lat: number; lng: number; accuracy: number; time: number };
type Signal =
  | { type: "request" | "stop" | "end" | "ready" | "locating" | "weak"; sent: number }
  | { type: "fix"; sent: number; fix: Fix };
const encoder = new TextEncoder();
const hex = (data: ArrayBuffer) =>
  Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, "0")).join("");
const digest = async (value: string) =>
  hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
export const lifetime = 4 * 60 * 60 * 1000;
export function fresh(f: Fix, now = Date.now()) {
  return (
    !!f &&
    [f.lat, f.lng, f.accuracy, f.time].every(Number.isFinite) &&
    Math.abs(f.lat) <= 90 &&
    Math.abs(f.lng) <= 180 &&
    f.accuracy >= 0 &&
    f.accuracy <= 500 &&
    now - f.time < 45000 &&
    f.time <= now + 5000
  );
}
// Only a signed-in reader of the shipped order can derive this per-dispatch
// capability. The partner receives the capability in a fragment, never order IDs.
export async function dispatch(id: string, updated: string) {
  const issued = Date.parse(updated);
  if (!Number.isFinite(issued) || !id) throw Error("Refresh the order first.");
  return {
    secret: await digest("darsh.delivery.v1:" + id + ":" + issued),
    expires: issued + lifetime,
  };
}
export type Trip = Awaited<ReturnType<typeof dispatch>>;
export async function connectTrip(
  trip: Trip,
  receive: (event: Signal) => void,
  status: (ready: boolean) => void,
) {
  const key = await tripKey(trip);
  const channel = supabase.channel("dispatch-" + (await digest(trip.secret)), {
    config: { broadcast: { ack: true } },
  });
  let closed = false;
  channel
    .on("broadcast", { event: "signal" }, async ({ payload }) => {
      try {
        if (typeof payload !== "string" || payload.length > 1200 || closed) return;
        const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0));
        const plain = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: bytes.slice(0, 12) },
          key,
          bytes.slice(12),
        );
        const event = JSON.parse(new TextDecoder().decode(plain)) as Signal;
        if (
          closed ||
          Date.now() > trip.expires ||
          !Number.isFinite(event.sent) ||
          Math.abs(Date.now() - event.sent) > 30000
        )
          return;
        if (
          event.type === "fix"
            ? !fresh(event.fix)
            : !["request", "stop", "end", "ready", "locating", "weak"].includes(event.type)
        )
          return;
        receive(event);
      } catch {
        /* Ignore unrelated or invalid packets. */
      }
    })
    .subscribe((state) => {
      if (!closed) status(state === "SUBSCRIBED");
    });
  return {
    async send(type: Signal["type"], fix?: Fix) {
      if (closed || Date.now() >= trip.expires) return false;
      const payload = await seal(key, type, fix);
      if (closed) return false;
      return (
        (await channel.send({
          type: "broadcast",
          event: "signal",
          payload,
        })) === "ok"
      );
    },
    close() {
      closed = true;
      void supabase.removeChannel(channel);
    },
  };
}
export type Connection = Awaited<ReturnType<typeof connectTrip>>;

async function tripKey(trip: Trip) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(trip.secret.slice(0, 32)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  return key;
}
async function seal(key: CryptoKey, type: Signal["type"], fix?: Fix) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify({ type, sent: Date.now(), fix })),
  );
  return btoa(String.fromCharCode(...iv, ...new Uint8Array(encrypted)));
}
// Best effort on handoff. The viewer also rechecks order status every ten seconds.
export async function endDispatch(id: string, updated: string) {
  const trip = await dispatch(id, updated);
  const name = "dispatch-" + (await digest(trip.secret));
  const existing = supabase.getChannels().find((c) => c.topic === "realtime:" + name);
  const channel = existing ?? supabase.channel(name);
  try {
    await channel.httpSend("signal", await seal(await tripKey(trip), "end"));
  } finally {
    if (!existing) void supabase.removeChannel(channel);
  }
}
