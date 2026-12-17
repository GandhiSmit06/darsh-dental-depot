export type CheckoutChoice = "cash" | "upi" | "razorpay" | "later" | "direct";
export const choiceLabels = {
  cash: "Cash on delivery",
  upi: "UPI on delivery",
  razorpay: "Pay online",
  later: "Pay later",
  direct: "Direct UPI",
};

export interface PaymentReview {
  days?: number;
  plan?: "later" | "direct";
  creditAt?: string;
  dueAt?: string;
  overdue?: boolean;
  reference?: string;
  review?: "submitted" | "rejected" | "verified";
}

// The existing depot collection path leaves every offline order pending.
export function checkoutTerms(choice: CheckoutChoice) {
  return {
    paymentMethod: choice === "razorpay" ? ("razorpay" as const) : ("cod" as const),
    collection: choice === "upi" || choice === "cash" ? choice : undefined,
    plan: choice === "later" || choice === "direct" ? choice : undefined,
  };
}

export function deliveryLabel(order: { shippingAddress?: { collection?: string; plan?: string } }) {
  const addr = order.shippingAddress;
  if (addr?.plan === "direct") return "Direct UPI";
  if (addr?.plan === "later")
    return addr.collection
      ? "Pay later · " + (addr.collection === "upi" ? "UPI" : "Cash")
      : "Pay later";
  return addr?.collection === "upi" ? "UPI on delivery" : "Cash on delivery";
}
export function upiIntent(vpa: string, name: string, order: string, total: number) {
  const params = {
    pa: vpa,
    pn: name,
    tr: order,
    tn: "Darsh Dental Depot " + order,
    am: total.toFixed(2),
    cu: "INR",
  };
  return (
    "upi://pay?" +
    Object.entries(params)
      .map(([key, value]) => key + "=" + encodeURIComponent(value))
      .join("&")
  );
}
