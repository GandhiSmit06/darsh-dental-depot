import { test } from "node:test";
import assert from "node:assert/strict";
import { columns, parseCatalog, priceIncludingGst } from "./catalog.ts";
const line = 'A1,"Burs, fine",Tools,Test,123.45,5,20,PCS,12345678,,2027-02-28,"Line 1\nLine 2",';
const csv = "\ufeff" + columns + "\r\n" + line;
test("CSV accepts quoted fields and preserves the pre-tax selling price", () => {
  const [p] = parseCatalog(csv, []);
  assert.equal(p.name, "Burs, fine");
  assert.equal(p.selling_price, 129.62);
  assert.equal(p.price_before_gst, 123.45);
  assert.equal(priceIncludingGst(0.1, 5), 0.11);
  assert.equal(priceIncludingGst(125, 0), 125);
});
test("Invalid prices, dates, missing rates and duplicate SKUs stop the entire import", () => {
  assert.throws(() => parseCatalog(csv, ["a1"]), /Duplicate/);
  assert.throws(() => parseCatalog(csv + "\n" + line, []), /Duplicate/);
  for (const invalid of [
    csv.replace(",5,", ",,"),
    csv.replace("123.45", "-1"),
    csv.replace("02-28", "02-29"),
  ])
    assert.throws(() => parseCatalog(invalid, []));
});
test("Catalog imports 5000 distinct SKUs", () => {
  const rows = Array.from({ length: 5000 }, (_, i) => line.replace("A1", "P" + i));
  assert.equal(parseCatalog([columns, ...rows].join("\n"), []).length, 5000);
});
