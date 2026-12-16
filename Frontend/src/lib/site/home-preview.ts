import type { getSiteData } from "@darsh/backend/site-content/site-data";

type Data = Awaited<ReturnType<typeof getSiteData>>;
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const count = (n: number) => n.toLocaleString("en-IN") + (n === 1 ? " product" : " products");

// Paint the first viewport while the browser receives the rest of the catalogue.
// Keep navigation templates empty so subsequent visits always use refreshed stock.
export function homePreview(html: string, data: Data) {
  const { products } = data;
  const brands = new Map<string, number>();
  let samples = 0;
  for (const p of products) {
    brands.set(p.brand, (brands.get(p.brand) ?? 0) + 1);
    if ("sample" in p && p.sample) samples++;
  }
  const label = samples
    ? `${products.length - samples} shop products · ${count(samples)} for training only`
    : data.catalogAvailable
      ? `${count(products.length)} · ${brands.size} ${brands.size === 1 ? "brand" : "brands"}`
      : "Stock updates unavailable";
  const tiles = [...brands]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b, "en"))
    .map(
      ([brand, n]) =>
        `<a class="maker-tile" href="/products?brand=${encodeURIComponent(brand)}"><strong>${escape(brand)}</strong><span>${count(n)} ↗</span></a>`,
    )
    .join("");
  html = html
    .replace(
      '<div id="catalogMode"></div>',
      () =>
        `<div id="catalogMode"><span>${label}</span><a href="/?trial=1">Try the 2,000-item catalogue ↗</a></div>`,
    )
    .replace('id="brandRail"></div>', () => `id="brandRail">${tiles}</div>`);
  const p =
    products.find((p) => p.stock !== "out" && p.featured) ??
    products.find((p) => p.stock !== "out");
  if (!p) return html;
  const sample = "sample" in p && p.sample;
  const url = (sample ? "/products?item=" : "/products/") + encodeURIComponent(p.id);
  return html.replace(
    '<div id="spotlight"></div>',
    () =>
      `<div id="spotlight"><a id="focusProduct" href="${url}"><img referrerpolicy="no-referrer" fetchpriority="high" src="${escape(p.img)}" alt=""><div><small>${sample ? "Training · " : ""}${escape(p.brand)}</small><strong>${escape(p.name)}</strong><b>₹${Number(p.price).toLocaleString("en-IN")} ↗</b></div></a></div>`,
  );
}
