import "server-only";
import { verifyStaffRequest } from "../site-content/auth";
import { rateLimit, tooManyRequests } from "../security/rate-limit";
import { hsnFamily, matchPhotos, searchTerms, type ProductHint } from "./product-lookup";

// Cache only the public directory, never a staff token or a draft product.
let directory: { codes: Map<string, string>; expires: number } | undefined;
async function getCodes() {
  if (directory && directory.expires > Date.now()) return directory.codes;
  const res = await fetch("https://hsnlookup.in/api/hsn.json", {
    signal: AbortSignal.timeout(5500),
    redirect: "error",
  });
  if (!res.ok) throw Error("HSN directory unavailable");
  const { data } = (await res.json()) as { data: { hsn: string; description: string }[] };
  const codes = new Map<string, string>();
  for (const item of data) {
    if (/^\d{8}$/.test(item.hsn) && typeof item.description === "string")
      codes.set(String(item.hsn), item.description.trim());
  }
  if (codes.size < 1000) throw Error("Incomplete HSN directory");
  directory = { codes, expires: Date.now() + 86400000 };
  return codes;
}
async function findPhotos(name: string) {
  const url = new URL("https://dentalstall.com/wp-json/wc/store/v1/products");
  url.searchParams.set("search", searchTerms(name));
  url.searchParams.set("per_page", "6");
  url.searchParams.set("_fields", "name,permalink,images");
  const res = await fetch(url, { signal: AbortSignal.timeout(6500), redirect: "error" });
  if (!res.ok) throw Error("Photo catalog unavailable");
  return matchPhotos(name, await res.json());
}

export async function searchProduct(request: Request) {
  const limit = rateLimit(request, "catalog-lookup", 180);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);
  const staff = await verifyStaffRequest(request);
  if (!staff.ok) return new Response(null, { status: staff.status });
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (name.length < 4 || name.length > 160 || !/[a-z]/i.test(name))
    return new Response(null, { status: 400 });
  const [codes, photos] = await Promise.all([
    getCodes().catch(() => null),
    findPhotos(name).catch(() => null),
  ]);
  const family = hsnFamily(name, codes ?? undefined);
  const result: ProductHint = { photos: photos ?? [], photoOffline: photos === null };
  if (family && (!codes || codes.has(family.code))) result.hsn = { ...family, online: !!codes };
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
