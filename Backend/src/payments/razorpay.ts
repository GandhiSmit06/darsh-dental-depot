import { createClient } from "@supabase/supabase-js";

export type ServerEnv = Record<string, unknown>;
function configuration(env: ServerEnv) {
  const value = (...keys: string[]) => keys.map((k) => String(env[k] || "").trim()).find(Boolean);
  const url = value("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "VITE_SUPABASE_URL");
  const key = value("RAZORPAY_KEY_ID", "NEXT_PUBLIC_RAZORPAY_KEY_ID", "VITE_RAZORPAY_KEY_ID");
  const secret = value("RAZORPAY_KEY_SECRET");
  const service = value("SUPABASE_SERVICE_ROLE_KEY");
  if (
    url &&
    service &&
    key &&
    secret &&
    (key.startsWith("rzp_live_") || (env.NODE_ENV !== "production" && key.startsWith("rzp_test_")))
  )
    return { url, service, key, secret };
}
export const paymentAvailable = (env: ServerEnv) => !!configuration(env);
export async function verifyRazorpayHmacSignature(
  secret: string,
  orderId: string,
  paymentId: string,
  signature: string,
) {
  if (!secret || !orderId || !paymentId || !signature || !/^[a-f0-9]{64}$/i.test(signature))
    return false;
  const utf8 = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    utf8.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "HMAC",
    key,
    Uint8Array.from(signature.match(/../g)!, (hex) => parseInt(hex, 16)),
    utf8.encode(orderId + "|" + paymentId),
  );
}

const fail = (status: number, message: string) =>
  Response.json({ success: false, message }, { status });
async function payment(request: Request, env: ServerEnv, verify: boolean) {
  if (request.method !== "POST") return fail(405, "Method not allowed");
  const cfg = configuration(env);
  if (!cfg) return fail(500, "Online payment configuration missing. Choose cash on delivery.");
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return fail(401, "Please sign in");
  const body = (await request.json().catch(() => null)) as Record<string, string> | null;
  if (!body?.orderId || typeof body.orderId !== "string") return fail(400, "Choose an order");
  try {
    const db = createClient(cfg.url, cfg.service, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const {
      data: { user },
      error,
    } = await db.auth.getUser(token);
    if (error || !user) return fail(401, "Please sign in again");
    const { data: profile } = await db
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .eq("is_active", true)
      .eq("role", "doctor")
      .maybeSingle();
    if (!profile) return fail(403, "Active doctor account required");
    const { data: o } = await db
      .from("orders")
      .select("*")
      .eq("id", body.orderId)
      .eq("user_id", user.id)
      .eq("payment_method", "razorpay")
      .maybeSingle();
    if (!o) return fail(404, "Order not found");
    const amount = Math.round(Number(o.total_price) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0 || o.order_status === "cancelled")
      return fail(409, "Order cannot be paid");
    const gateway = async (path: string, data?: object) => {
      const response = await fetch("https://api.razorpay.com/v1/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          Authorization: "Basic " + btoa(cfg.key + ":" + cfg.secret),
          "Content-Type": "application/json",
        },
        body: data ? JSON.stringify(data) : undefined,
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw Error("Gateway unavailable");
      return (await response.json()) as Record<string, unknown>;
    };
    const pending = (patch: Record<string, unknown>) =>
      db
        .from("orders")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", o.id)
        .eq("user_id", user.id)
        .eq("payment_method", "razorpay")
        .eq("order_status", "pending")
        .eq("payment_status", "pending")
        .eq("total_price", o.total_price);
    if (!verify) {
      if (o.payment_status !== "pending" || o.order_status !== "pending")
        return fail(409, "Order cannot be paid");
      let id = o.razorpay_order_id;
      if (!id) {
        const created = await gateway("orders", { amount, currency: "INR", receipt: o.id });
        if (
          typeof created.id !== "string" ||
          !created.id.startsWith("order_") ||
          created.amount !== amount ||
          created.currency !== "INR"
        )
          return fail(502, "Gateway returned an invalid order");
        id = created.id;
        const { data } = await pending({ razorpay_order_id: id })
          .is("razorpay_order_id", null)
          .select("id")
          .maybeSingle();
        if (!data) return fail(409, "Order changed. Refresh your orders.");
      }
      return Response.json({
        success: true,
        amount,
        currency: "INR",
        keyId: cfg.key,
        razorpayOrderId: id,
      });
    }
    const { razorpayPaymentId: pid, razorpayOrderId: oid, razorpaySignature: sig } = body;
    if (
      !oid ||
      oid !== o.razorpay_order_id ||
      !/^pay_[a-z0-9]+$/i.test(pid) ||
      !(await verifyRazorpayHmacSignature(cfg.secret, oid, pid, sig))
    )
      return fail(400, "Payment verification failed");
    if (o.payment_status === "paid" && o.payment_id === pid)
      return Response.json({ success: true });
    const receipt = await gateway("payments/" + encodeURIComponent(pid));
    if (
      receipt.id !== pid ||
      receipt.order_id !== oid ||
      receipt.amount !== amount ||
      receipt.currency !== "INR" ||
      receipt.status !== "captured" ||
      receipt.captured !== true
    )
      return fail(
        409,
        "Capture has not been confirmed for this order. Contact the depot before paying again.",
      );
    const { data } = await pending({ payment_id: pid, payment_status: "paid" })
      .eq("razorpay_order_id", oid)
      .select("id")
      .maybeSingle();
    if (!data) return fail(409, "Order changed. Contact the depot with your payment reference.");
    return Response.json({ success: true, message: "Payment verified" });
  } catch {
    return fail(502, "Unable to confirm payment. Check the order with the depot before retrying.");
  }
}
export const handleCreateRazorpayOrderRequest = (request: Request, env: ServerEnv) =>
  payment(request, env, false);
export const handleVerifyPaymentRequest = (request: Request, env: ServerEnv) =>
  payment(request, env, true);
