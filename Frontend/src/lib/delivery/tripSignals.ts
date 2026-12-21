export type Fix = { lat: number; lng: number; accuracy: number; time: number };
export type Signal = {
  sent: number;
  ticket?: string;
  replyTo?: string;
} & (
  | { type: "request" | "stop" | "end" | "ready" | "locating" | "weak" | "received" }
  | { type: "fix"; fix: Fix }
);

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

// Per connection, kept only in memory. A broadcast acknowledgement from Supabase
// cannot tell us whether the clinic actually received a usable position.
export function tripSignals() {
  const requests = new Map<string, number>();
  const receipts = new Map<string, number>();
  const greetings = new Map<string, number>();
  let remoteGreeting: string | undefined;
  let driverOffset = 0;
  function issue(pending: Map<string, number>, now: number) {
    for (const [id, time] of pending) if (now - time > 25000) pending.delete(id);
    const id = crypto.randomUUID();
    pending.set(id, now);
    return id;
  }
  function recent(pending: Map<string, number>, id: string, now: number) {
    const start = pending.get(id);
    return start !== undefined && now >= start && now - start < 25000 ? start : undefined;
  }
  function outgoing(type: Signal["type"], fix?: Fix, replyTo?: string): Signal {
    const sent = Date.now();
    if (type === "request")
      return { type, sent, ticket: issue(requests, sent), replyTo: remoteGreeting };
    if (type === "ready") return { type, sent, ticket: issue(greetings, sent) };
    if (type === "fix") {
      if (!fix || !fresh(fix, sent)) throw Error("GPS reading expired");
      return { type, sent, fix, replyTo, ticket: issue(receipts, sent) };
    }
    return { type, sent, replyTo };
  }
  function incoming(event: Signal, now = Date.now()): Signal | undefined {
    if (!event || !Number.isFinite(event.sent)) return;
    const { type, sent, replyTo, ticket } = event;
    if (
      [ticket, replyTo].some((t) => t !== undefined && (typeof t !== "string" || t.length !== 36))
    )
      return;
    const timely = Math.abs(now - sent) <= 30000;
    switch (type) {
      case "ready":
        // A greeting can only prompt a fresh authorized order check.
        if (ticket) remoteGreeting = ticket;
        return ticket || timely ? event : undefined;
      case "request":
        // Widely different device clocks need a recent driver challenge.
        return timely || (replyTo && recent(greetings, replyTo, now) !== undefined)
          ? event
          : undefined;
      case "received":
        if (!replyTo || recent(receipts, replyTo, now) === undefined) return;
        receipts.delete(replyTo);
        return event;
      case "fix": {
        // Legacy driver links without a ticket still use the original checks.
        if (!replyTo) return !ticket && timely && fresh(event.fix, now) ? event : undefined;
        const start = recent(requests, replyTo, now);
        if (start === undefined || !fresh(event.fix, sent)) return;
        requests.delete(replyTo);
        // Measure GPS age on the driver's clock. Count the entire round trip
        // against freshness so slow or replayed responses cannot renew old GPS.
        const time = start - Math.max(0, sent - event.fix.time);
        const fix = { ...event.fix, time };
        if (!fresh(fix, now)) return;
        driverOffset = sent - now;
        return { ...event, fix };
      }
      case "weak":
      case "locating":
        return (replyTo ? recent(requests, replyTo, now) !== undefined : timely)
          ? event
          : undefined;
      case "stop":
      case "end":
        if (!timely && Math.abs(now + driverOffset - sent) > 30000) return;
        requests.clear();
        receipts.clear();
        remoteGreeting = undefined;
        return event;
    }
  }
  return { incoming, outgoing };
}
