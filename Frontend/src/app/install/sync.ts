import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { liveCatalog } from "@/lib/api";

// Sync purchase intentions only. Never trust prices, images or stock from another device.
const id = z.string().uuid();
const qty = z.number().int().positive().max(1000);
const schemas = {
  cart: z.array(z.object({ productId: id, quantity: qty })).max(50),
  wishlist: z.array(z.object({ productId: id })).max(1000),
  lists: z
    .array(
      z.object({
        name: z.string().max(160),
        remind: z.string().max(20),
        items: z.record(id, qty),
        prices: z.record(id, z.number().nonnegative()),
      }),
    )
    .max(200),
};
export async function sync(uid: string, kind: keyof typeof schemas, upload: boolean) {
  const key = { cart: "ddd_cart_", wishlist: "ddd_wishlist_", lists: "supplies." }[kind] + uid;
  const local = localStorage.getItem(key);
  const table = supabase.from("ddd_saved");
  const { data, error } = await table
    .select("id,items")
    .eq("owner_id", uid)
    .eq("kind", kind)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const source = upload ? JSON.parse(local || "[]") : data?.items;
  if (!source?.length) return upload ? "No local items to save." : "No saved copy yet.";
  const label = kind === "lists" ? "clinic lists" : kind;
  const parsed = schemas[kind].parse(source);
  if (upload) {
    if (
      !confirm("Save " + parsed.length + " entries from this device as your latest " + label + "?")
    )
      return "Cancelled.";
    const result = await table.insert({ owner_id: uid, kind, items: parsed });
    if (result.error) throw result.error;
    return "Saved. Choose Restore on your other device.";
  }
  let next: unknown = parsed;
  if (kind !== "lists") {
    const products = new Map((await liveCatalog()).map((p) => [p._id, p]));
    const entries = z.array(z.object({ productId: id, quantity: qty.optional() })).parse(parsed);
    if (new Set(entries.map((x) => x.productId)).size !== entries.length) throw Error();
    if (entries.some((x) => !products.has(x.productId)))
      return "A saved product is no longer listed. Your device is unchanged.";
    next = entries.map(({ productId, quantity }) => {
      const p = products.get(productId)!;
      return {
        productId,
        name: p.name,
        price: p.price ?? p.sellingPrice,
        stock: p.stock,
        imageUrl: p.imageUrl,
        brand: p.brand,
        ...(kind === "cart"
          ? { quantity, cartItemId: "cart-" + productId }
          : { wishlistItemId: "wish-" + productId, rating: p.rating, reviewCount: p.reviewCount }),
      };
    });
  }
  if (
    (await supabase.auth.getSession()).data.session?.user.id !== uid ||
    localStorage.getItem(key) !== local
  )
    throw Error();
  if (
    !confirm(
      "Restore " +
        parsed.length +
        " entries? This replaces this device’s " +
        label +
        ". Existing entries will be saved in your account first. Close other shopping tabs before continuing.",
    )
  )
    return "Cancelled.";
  const previous = schemas[kind].parse(JSON.parse(local || "[]"));
  if (previous.length) {
    // Keep the remote copy last. One insert, no deletion or automatic retry.
    const result = await table.insert([
      { owner_id: uid, kind, items: previous },
      { owner_id: uid, kind, items: parsed },
    ]);
    if (result.error) throw result.error;
  }
  if (localStorage.getItem(key) !== local || localStorage.getItem("ddd_current_user_id") !== uid)
    throw Error();
  localStorage.setItem(key, JSON.stringify(next));
  return "Restored. Reopen your dashboard to review.";
}
