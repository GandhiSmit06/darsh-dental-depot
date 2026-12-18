import type { DepotAnswer } from "@darsh/backend/chat/depot";
import { doctorApi, type AuthUser } from "../api";
import { supabase } from "../supabase";

export type Role = AuthUser["role"] | "visitor";
export type Reply = DepotAnswer & {
  order?: NonNullable<Awaited<ReturnType<typeof doctorApi.getActiveOrder>>["data"]>;
  assisted?: boolean;
};
export type Message = { question: string; replies: Reply[]; time: string };

async function resolvePrivate(a: DepotAnswer, role: Role, question: string): Promise<Reply> {
  const staff = role === "shop_owner" || role === "admin";
  if (a.topic === "tracking") {
    if (role !== "doctor")
      return {
        ...a,
        text: staff
          ? "Use Orders to check a clinic’s delivery status."
          : "Sign in as a doctor to check your own delivery.",
        link: staff ? undefined : "/login",
        label: "Sign in",
      };
    const order = (await doctorApi.getActiveOrder()).data;
    const wanted = question.match(/\bORD-[\w-]+/i)?.[0];
    const link = "/doctor?tab=orders",
      label = "View all orders";
    if (!order || (wanted && wanted.toLowerCase() !== order.orderId.toLowerCase()))
      return {
        ...a,
        link,
        label,
        source: "Your orders",
        text: wanted
          ? "I couldn’t match that number to your latest active order. Check your order history."
          : "You have no active orders. You can still view past orders.",
      };
    const status =
      order.status === "shipped"
        ? "On the way"
        : order.status === "processing"
          ? "Packing"
          : "Order received";
    return {
      ...a,
      order,
      link,
      label,
      source: "Your orders",
      text:
        status +
        ". " +
        (order.status === "shipped"
          ? "Open Orders for the delivery map once the driver shares GPS."
          : "The delivery map becomes available after dispatch and GPS sharing."),
    };
  }
  if (a.topic === "invoice" && role === "doctor")
    return { ...a, link: "/doctor?tab=invoices", label: "View released bills" };
  if (a.topic === "account" && role !== "visitor") return { ...a, link: undefined };
  if (a.topic !== "dispatch" && a.topic !== "inventory") return a;
  if (!staff)
    return {
      ...a,
      text: "Only depot staff can view inventory alerts and dispatch totals. Ask for a product by name to check availability.",
    };
  if (a.topic === "dispatch") {
    const { error, count } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("order_status", ["pending", "processing"]);
    if (error || count == null) throw Error();
    return {
      ...a,
      source: "Shop orders",
      text: count + " orders pending or being packed. Open Orders to manage dispatch.",
    };
  }
  const { data, error, count } = await supabase
    .from("products")
    .select("name,stock", { count: "exact" })
    .neq("status", "inactive")
    .lt("stock", 5)
    .order("stock")
    .order("name")
    .limit(6);
  if (error || count == null || !data) throw Error();
  return {
    ...a,
    source: "Shop inventory",
    text:
      count === 0
        ? "No active shop items are below five units."
        : count +
          " shop items below five units" +
          (count > 6 ? " · first six shown" : "") +
          "\n" +
          data.map((p) => p.name + " · " + p.stock + " left").join("\n"),
  };
}

export async function ask(
  question: string,
  role: Role,
  prior: string,
  signal: AbortSignal,
  replyLanguage: "en" | "gu" | "hi" = "en",
): Promise<Reply[]> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: question, prior, replyLanguage }),
    signal,
  });
  if (res.status === 429)
    return [
      {
        topic: "unknown",
        source: "Depot Guide",
        text: "Too many questions in a short time. Please try again later.",
      },
    ];
  if (!res.ok) throw Error();
  const { answers, assisted } = (await res.json()) as { answers: DepotAnswer[]; assisted: boolean };
  return Promise.all(
    answers.map(async (a) => ({ ...(await resolvePrivate(a, role, question)), assisted })),
  );
}
