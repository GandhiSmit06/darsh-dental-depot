import { test } from "node:test";
import assert from "node:assert/strict";
import { columns, parseCatalog, priceIncludingGst, quotePrice } from "./catalog.ts";
import { hsnFamily, matchPhotos, searchTerms } from "./product-lookup.ts";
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

test("Cost, tax, markup and a manual doctor quote stay distinct", () => {
  assert.deepEqual(quotePrice("850", "5", false), {
    net: 850,
    gross: 892.5,
    tax: 42.5,
    priceBeforeGst: 850,
  });
  assert.deepEqual(quotePrice("1050", "5", true), {
    net: 1000,
    gross: 1050,
    tax: 50,
    priceBeforeGst: null,
  });
  assert.equal(quotePrice("1050", "18", true).gross, 1050);
  assert.equal(quotePrice("0.10", "5", true).gross, 0.1);
  assert.equal(quotePrice("120", "0", true).net, 120);
  for (const pair of [
    ["", "5"],
    ["0", "5"],
    ["100", ""],
    ["100", "101"],
    ["2.555", "1"],
    ["NaN", "5"],
  ])
    assert.equal(quotePrice(...pair, true), null);
});
test("HSN suggestions stay specific to the material and reject unrelated items", () => {
  assert.equal(hsnFamily("3M ESPE Filtek Z250 XT Composite").code, "30064000");
  assert.equal(hsnFamily("Dental floss").code, "33062000");
  assert.equal(hsnFamily("Zhermack Tropicalgin alginate").code, "34070090");
  for (const name of [
    "Filtek dispenser",
    "Dental wax knife",
    "Unknown material",
    "Dental floss and toothpaste",
  ])
    assert.equal(hsnFamily(name), undefined);
});
test("Online directory matches only an unambiguous goods description", () => {
  const codes = new Map([
    ["90184100", "Dental drill"],
    ["90184900", "Other"],
  ]);
  assert.equal(hsnFamily("Example dental drill", codes).code, "90184100");
  assert.equal(hsnFamily("Other product", codes), undefined);
  codes.set("90184101", "Dental drill");
  assert.equal(hsnFamily("Example dental drill", codes), undefined);
});
test("Photo matching distinguishes pack, model and shade and limits allowed links", () => {
  const name = "3M ESPE Filtek Z250 XT Composite";
  assert.equal(searchTerms(name), "filtek z250");
  const row = (title, id) => ({
    name: title,
    permalink: "https://dentalstall.com/product/test/",
    images: [{ src: "https://dentalstall.com/wp-content/uploads/" + id + ".jpg" }],
  });
  const results = matchPhotos(name, [
    row("3M Filtek Z350 XT", 0),
    row("Filtek Z250 XT Kit", 1),
    row("Filtek Z250 XT Restorative Syringe", 2),
    { ...row(name, 3), images: [{ src: "https://example.invalid/other.jpg" }] },
  ]);
  assert.deepEqual(
    results.map((r) => r.exact),
    [true, false],
  );
  assert.equal(matchPhotos(name + " A2", [row(name + " A3", 4)])[0].exact, false);
  assert.deepEqual(matchPhotos(name, null), []);
});
