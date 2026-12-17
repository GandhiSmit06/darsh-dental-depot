import { useState } from "react";
import { supabase } from "@/lib/supabase";
type Item = {
  name: string;
  sku: string;
  qty: string;
  rate: string;
  batch: string;
  expiry: string;
  gst: string;
  id: string;
};
export type Sheet = { supplier: string; date: string; reference: string; items: Item[] };
export function ReadList({
  goods,
  apply,
  purchase = false,
}: {
  goods: { id: string; name: string; sku?: string }[];
  apply: (sheet: Sheet) => void;
  purchase?: boolean;
}) {
  const [sheet, set] = useState<Sheet>(),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  async function scan(file: File) {
    wait(true);
    warn("");
    set(undefined);
    try {
      if (file.size > 12000000) throw Error();
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const image = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.86),
      );
      if (!image) throw Error();
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/read-list", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + data.session?.access_token,
          "Content-Type": "image/jpeg",
        },
        body: image,
      });
      if (!res.ok) throw Error();
      const doc: Sheet = await res.json();
      if (!doc.items.length) throw Error();
      const norm = (s?: string) => s?.trim().toLowerCase();
      for (const row of doc.items) {
        const matches = goods.filter((g) =>
          row.sku ? norm(g.sku) === norm(row.sku) : row.name && norm(g.name) === norm(row.name),
        );
        row.id = matches.length === 1 ? matches[0].id : "";
      }
      set(doc);
    } catch {
      warn(
        "Could not read the photo. Try a clearer image under 12 MB or enter the items manually.",
      );
    } finally {
      wait(false);
    }
  }
  const chosen = sheet?.items.filter((i) => i.id) || [];
  return (
    <details className="desk desk-box">
      <summary>{purchase ? "Scan supplier bill" : "Scan handwritten list"}</summary>
      <p>
        Choosing a photo sends it to Gemini for transcription. Cover patient, bank and personal
        details first. Up to 40 items. Check every line against the original.
      </p>
      <input
        type="file"
        disabled={busy}
        accept="image/jpeg,image/webp,image/png"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void scan(f);
          e.target.value = "";
        }}
      />
      <p role="status">{busy ? "Reading photo…" : error}</p>
      {sheet && (
        <>
          {purchase && (
            <p>
              {sheet.supplier} · {sheet.reference} · {sheet.date}
            </p>
          )}
          {sheet.items.map((i, index) => (
            <div key={index} className="item">
              <strong>
                {i.name} {i.sku} × {i.qty || "?"}
              </strong>
              {purchase && (
                <p>
                  Rate {i.rate || "?"} · GST {i.gst || "?"} · Batch {i.batch || "?"} · Expiry{" "}
                  {i.expiry || "?"}
                </p>
              )}
              <select
                aria-label={"Match " + i.name}
                value={i.id}
                onChange={(e) =>
                  set({
                    ...sheet,
                    items: sheet.items.map((r) => (r === i ? { ...i, id: e.target.value } : r)),
                  })
                }
              >
                <option value="">Skip or choose a product</option>
                {goods.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.sku} · {g.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <p>
            Skipped {sheet.items.length - chosen.length}.{" "}
            {purchase
              ? "Check batch, GST and expiry in Products. Scanning never overwrites product details."
              : ""}
          </p>
          <button
            type="button"
            className="hot"
            disabled={!chosen.length}
            onClick={() => {
              apply({ ...sheet, items: chosen });
              set(undefined);
            }}
          >
            Use {chosen.length} in draft
          </button>
        </>
      )}
    </details>
  );
}
