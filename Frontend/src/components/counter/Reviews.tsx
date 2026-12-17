import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
type Review = { id: string; rating: number; comment: string | null };
export function Reviews({ product, uid }: { product: string; uid: string }) {
  const [rows, set] = useState<Review[]>([]),
    [rating, rate] = useState(""),
    [text, write] = useState(""),
    [busy, wait] = useState(false),
    [message, notice] = useState(""),
    [version, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    void supabase
      .from("reviews")
      .select("id,rating,comment")
      .eq("product_id", product)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (live) {
          if (error) notice("Reviews unavailable.");
          else set(data || []);
        }
      });
    return () => {
      live = false;
    };
  }, [product, version]);
  async function send() {
    wait(true);
    try {
      const { error } = await supabase.from("reviews").insert({
        user_id: uid,
        product_id: product,
        rating: Number(rating),
        comment: text.trim(),
      });
      if (error) {
        notice(
          error.code === "23505"
            ? "You already reviewed this product."
            : error.code === "42501"
              ? "Only doctors with a paid, delivered order can review this product."
              : "Could not save your review.",
        );
        return;
      }
      notice("Review published.");
      write("");
      rate("");
      refresh((v) => v + 1);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="desk">
      <summary>Verified clinic reviews</summary>
      {rows.map((r) => (
        <div className="item" key={r.id}>
          {"★".repeat(r.rating)}
          <p className="break-words">{r.comment}</p>
        </div>
      ))}
      <p>
        One review after payment and delivery. Visible to other signed-in users. Keep personal
        information out.
      </p>
      <select aria-label="Product rating" value={rating} onChange={(e) => rate(e.target.value)}>
        <option value="">Rate this product</option>
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {"★".repeat(n)}
          </option>
        ))}
      </select>
      <textarea
        className="my-2 w-full"
        maxLength={400}
        placeholder="Share your experience"
        value={text}
        onChange={(e) => write(e.target.value)}
      />
      <button type="button" disabled={!rating || busy} onClick={send}>
        Publish review
      </button>
      <p role="status">{message}</p>
    </details>
  );
}
