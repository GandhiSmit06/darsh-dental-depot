import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const asset = (name) =>
  readFileSync(new URL("../public/site/assets/js/" + name, import.meta.url), "utf8");

function storefront(preview, storage = new Map()) {
  const context = createContext({
    URL,
    URLSearchParams,
    location: new URL("https://example.org/"),
    window: {},
    document: {
      documentElement: { hasAttribute: (name) => preview && name === "data-training" },
      addEventListener() {},
      getElementById() {
        return null;
      },
      querySelector() {
        return null;
      },
      title: "Storefront",
    },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
    DDD: {
      wa: () => "#",
      brands: [],
      categories: [{ id: "live", name: "Live" }],
      products: [
        { id: "p1", name: "Shop product", brand: "Actual", cat: "live", price: 100, available: 3 },
      ],
      product(id) {
        return this.products.find((p) => p.id === id);
      },
      money: (n) => "₹" + n,
      catName: (slug) => slug,
    },
  });
  if (preview) runInContext(asset("trial-products.js"), context);
  runInContext(asset("main.js"), context);
  runInContext(asset("store.js"), context);
  return runInContext(
    "({ DDD, Shop, Cart, shopURL, productURL, productCard, buildFooter })",
    context,
  );
}

test("practice has 2,000 distinct product and SKU identifiers, every item is reachable by both facets", () => {
  const { DDD, Shop, productURL } = storefront(true);
  assert.equal(DDD.products.length, 2000);
  assert.equal(new Set(DDD.products.map((p) => p.sku)).size, 2000);
  assert.equal(new Set(DDD.products.map((p) => p.name)).size, 2000);
  assert.equal(Shop.makers.length, 54);
  assert.equal(Shop.categories.size, 19);
  for (const p of DDD.products) {
    assert.equal(DDD.product(p.id), p);
    assert.ok(p.id.startsWith("trial-"));
    assert.ok(Shop.categories.get(p.cat).items.includes(p));
    assert.ok(Shop.brandCounts.get(p.brand) > 0);
    assert.ok(p.price > 0 && p.available >= 0);
    assert.equal(productURL(p), "/products?trial=1&item=" + p.id);
    assert.match(
      p.img,
      /^https:\/\/r2dkmedia\.dentalkart\.com\/media\/catalog\/product\/(?:ctlp\/)?[\w-]\/[\w-]\//,
    );
  }
});

test("search matches brand names and multi-word product searches without partial brand links", () => {
  const { Shop, DDD, shopURL } = storefront(true);
  const items = DDD.products.filter(Shop.match("3m ESPE"));
  assert.equal(items.length, Shop.brandCounts.get("3M ESPE"));
  assert.ok(items.every((p) => p.brand === "3M ESPE"));
  assert.ok(DDD.products.filter(Shop.match("filtek 3M")).length > 0);
  assert.equal(shopURL("/products", { brand: "3M ESPE" }), "/products?trial=1&brand=3M+ESPE");
  assert.equal(shopURL("/products", { cat: "endo" }), "/products?trial=1&cat=endo");
});

test("practice cart never replaces guest or doctor items and offers no checkout link", () => {
  for (const doctor of [false, true]) {
    const storage = new Map(
      doctor
        ? [
            ["ddd_current_user_id", "abc"],
            ["ddd_portal_role", "doctor"],
          ]
        : [],
    );
    const live = storefront(false, storage);
    live.Cart.write({ p1: 2 });
    const trial = storefront(true, storage);
    assert.notEqual(trial.Cart.key, live.Cart.key);
    assert.equal(trial.Cart.count(), 0);
    const p = trial.DDD.products[0];
    trial.Cart.write({ [p.id]: 1 });
    assert.equal(trial.Cart.count(), 1);
    assert.equal(live.Cart.count(), 2);
    assert.equal(live.DDD.product(p.id), undefined);
    assert.equal(trial.DDD.product("p1"), undefined);
    assert.doesNotMatch(trial.buildFooter(), /id="reviewCart"/);
    assert.doesNotMatch(trial.productCard(p), /wa\.me|\/doctor/);
    assert.equal(live.productURL(live.DDD.product("p1")), "/products/p1");
  }
});

test("default training listings are visible but excluded from real carts", () => {
  const shop = storefront(false);
  const item = {
    ...shop.DDD.products[0],
    id: "trial-123",
    sample: true,
    stock: "in",
    img: "/example.png",
  };
  shop.DDD.products.push(item);
  assert.equal(shop.productURL(item), "/products?item=trial-123");
  assert.match(shop.productCard(item), /Training/);
  assert.doesNotMatch(shop.productCard(item), /data-add|wa\.me/);
  assert.equal(shop.Cart.add(item.id), false);
  shop.Cart.write({ p1: 2, [item.id]: 1 });
  assert.equal(shop.Cart.count(), 2);
  assert.equal(shop.Cart.read()[item.id], undefined);
});

test("photo index has complete descriptors, rejects weak matches and detects changed images", () => {
  const read = (file) => readFileSync(new URL("../public/photo/" + file, import.meta.url));
  const { photoKey, rankPhotos, descriptor } = runInContext(
    read("match.js").toString() + ";({photoKey,rankPhotos,descriptor})",
    createContext({}),
  );
  const bytes = read("index.bin");
  const offset = 4 + bytes.readUInt32LE();
  const keys = JSON.parse(bytes.subarray(4, offset));
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.length > 0);
  assert.equal(bytes.length, offset + 512 * keys.length);
  assert.notEqual(photoKey("id", "/old"), photoKey("id", "/new"));
  const items = keys.map((id, i) => ({
    id,
    vector: descriptor(bytes.subarray(offset + i * 512, offset + (i + 1) * 512)),
  }));
  assert.ok(items.every((item) => item.vector.norm > 0));
  assert.equal(rankPhotos([items[0].vector], items)[0].id, keys[0]);
  assert.equal(rankPhotos([descriptor(new Uint8Array(512))], items).length, 0);
  const close = [1, 2].map((id) => ({ id, vector: descriptor([9, 5]) }));
  assert.equal(rankPhotos([descriptor([1, 0])], close).length, 0);
});
