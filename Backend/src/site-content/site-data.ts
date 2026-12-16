import "server-only";
import { samples } from "./samples";

import {
  getCatalogProducts,
  getContentOverrides,
  resolveList,
  resolveSettings,
  slugify,
} from "./content";
import { defaultSettings, type Category } from "./defaults";

export async function getSiteData(saved = getContentOverrides()) {
  const [overrides, catalog] = await Promise.all([saved, getCatalogProducts()]);
  const practice = samples();
  const products = [...(catalog ?? []), ...practice];
  const configured = resolveList(overrides, "categories");

  // Show every category that has products; configured cards supply the
  // name/image/blurb when their id matches the product category slug.
  const byId = new Map(configured.map((c) => [slugify(c.id), c]));
  for (const p of practice)
    if (!byId.has(p.cat))
      byId.set(p.cat, { id: p.cat, name: p.category, img: p.img, blurb: "Training products" });
  const usedIds = [...new Set(products.map((p) => p.cat))];
  const categories: Category[] = usedIds.map((id) => {
    const c = byId.get(id);
    if (c) return { ...c, id };
    const items = products.filter((p) => p.cat === id);
    return {
      id,
      name: id.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
      img: items[0]?.img ?? "",
      blurb: `${items.length} product${items.length === 1 ? "" : "s"} in stock`,
    };
  });

  const settings = resolveSettings(overrides);
  const data = {
    ...settings,
    directions:
      settings.mapsQuery === defaultSettings.mapsQuery
        ? "https://www.google.com/maps/dir//FF-10%2F11,+Darsh+Dental+Depot,+Vraj+Vihar+Complex,+Char+rasta,+opp.+Kachhia+patel+wadi,+Shiyabaug,+Vadodara,+Gujarat+390001/data=!4m6!4m5!1m1!4e2!1m2!1m1!1s0x395fc50752550793:0xff8cbe3bb9f64be5"
        : "https://www.google.com/maps/search/?api=1&query=" +
          encodeURIComponent(settings.mapsQuery),
    categories,
    brands: resolveList(overrides, "brands"),
    testimonials: resolveList(overrides, "testimonials"),
    faqs: resolveList(overrides, "faqs"),
    catalogAvailable: catalog !== null,
    products,
  };

  return data;
}

export async function buildSiteDataScript(saved = getContentOverrides()): Promise<string> {
  return serializeSiteData(await getSiteData(saved));
}

export function serializeSiteData(data: Awaited<ReturnType<typeof getSiteData>>) {
  const js = `const DDD = JSON.parse(${JSON.stringify(JSON.stringify(data))});
DDD.money = n => '₹' + Number(n).toLocaleString('en-IN');
DDD.off = p => p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
DDD.wa = text => 'https://wa.me/' + DDD.phoneRaw + '?text=' + encodeURIComponent(text);
DDD.catName = id => (DDD.categories.find(c => c.id === id) || {}).name || id;
DDD.byCategory = id => DDD.products.filter(p => p.cat === id);
DDD.featured = () => DDD.products.filter(p => p.featured);
const catalogIndex = new Map(DDD.products.map(p => [p.id, p]));
DDD.product = id => catalogIndex.get(id);
`;

  return js;
}
