import assert from "node:assert/strict";
import { test } from "node:test";
import { invoiceReady } from "../src/lib/billing/invoice-release.ts";

test("a reserved invoice number only releases after delivery AND confirmed payment", () => {
  for (const status of ["pending", "processing", "shipped", "delivered", "cancelled", undefined]) {
    for (const paymentStatus of ["pending", "paid", "refunded", "failed", undefined]) {
      const expected = status === "delivered" && paymentStatus === "paid";
      const order = { invoiceNumber: "WEB/1/26-27", paymentStatus };
      assert.equal(invoiceReady({ ...order, status }), expected);
      assert.equal(invoiceReady({ ...order, orderStatus: status }), expected);
    }
  }
});

test("completed legacy orders without a bill do not generate a tax invoice", () => {
  for (const invoiceNumber of [undefined, null, "", "  "])
    assert.equal(
      invoiceReady({ invoiceNumber, status: "delivered", paymentStatus: "paid" }),
      false,
    );
});
