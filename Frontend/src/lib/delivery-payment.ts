export type CheckoutChoice = "cash" | "upi" | "razorpay";

// Both handoff choices use the existing pending, staff-collected order flow.
// A buyer's preference never establishes that payment was received.
export function checkoutTerms(choice: CheckoutChoice) {
  return choice === "razorpay"
    ? { paymentMethod: "razorpay" as const, collection: undefined }
    : { paymentMethod: "cod" as const, collection: choice };
}

export function deliveryLabel(order: { shippingAddress?: { collection?: string } }) {
  return order.shippingAddress?.collection === "upi" ? "UPI on delivery" : "Cash on delivery";
}
