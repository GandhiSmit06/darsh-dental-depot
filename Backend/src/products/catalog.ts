// Shared by the product form and CSV preview. The database independently
// recalculates the stored amount using decimal arithmetic on every price edit.
export function priceIncludingGst(base: number, rate: number) {
  return Math.round((Math.round(base * 100) * (10000 + Math.round(rate * 100))) / 10000) / 100;
}

// For an inclusive quote, keep the amount entered. Checkout extracts GST on
// the quantity total, avoiding a second rounding of the taxable unit amount.
export function quotePrice(value: string, gst: string, inclusive: boolean) {
  const amount = Number(value);
  const rate = Number(gst);
  if (
    !/^\d{1,9}(?:\.\d{1,2})?$/.test(value) ||
    amount <= 0 ||
    !/^\d{1,3}(?:\.\d{1,2})?$/.test(gst) ||
    rate > 100
  )
    return null;
  const gross = inclusive ? amount : priceIncludingGst(amount, rate);
  const net = inclusive
    ? Math.round((Math.round(amount * 100) * 10000) / (10000 + Math.round(rate * 100))) / 100
    : amount;
  if (!net) return null;
  return {
    gross,
    net,
    tax: Math.round((gross - net) * 100) / 100,
    priceBeforeGst: inclusive ? null : net,
  };
}

export const columns =
  "sku,name,category,brand,price_before_gst,gst_percentage,stock,unit,hsn_code,batch_number,expiry_date,description,image_url";

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (source[i + 1] === '"') {
        field += c;
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === "," || c === "\n") {
      row.push(field.trim());
      field = "";
      closed = false;
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (closed || c === '"') throw Error("Invalid quotation at record " + (rows.length + 1));
    else field += c;
  }
  if (quoted) throw Error("Unclosed quotation in the CSV.");
  return rows;
}

export function parseCatalog(text: string, existing: string[]) {
  const [header, ...rows] = parseCsv(text);
  if (header?.join(",") !== columns) throw Error("Use the template’s column names and order.");
  if (!rows.length || rows.length > 5000)
    throw Error("Select a file with 1 to 5,000 new products.");
  const seen = new Set(existing.map((s) => s.trim().toUpperCase()));
  return rows.map((row, index) => {
    const fail = (message: string) => {
      throw Error("Record " + (index + 2) + " · " + message);
    };
    if (row.length !== header.length) fail("Check column count. Quote values containing commas.");
    const [
      sku,
      name,
      category,
      brand,
      base,
      rate,
      stock,
      unit,
      hsn,
      batch,
      expiry,
      description,
      url,
    ] = row;
    if (!sku || !name || !category || !unit || !hsn)
      fail("SKU, name, category, unit and HSN are required.");
    if (seen.has(sku.toUpperCase()))
      fail("Duplicate SKU " + sku + ". Existing products cannot be overwritten.");
    seen.add(sku.toUpperCase());
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(base) || Number(base) <= 0)
      fail("Enter a positive pre-GST selling price.");
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(rate) || Number(rate) > 100)
      fail("Enter the GST percentage from 0 to 100.");
    if (!/^\d{1,9}$/.test(stock)) fail("Stock must be a whole number of zero or more.");
    if (
      expiry &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) ||
        !Number.isFinite(Date.parse(expiry)) ||
        new Date(expiry).toISOString().slice(0, 10) !== expiry)
    )
      fail("Use YYYY-MM-DD for the expiry date.");
    if (url && (!/^https:\/\//i.test(url) || !URL.canParse(url)))
      fail("Enter an HTTPS image URL or leave it blank.");
    return {
      sku,
      name,
      category,
      brand: brand || "Darsh Dental Depot",
      price_before_gst: Number(base),
      gst_percentage: Number(rate),
      selling_price: priceIncludingGst(Number(base), Number(rate)),
      stock: Number(stock),
      unit,
      hsn_code: hsn,
      batch_number: batch || null,
      expiry_date: expiry || null,
      description,
      images: url ? [url] : [],
      status: Number(stock) > 0 ? "active" : "out_of_stock",
      purchase_price: 0,
    };
  });
}
