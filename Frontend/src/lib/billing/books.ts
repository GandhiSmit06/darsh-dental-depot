import { supabase } from "../supabase";
import { shopApi, siteContentApi } from "../api";
export const names = {
  sale: "Sales bill",
  purchase: "Purchase bill",
  receipt: "Money received",
  payment: "Supplier payment",
  income: "Other income",
  expense: "Expense",
  deposit: "Cash to bank",
  withdrawal: "Bank to cash",
  capital: "Capital added",
  drawing: "Owner withdrawal",
  sale_return: "Sales return",
  purchase_return: "Purchase return",
  web: "Web sale",
  online: "Web receipt",
};
export type Kind = keyof typeof names;
export const methods = { cash: "Cash", bank: "Bank", upi: "UPI", credit: "On credit" };
export type Method = keyof typeof methods;
export type Product = {
  id: string;
  name: string;
  sku: string;
  stock: number;
  gst_percentage: number;
  selling_price: number;
  discount_price: number | null;
  hsn_code: string;
  unit: string;
  status: string;
  expiry_date?: string;
};
export type Line = {
  sku?: string;
  productId: string;
  name: string;
  rate: number;
  quantity: number;
  gstRate: number;
  taxableAmount: number;
  gross: number;
  price: number;
  hsn?: string;
  unit?: string;
  batch?: string;
};
export type Bill = {
  id: string;
  kind: Kind;
  day: string;
  number: string;
  party: string;
  reference: string;
  address: string;
  gstin: string;
  net: number;
  tax: number;
  total: number;
  cost: number | null;
  method: Method;
  note: string;
  parent?: string;
  paid_day?: string;
  lines?: Line[];
};
export type Move = {
  id: number;
  name: string;
  sku: string;
  before_qty: number;
  after_qty: number;
  created_at: string;
  source: string;
};
export function ist(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(date);
}
export const yearOf = (d: string) => Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 4 ? 1 : 0);
export const fy = (y: number) => y + "–" + String(y + 1).slice(-2);
export const money = (x: number) =>
  x.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const cents = (n: number) => Math.round(n * 100);
export function quote(rate: number, quantity: number, gst: number, purchase: boolean) {
  const value = cents(rate) * quantity;
  const basis = Math.round(gst * 100);
  const net = purchase ? value : Math.round((value * 10000) / (10000 + basis));
  const gross = purchase ? value + Math.round((value * basis) / 10000) : value;
  return { net: net / 100, gross: gross / 100 };
}
export function balanceMap(rows: Bill[]) {
  const due = new Map<string, number>();
  for (const b of rows) {
    if (b.method === "credit" && ["sale", "purchase", "web"].includes(b.kind))
      due.set(b.id, (due.get(b.id) || 0) + cents(b.total));
    if (b.parent) due.set(b.parent, (due.get(b.parent) || 0) - cents(b.total));
  }
  return due;
}
export function summarize(rows: Bill[]) {
  const accounts = new Map<string, { dr: number; cr: number }>();
  const entry = (dr: string, cr: string, n: number) => {
    if (!n) return;
    const a = accounts.get(dr) ?? { dr: 0, cr: 0 };
    a.dr += n;
    accounts.set(dr, a);
    const b = accounts.get(cr) ?? { dr: 0, cr: 0 };
    b.cr += n;
    accounts.set(cr, b);
  };
  let sales = 0,
    purchases = 0,
    taxOut = 0,
    taxIn = 0,
    cost = 0,
    expenses = 0,
    income = 0,
    missing = 0;
  for (const b of rows) {
    const n = cents(b.net),
      t = cents(b.tax),
      a = cents(b.total),
      c = cents(b.cost ?? 0);
    const account = b.method === "cash" ? "Cash" : "Bank & UPI";
    const reverse = b.kind.endsWith("_return");
    const sign = reverse ? -1 : 1;
    const book = (dr: string, cr: string, value: number) =>
      reverse ? entry(cr, dr, value) : entry(dr, cr, value);
    switch (b.kind) {
      case "sale":
      case "web":
      case "sale_return": {
        const to = b.method === "credit" ? "Receivables" : account;
        book(to, "Sales", n);
        book(to, "Sales GST", t);
        book("Cost of sales", "Stock", c);
        sales += sign * n;
        cost += sign * c;
        taxOut += sign * t;
        if (b.cost == null) missing++;
        break;
      }
      case "purchase":
      case "purchase_return": {
        const from = b.method === "credit" ? "Payables" : account;
        book("Stock", from, n);
        book("Purchase GST", from, t);
        purchases += sign * n;
        taxIn += sign * t;
        break;
      }
      case "receipt":
      case "online":
        entry(account, "Receivables", a);
        break;
      case "payment":
        entry("Payables", account, a);
        break;
      case "expense":
        entry("Expenses", account, a);
        expenses += a;
        break;
      case "income":
        entry(account, "Other income", a);
        income += a;
        break;
      case "capital":
        entry(account, "Capital", a);
        break;
      case "drawing":
        entry("Drawings", account, a);
        break;
      case "deposit":
        entry("Bank & UPI", "Cash", a);
        break;
      case "withdrawal":
        entry("Cash", "Bank & UPI", a);
        break;
    }
  }
  const change = (key: string) =>
    ((accounts.get(key)?.dr || 0) - (accounts.get(key)?.cr || 0)) / 100;
  return {
    accounts,
    sales: sales / 100,
    purchases: purchases / 100,
    cost: cost / 100,
    expenses: expenses / 100,
    income: income / 100,
    missing,
    profit: missing ? null : (sales - cost + income - expenses) / 100,
    taxOut: taxOut / 100,
    taxIn: taxIn / 100,
    cash: change("Cash"),
    bank: change("Bank & UPI"),
  };
}
async function pages<T>(
  table: string,
  columns: string,
  key = "id",
  date?: string,
  range?: string[],
) {
  const all: T[] = [];
  for (;;) {
    let q = supabase.from(table).select(columns, { count: "exact" });
    if (date && range) q = q.gte(date, range[0]).lt(date, range[1]);
    const { data, error, count } = await q.order(key).range(all.length, all.length + 499);
    if (error) throw error;
    if (!data?.length) break;
    all.push(...(data as unknown as T[]));
    if (count != null && all.length >= count) break;
  }
  return all;
}
export async function demandHistory() {
  const now = Date.parse(ist()),
    from = new Date(now - 29 * 86400000).toISOString().slice(0, 10),
    until = new Date(now + 86400000).toISOString().slice(0, 10);
  const [manual, online] = await Promise.all([
    pages<Pick<Bill, "kind" | "lines" | "party" | "day">>(
      "book_vouchers",
      "id,kind,lines,party,day",
      "id",
      "day",
      [from, until],
    ),
    pages<{ order_status: string; order_items: { product_id: string; quantity: number }[] }>(
      "orders",
      "id,order_status,order_items(product_id,quantity)",
      "id",
      "created_at",
      [from, until].map((d) => d + "T00:00:00+05:30"),
    ),
  ]);
  const demand = new Map<string, number>(),
    suppliers = new Map<string, string[]>();
  function add(id: string, n: number) {
    demand.set(id, (demand.get(id) || 0) + n);
  }
  for (const o of online)
    if (o.order_status === "delivered")
      for (const line of o.order_items) add(line.product_id, line.quantity);
  for (const b of manual.sort((a, b) => b.day.localeCompare(a.day)))
    for (const l of b.lines || []) {
      if (b.kind === "sale" || b.kind === "sale_return")
        add(l.productId, l.quantity * (b.kind === "sale" ? 1 : -1));
      if (b.kind === "purchase")
        suppliers.set(l.productId, [
          ...(suppliers.get(l.productId) || []),
          b.party + " · " + money(l.rate) + " · " + b.day,
        ]);
    }
  return { demand, suppliers };
}
export const getStock = (range: string[]) =>
  pages<Move>(
    "book_stock",
    "*",
    "id",
    "created_at",
    range.map((d) => d + "T00:00:00+05:30"),
  );
export const getGoods = () =>
  pages<Product>(
    "products",
    "id,name,sku,stock,gst_percentage,selling_price,discount_price,hsn_code,unit,status,expiry_date",
  );
export async function getBooks() {
  let manual: Bill[] = [],
    web: Bill[] = [],
    ready = true;
  try {
    manual = await pages<Bill>(
      "book_vouchers",
      "id,number,day,kind,party,reference,method,total,tax,net,cost,parent,address,gstin,note",
    );
    web = await pages<Bill>("book_web", "*");
    // Older book_web views report all delivery payments as cash. Read only
    // the IDs of UPI receipts, in batches, without fetching clinic addresses.
    const receipts = web.filter((w) => w.method === "cash" && w.paid_day);
    for (let i = 0; i < receipts.length; i += 80) {
      const batch = receipts.slice(i, i + 80);
      const { data, error } = await supabase
        .from("orders")
        .select("id")
        .in(
          "id",
          batch.map((w) => w.id),
        )
        .eq("shipping_address->>collection", "upi");
      if (error) throw error;
      const ids = new Set(data.map((row) => row.id));
      for (const w of batch) if (ids.has(w.id)) w.method = "upi";
    }
  } catch (error) {
    if (!["PGRST205", "42P01"].includes((error as { code: string }).code)) throw error;
    ready = false;
    manual = [];
    const { data } = await shopApi.getOrders();
    web = data
      .filter(
        (o) =>
          o.invoiceNumber &&
          o.invoiceDate &&
          o.status !== "cancelled" &&
          o.paymentStatus !== "refunded",
      )
      .map((o) => ({
        id: o._id,
        number: o.invoiceNumber!,
        reference: o.orderId,
        day: ist(new Date(o.invoiceDate!)),
        party: o.clinicName || o.customerName,
        total: o.total,
        net: o.total - (o.taxAmount || 0),
        tax: o.taxAmount || 0,
        cost: null,
        method:
          o.paymentMethod === "cod"
            ? o.shippingAddress?.collection === "upi"
              ? "upi"
              : "cash"
            : "bank",
        kind: "web",
        address: "",
        gstin: "",
        note: "",
        paid_day:
          o.paymentStatus === "paid" ? ist(new Date(o.collectedAt || o.invoiceDate!)) : undefined,
      }));
  }
  for (const w of web) {
    manual.push({ ...w, kind: "web", method: "credit" });
    if (w.paid_day)
      manual.push({
        ...w,
        id: "paid-" + w.id,
        kind: "online",
        parent: w.id,
        day: w.paid_day,
        tax: 0,
        net: w.total,
        cost: 0,
      });
  }
  return {
    ready,
    rows: manual.sort(
      (a, b) =>
        b.day.localeCompare(a.day) ||
        b.number.localeCompare(a.number, undefined, { numeric: true }),
    ),
  };
}
export async function detail(id: string) {
  const { data, error } = await supabase.from("book_vouchers").select("*").eq("id", id).single();
  if (error) throw error;
  return data as Bill;
}
export async function post(input: unknown) {
  const { data, error } = await supabase.rpc("book_post", { p: input });
  if (error)
    throw Error(
      error.code === "23505" ? "This supplier bill number is already recorded." : error.message,
    );
  const result = Array.isArray(data) ? data[0] : data;
  if (!result?.id) throw Error("Check the day book before retrying.");
  void siteContentApi.refreshPublicSite();
  return result as Bill;
}
export function exportCsv(title: string, rows: (string | number)[][]) {
  const content = rows
    .map((r) =>
      r
        .map(
          (x) =>
            '"' +
            (typeof x === "string" && /^\s*[=+@-]/.test(x) ? "'" : "") +
            String(x).replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + content], { type: "text/csv;charset=utf-8" }));
  a.download = title + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
