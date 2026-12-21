import { supabase } from "../supabase";
import type { AppNotification } from "../communication/notifications";

const dayMs = 86400000;
let cached: { key: string; message: string; until: number } | undefined;
export function lastClose(now = Date.now()) {
  // 20:30 India time is 15:00 UTC all year.
  const timestamp = Math.floor((now - 15 * 3600000) / dayMs) * dayMs + 15 * 3600000;
  return { timestamp, day: new Date(timestamp).toISOString().slice(0, 10) };
}
export async function counterNotice(userId: string): Promise<AppNotification> {
  const { timestamp, day } = lastClose();
  const key = userId + day;
  if (cached?.key !== key || cached.until < Date.now()) {
    const [web, manual] = await Promise.all([
      supabase.from("book_web").select("net", { count: "exact" }).eq("day", day),
      supabase
        .from("book_vouchers")
        .select("kind,net", { count: "exact" })
        .eq("day", day)
        .in("kind", ["sale", "sale_return"]),
    ]);
    if (web.error || manual.error) throw Error("Daily records unavailable");
    const amount =
      web.data.reduce((sum, b) => sum + Math.round(b.net * 100), 0) +
      manual.data.reduce(
        (sum, b) => sum + Math.round(b.net * 100) * (b.kind === "sale" ? 1 : -1),
        0,
      );
    const message =
      web.count === web.data.length && manual.count === manual.data.length
        ? "Net sales before tax · " +
          (amount / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" }) +
          ". Review cash and profit in Books."
        : "Review the full day in Books.";
    cached = { key, message, until: Date.now() + 300000 };
  }
  return {
    id: "closing-" + day,
    title: "Daily summary · " + day,
    message: cached.message,
    type: "system",
    timestamp,
    time: "",
    isRead: false,
    actionTab: "closing-" + day,
  };
}
export function clinicNotices(userId: string): AppNotification[] {
  const lists = JSON.parse(localStorage.getItem("supplies." + userId) || "[]") as {
    name: string;
    remind: string;
  }[];
  return lists
    .filter((l) => l.remind && Date.parse(l.remind + "T09:00:00+05:30") <= Date.now())
    .map((l) => ({
      id: "restock-" + l.name + "-" + l.remind,
      title: "Review clinic supplies",
      message: l.name + " · Open Clinic lists to restock or set another reminder.",
      timestamp: Date.parse(l.remind + "T09:00:00+05:30"),
      time: "",
      type: "stock",
      actionTab: "browse",
      isRead: false,
    }));
}
