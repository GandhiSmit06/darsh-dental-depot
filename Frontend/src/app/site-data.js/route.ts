import { navigationPages } from "@/lib/site/handler";
import { getContentOverrides, getCatalogProducts } from "@darsh/backend/site-content/content";
import { samples } from "@darsh/backend/site-content/samples";
import { buildSiteDataScript, getSiteData } from "@darsh/backend/site-content/site-data";

/** Data for the marketing pages' scripts (window.DDD): settings, lists and live products. */
export async function GET(request: Request) {
  const format = new URL(request.url).searchParams.get("format");
  if (format === "photo") {
    const live = await getCatalogProducts();
    if (!live) return Response.json({ error: "Stock unavailable" }, { status: 503 });
    const rows = [...live, ...samples()];
    return Response.json(
      rows.map(({ id, img, brand, name, price, available }) => ({
        id,
        img,
        brand,
        name,
        price,
        available,
        sample: id.startsWith("trial-"),
      })),
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (format === "boot") {
    const saved = getContentOverrides();
    const [script, pages] = await Promise.all([
      buildSiteDataScript(saved),
      saved.then(navigationPages),
    ]);
    return new Response(script + "\nDDD.pages=" + JSON.stringify(pages) + ";", {
      headers: {
        "content-type": "application/javascript; charset=utf-8",
        "cache-control": "no-cache",
      },
    });
  }
  if (format === "stock") {
    const { products, categories, catalogAvailable } = await getSiteData();
    return Response.json(
      {
        products: products.filter((p) => !("sample" in p)),
        categories,
        catalogAvailable,
        showSamples: process.env.DARSH_TRIAL_CATALOGUE !== "off",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (format === "training")
    return Response.json(samples(), { headers: { "Cache-Control": "no-store" } });
  if (format === "json") {
    const { products, categories, catalogAvailable } = await getSiteData();
    return Response.json(
      { products, categories, catalogAvailable },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  return new Response(await buildSiteDataScript(), {
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-cache",
    },
  });
}
