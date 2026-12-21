"use client";
import { useEffect, useState, lazy, Suspense } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { upiIntent } from "@/lib/delivery/delivery-payment";
import type { DoctorOrderHistoryItem, ShopOrder } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
const QR = lazy(() => import("qrcode.react").then((m) => ({ default: m.QRCodeSVG })));
type Payee = { vpa: string; name: string };
export function usePayee(enabled = true) {
  const [value, set] = useState<Payee | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    void supabase.rpc("depot_upi").then(({ data }) => {
      if (mounted) set(data);
    });
    return () => {
      mounted = false;
    };
  }, [enabled]);
  return value;
}
export function PayeeSetup() {
  const saved = usePayee();
  const [updated, set] = useState<Payee | null>(null);
  const current = updated || saved;
  const [busy, working] = useState(false);
  return (
    <details className="bill-review">
      <summary className="cursor-pointer font-semibold">
        Direct UPI · {current?.vpa || "Set up merchant account"}
      </summary>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        key={current?.vpa}
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          const p_vpa = String(fields.get("vpa")).trim(),
            p_name = String(fields.get("payee")).trim();
          if (
            busy ||
            !confirm(
              "Payments will go to " +
                p_name +
                " (" +
                p_vpa +
                "). Have you checked this against the shop’s merchant QR?",
            )
          )
            return;
          working(true);
          try {
            const { data, error } = await supabase.rpc("depot_upi", { p_vpa, p_name });
            if (error) return toast.error(error.message);
            set(data);
            toast.success("Direct UPI enabled");
          } finally {
            working(false);
          }
        }}
      >
        <label>
          Merchant UPI ID
          <Input
            required
            name="vpa"
            defaultValue={current?.vpa}
            placeholder="Merchant ID from your QR"
          />
        </label>
        <label>
          Registered payee name
          <Input required name="payee" defaultValue={current?.name} />
        </label>
        <p>
          Use your shop’s verified merchant account. Check each credit in your bank before
          confirming.
        </p>
        <Button disabled={busy}>Save merchant account</Button>
      </form>
    </details>
  );
}

function Transfer({
  order,
  submit,
  busy,
  payee,
}: {
  payee: Payee;
  order: DoctorOrderHistoryItem | ShopOrder;
  submit: (ref: string) => void;
  busy: boolean;
}) {
  const [ref, set] = useState("");

  const uri = upiIntent(payee.vpa, payee.name, order.orderId, order.total);
  return (
    <div className="grid gap-3 text-center">
      <Suspense fallback={<span>Preparing QR…</span>}>
        <QR
          value={uri}
          size={184}
          marginSize={4}
          className="mx-auto max-w-full rounded-xl"
          title={"Pay " + payee.name}
        />
      </Suspense>
      <p>
        Check the payee in your app before paying <b>₹{order.total.toFixed(2)}</b>.<br />
        {payee.name} · {payee.vpa}
      </p>
      <Button asChild>
        <a href={uri}>Open UPI app</a>
      </Button>
      <p>Already paid? Send your reference once. Do not pay again while awaiting confirmation.</p>
      <label>
        12-digit UPI reference (UTR)
        <Input
          inputMode="numeric"
          autoComplete="off"
          maxLength={12}
          value={ref}
          onChange={(e) => set(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      <Button disabled={busy || ref.length !== 12} onClick={() => submit(ref)}>
        Submit for verification
      </Button>
    </div>
  );
}
export function Settlement({
  order: o,
  id,
  staff,
  refresh,
}: {
  order: DoctorOrderHistoryItem | ShopOrder;
  id: string;
  staff: boolean;
  refresh?: () => void;
}) {
  const [busy, working] = useState(false);
  const [show, toggle] = useState(false);
  const s = o.settlement!;
  const later = s.plan === "later",
    pending = s.review === "submitted";
  const payee = usePayee(
    !staff && !pending && o.paymentStatus === "pending" && (!later || !!s.dueAt),
  );
  const amount = "₹" + o.total.toLocaleString("en-IN", { minimumFractionDigits: 2 });
  async function act(action: string, reference?: string) {
    if (busy) return;
    const prompt =
      action === "approve"
        ? "Approve " + (s.days ?? 4) + " days of credit from delivery for " + amount + "?"
        : action === "verify"
          ? "Confirm the exact credit of " +
            amount +
            " in the shop’s bank account with reference " +
            reference +
            "?"
          : action === "cash"
            ? "Confirm you have received " + amount + " in cash?"
            : action === "reject"
              ? "Return this reference to the doctor for correction?"
              : "";
    if (prompt && !confirm(o.orderId + " · " + prompt)) return;
    working(true);
    try {
      const { error } = await supabase.rpc("depot_payment_action", {
        p_id: id,
        p_action: action,
        p_amount: o.total,
        p_ref: reference || null,
      });
      if (error) return toast.error(error.message);
      toast.success(
        action === "submit"
          ? "Reference submitted. Wait for the depot to confirm."
          : "Order updated",
      );
      toggle(false);
      refresh?.();
    } finally {
      working(false);
    }
  }
  if (o.paymentStatus !== "pending")
    return s.reference ? <small>UPI reference · {s.reference}</small> : null;
  const due = s.dueAt ? new Date(s.dueAt) : null;
  return (
    <div className="bill-review grid gap-2">
      {later && !s.creditAt ? (
        <>
          <strong>Awaiting Pay Later approval</strong>
          <p>Payment is due {s.days ?? 4} days after delivery.</p>
          {staff && (
            <Button disabled={busy} onClick={() => act("approve")}>
              Approve {amount} credit
            </Button>
          )}
        </>
      ) : later && !due ? (
        <strong>Approved · {s.days ?? 4} days to pay after delivery</strong>
      ) : (
        <>
          <strong>
            {pending
              ? "Awaiting bank verification"
              : due
                ? (s.overdue ? "Overdue · " : "Due by ") +
                  due.toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    dateStyle: "medium",
                    timeStyle: "short",
                  }) +
                  " IST"
                : "Payment required before dispatch"}
          </strong>
          {pending ? (
            <>
              <p>
                UPI reference · <b>{s.reference}</b>
              </p>
              {staff ? (
                <>
                  <p>Match the amount and reference in your bank before confirming.</p>
                  <Button disabled={busy} onClick={() => act("verify", s.reference)}>
                    Confirm {amount} received
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => act("reject", s.reference)}
                  >
                    Request correction
                  </Button>
                </>
              ) : (
                <p>Do not pay again. The depot will check your transfer.</p>
              )}
            </>
          ) : (
            <>
              {s.review === "rejected" && (
                <p>
                  Reference not matched. Check the transaction and contact the depot before making
                  another payment.
                </p>
              )}
              {staff ? (
                later ? (
                  <Button disabled={busy} onClick={() => act("cash")}>
                    Record cash received
                  </Button>
                ) : (
                  <p>Waiting for the clinic’s UPI reference.</p>
                )
              ) : (
                <>
                  {later && <p>Arrange cash payment with the depot or pay by UPI if enabled.</p>}
                  {payee ? (
                    <>
                      <Button variant="outline" aria-expanded={show} onClick={() => toggle(!show)}>
                        {show ? "Hide UPI details" : "Pay by UPI / submit reference"}
                      </Button>
                      {show && (
                        <Transfer
                          payee={payee}
                          order={o}
                          busy={busy}
                          submit={(ref) => act("submit", ref)}
                        />
                      )}
                    </>
                  ) : (
                    <a className="underline" href="tel:+919727076119">
                      Call the depot about payment
                    </a>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
