import { samples } from "@darsh/backend/site-content/samples";
import { buildSiteDataScript, getSiteData } from "@darsh/backend/site-content/site-data";

/** Data for the marketing pages' scripts (window.DDD): settings, lists and live products. */
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("format") === "training")
    return Response.json(samples(), { headers: { "Cache-Control": "no-store" } });
  if (new URL(request.url).searchParams.get("format") === "json") {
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
