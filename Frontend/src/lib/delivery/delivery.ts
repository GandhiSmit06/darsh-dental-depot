import { supabase } from "../supabase";

import { tripSignals, type Signal, type Fix } from "./tripSignals";
export { fresh, type Fix } from "./tripSignals";
const encoder = new TextEncoder();
const hex = (data: ArrayBuffer) =>
  Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, "0")).join("");
const digest = async (value: string) =>
  hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
export const lifetime = 4 * 60 * 60 * 1000;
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
// The Realtime client reuses channels by topic until unsubscribe completes.
// Serialize a rapid stop/restart so the new listener isn't torn down by the old one.
const leaving = new Map<string, Promise<void>>();
export async function connectTrip(
  trip: Trip,
  receive: (event: Signal) => void,
  status: (ready: boolean) => void,
) {
  const key = await tripKey(trip);
  const signals = tripSignals();
  const topic = "dispatch-" + (await digest(trip.secret));
  while (leaving.has(topic)) await leaving.get(topic);
  const channel = supabase.channel(topic, {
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
        if (closed || Date.now() >= trip.expires) return;
        const event = signals.incoming(JSON.parse(new TextDecoder().decode(plain)));
        if (!event) return;
        receive(event);
      } catch {
        /* Ignore unrelated or invalid packets. */
      }
    })
    .subscribe((state) => {
      if (!closed) status(state === "SUBSCRIBED");
    });
  async function send(type: Signal["type"], fix?: Fix, replyTo?: string) {
    if (closed || Date.now() >= trip.expires) return false;
    const payload = await seal(key, signals.outgoing(type, fix, replyTo));
    if (closed) return false;
    return (
      (await channel.send({
        type: "broadcast",
        event: "signal",
        payload,
      })) === "ok"
    );
  }
  return {
    send,
    close(final?: "stop" | "end") {
      if (closed) return;
      closed = true;
      const shutdown = async () => {
        try {
          if (final && Date.now() < trip.expires) {
            const payload = await seal(key, signals.outgoing(final));
            await channel.send({ type: "broadcast", event: "signal", payload }, { timeout: 2500 });
          }
        } finally {
          await supabase.removeChannel(channel);
        }
      };
      leaving.set(
        topic,
        shutdown()
          .catch(() => {})
          .finally(() => leaving.delete(topic)),
      );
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
async function seal(key: CryptoKey, signal: Signal) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(signal)),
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
    await channel.httpSend(
      "signal",
      await seal(await tripKey(trip), { type: "end", sent: Date.now() }),
    );
  } finally {
    if (!existing) void supabase.removeChannel(channel);
  }
}
