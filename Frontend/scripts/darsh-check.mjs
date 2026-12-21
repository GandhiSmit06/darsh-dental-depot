// Run with Node 24 from Frontend. No credentials or network required.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { catalogue } from "../src/lib/darsh-ai/search.ts";
import { validate, doctorLanguage } from "../src/lib/darsh-ai/plan.ts";
assert.equal(doctorLanguage("મને બે પેકેટ જોઈએ છે", "gu"), "en");
assert.equal(doctorLanguage("मेरा ऑर्डर कहाँ है?", "hi"), "en");
assert.equal(doctorLanguage("Give answer in Gujarati", "gu"), "gu");
assert.equal(doctorLanguage("ગુજરાતીમાં જવાબ આપો", "gu"), "gu");
assert.equal(doctorLanguage("Do you support Hindi?", "keep"), "en");
assert.equal(doctorLanguage("Track my order", "keep", "gu"), "gu");
assert.equal(doctorLanguage("हिंदी में बताओ", "hi", "gu"), "hi");
assert.equal(doctorLanguage("Back to English", "en", "hi"), "en");
const window = {};
runInNewContext(
  readFileSync(new URL("../public/site/assets/js/trial-products.js", import.meta.url), "utf8"),
  { window },
);
const { brands, rows, types } = window.trialProducts;
const alg = {
  name: "Zhermack Tropicalgin Alginate Powder Impression Material",
  sku: "DDD-C3827C",
  stock: 11,
};
const filtek = { name: "3M ESPE Filtek Z250 XT Composite", sku: "DDD-3M-001", stock: 23 };
const items = [
  alg,
  filtek,
  ...rows.map(([type, brand, name]) => ({
    name,
    brand: brands[brand],
    category: types[type][1],
    sample: true,
    stock: 1,
  })),
];
const rank = catalogue(items);
for (const term of [
  "ceramic tropical region alginate powder impression material",
  "ઝેરમેક એલ્જિનેટ",
  "મને બે પેકેટ alginate જોઈએ છે",
  "जर्मैक एल्जिनेट",
  "zermack tropicalgine",
  "zhermak alginaet",
  "DDD-C3827C",
])
  assert.equal(rank(term)[0], alg, term);
for (const term of ["3m filtech", "three em composite", "DDD-3M-001", "3M कंपोजिट"])
  assert.equal(rank(term)[0], filtek, term);
assert.equal(rank("3m composite shade a2").includes(filtek), false);
assert.equal(rank("unlistedxyz").length, 0);
for (const intent of [
  "profit",
  "bill",
  "suppliers",
  "newProduct",
  "sales",
  "stock",
  "dues",
  "purchase",
  "drop",
  "__proto__",
])
  assert.throws(() => validate({ intent }, "doctor"));
for (const quantity of [0, -1, 2.5, 1001, "1"])
  assert.throws(() => validate({ intent: "cart", items: [{ name: "a", quantity }] }, "doctor"));
const cart = [
  { name: "gloves", quantity: 3 },
  { name: "alginate", quantity: 2 },
];
assert.deepEqual(validate({ intent: "cart", items: cart }, "doctor").items, cart);
assert.equal(
  validate({ intent: "profit", lang: "gu", period: "month" }, "shop_owner").period,
  "month",
);
for (const [transcript, count] of [
  ["Show 3M composite", 1],
  ["3 boxes of 3M composite", 3],
])
  assert.equal(
    validate(
      { intent: "cart", transcript, items: [{ name: "3M composite", quantity: 3 }] },
      "doctor",
    ).items[0].quantity,
    count,
  );
console.log("Darsh search and permissions passed across", items.length, "products");
