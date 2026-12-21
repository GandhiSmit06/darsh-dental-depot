"use client";

import { deliveryLabel } from "@/lib/delivery/delivery-payment";
import { numberToIndianWords } from "@/lib/billing/number-to-words";
import type { DoctorOrderHistoryItem, ShopOrder } from "@/lib/api";
import "./invoice.css";
export type InvoiceOrderData = DoctorOrderHistoryItem | ShopOrder;

export const SELLER_INFO = {
  name: "Darsh Dental Depot",
  addressLine1: "Siyabaug,",
  addressLine2: "Vadodara",
  drugLicense1: "DL No. GJ-VAD-215550",
  drugLicense2: "DL No. GJ-VAD-215551",
  gstin: "24ANKPG4381M1ZP",
  stateName: "Gujarat",
  stateCode: "24",
  email: "hetalgandhi16@gmail.com",
  phoneNumbers: "+91-97270 76119 & 91577 16989",
  pan: "ANKPG4381M",
  bankDetails: {
    bankName: "IDBI BANK BANK LTD-0553102000031189",
    accNumber: "0553102000031189",
    branchIfsc: "SIDDHANATH & IBKL0000553",
  },
};

const money = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function date(value?: string) {
  return value
    ? new Date(value)
        .toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        })
        .replaceAll(" ", "-")
    : "";
}
export function TallyGstInvoice({ order: o }: { order: InvoiceOrderData }) {
  const a = o.shippingAddress;
  const s = SELLER_INFO;
  const bill = !!o.invoiceNumber;
  const gst = Math.round((o.taxAmount ?? 0) * 100);
  const buyer = a?.clinicName || a?.contactName || ("customerName" in o ? o.customerName : "");
  const fields = [
    ["Invoice No.", o.invoiceNumber],
    ["Dated", date(o.invoiceDate)],
    ["Delivery Note", ""],
    [
      "Mode/Terms of Payment",
      o.paymentMethod === "cod"
        ? deliveryLabel(o)
        : o.paymentMethod === "razorpay"
          ? "Razorpay"
          : o.paymentMethod,
    ],
    ["Supplier’s Ref.", o.invoiceNumber],
    ["Other Reference(s)", ""],
    ["Buyer’s Order No.", o.orderId],
    ["Dated", date(o.rawDate)],
    ["Despatch Document No.", ""],
    ["Delivery Note Date", ""],
    ["Despatched through", ""],
    ["Destination", a?.city],
    ["Terms of Delivery", ""],
  ];
  return (
    <article className="ddd-bill">
      <h2>
        {o.status === "cancelled" ? "CANCELLED · " : ""}
        {bill ? "Tax Invoice" : "Order summary"}
      </h2>
      <div className="bill-info">
        <div>
          <section>
            <strong>{s.name}</strong>
            <br />
            {s.addressLine1}
            <br />
            {s.addressLine2}
            <br />
            {s.drugLicense1}
            <br />
            {s.drugLicense2}
            <br />
            GSTIN/UIN: {s.gstin}
            <br />
            State Name : {s.stateName}, Code : {s.stateCode}
            <br />
            E-Mail : {s.email}
          </section>
          <section>
            Buyer
            <br />
            <strong>{buyer}</strong>
            <br />
            {a?.contactName && a?.contactName !== buyer && (
              <>
                {a.contactName}
                <br />
              </>
            )}
            {[a?.street, a?.landmark].filter(Boolean).join(", ")}
            <br />
            {[a?.city, a?.pincode].filter(Boolean).join(" – ")}
            <br />
            GSTIN/UIN : {a?.gstin}
            <br />
            PAN/IT No : {a?.gstin?.slice(2, 12)}
            <br />
            State Name : {a?.state}
            {a?.state === "Gujarat" ? ", Code : 24" : ""}
          </section>
        </div>
        <div className="bill-meta">
          {fields.map(([label, value], i) => (
            <div key={i}>
              {label}
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </div>
      <table>
        <colgroup>
          {[4, 47, 10, 7, 10, 9, 5, 12].map((w, i) => (
            <col key={i} style={{ width: w / 1.04 + "%" }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {[
              "Sl No.",
              "Description of Goods",
              "HSN/SAC",
              "GST Rate",
              "Quantity",
              "Rate",
              "per",
              "Amount",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {o.items?.map((line, i) => {
            const value = line.taxableAmount ?? line.quantity * line.price;
            return (
              <tr key={line.id || i}>
                <td>{i + 1}</td>
                <td>
                  <b>{line.name}</b>
                </td>
                <td>{line.hsn}</td>
                <td>{line.gstRate != null ? line.gstRate + "%" : ""}</td>
                <td>
                  <b>
                    {line.quantity} {line.unit}
                  </b>
                </td>
                <td>{money(value / line.quantity)}</td>
                <td>{line.unit}</td>
                <td>
                  <b>{money(value)}</b>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tbody className="bill-totals">
          {bill &&
            [
              ["", o.subtotal ?? 0],
              ["CGST", Math.floor(gst / 2) / 100],
              ["SGST", Math.ceil(gst / 2) / 100],
              ["Round Off", 0],
            ].map(([name, n]) => (
              <tr key={name}>
                <td />
                <td>
                  <i>{name}</i>
                </td>
                <td />
                <td />
                <td />
                <td />
                <td />
                <td>{money(Number(n))}</td>
              </tr>
            ))}
          <tr>
            <td />
            <td>Total</td>
            <td colSpan={5} />
            <td>
              <b>₹ {money(o.total)}</b>
            </td>
          </tr>
        </tbody>
      </table>
      <footer>
        <div>
          <i style={{ float: "right" }}>E. &amp; O.E.</i>Amount Chargeable (in words)
          <br />
          <strong>{numberToIndianWords(o.total)}</strong>
        </div>
        {bill && (
          <div className="bill-foot">
            <div>
              Company’s PAN : <b>{s.pan}</b>
              <br />
              <br />
              <u>Declaration</u>
              <br />
              We declare that this invoice shows the actual price of the goods described and that
              all particulars are true and correct.
            </div>
            <div>
              Company’s Bank Details
              <br />
              Bank Name : <b>{s.bankDetails.bankName}</b>
              <br />
              A/c No. : <b>{s.bankDetails.accNumber}</b>
              <br />
              Branch &amp; IFS Code : <b>{s.bankDetails.branchIfsc}</b>
              <div className="bill-sign">
                <b>for {s.name}</b>
                <br />
                <br />
                <br />
                Authorised Signatory
              </div>
            </div>
          </div>
        )}
      </footer>
      {bill && (
        <p>
          SUBJECT TO JURISDICTION OF VADODARA JURISDICTION
          <br />
          This is a Computer Generated Invoice
        </p>
      )}
    </article>
  );
}
