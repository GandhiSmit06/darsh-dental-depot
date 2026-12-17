// Internal numbering also supports collection and bookkeeping. Only completed sales
// can be released to the customer as a GST invoice.
export function invoiceReady(order: {
  status?: string;
  orderStatus?: string;
  paymentStatus?: string;
  invoiceNumber?: string | null;
}) {
  return (
    (order.status ?? order.orderStatus) === "delivered" &&
    order.paymentStatus === "paid" &&
    !!order.invoiceNumber?.trim()
  );
}
