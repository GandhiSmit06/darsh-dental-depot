"use client";
import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Search } from "lucide-react";
import Image from "next/image";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { hsnFamily, type ProductHint } from "@darsh/backend/product-lookup";

export function ProductLookup({
  name,
  initialHsn,
  hasImages,
  unchanged,
}: {
  name: string;
  initialHsn?: string;
  hasImages: boolean;
  unchanged: boolean;
}) {
  const query = name.trim();
  const [manual, setManual] = useState<string | null>(initialHsn || null);
  const [retry, setRetry] = useState(0);
  const [reply, setReply] = useState<{ key: string; result: ProductHint | null }>();
  const [choice, setChoice] = useState<{ key: string; src: string }>();
  const [broken, setBroken] = useState<string[]>([]);
  const ready =
    query.length >= 4 &&
    query.length <= 160 &&
    /[a-z]/i.test(query) &&
    !(unchanged && initialHsn && hasImages);
  const key = query + "|" + retry;
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const timeout = setTimeout(() => controller.abort(), 12500);
      let result: ProductHint | null = null;
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) throw Error("Sign in required");
        const res = await fetch("/api/products/lookup", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + data.session.access_token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name: query }),
          signal: controller.signal,
        });
        if (res.ok) result = await res.json();
      } catch {
        /* Manual entry and offline HSN matching still work. */
      } finally {
        clearTimeout(timeout);
      }
      if (active) setReply({ key, result });
    }, 850);
    let active = true;
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, key, ready]);
  const waiting = ready && reply?.key !== key;
  const result = ready && reply?.key === key ? reply.result : null;
  const family = result?.hsn ?? (!result && ready ? hsnFamily(query) : undefined);
  const photos = (result?.photos ?? []).filter((p) => !broken.includes(p.src));
  const selected = hasImages
    ? undefined
    : choice?.key === key
      ? photos.find((p) => p.src === choice.src)
      : photos.filter((p) => p.exact).length === 1
        ? photos.find((p) => p.exact)
        : undefined;
  const autoHsn = manual === null && family;
  const confirm = !!selected || !!autoHsn;
  return (
    <div className="col-span-2 min-w-0 space-y-2 rounded-2xl border border-border bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2 text-sm font-semibold">
        <span className="flex items-center gap-1.5">
          <Search className="size-4 text-primary" />
          Product lookup
        </span>
        {waiting ? (
          <span role="status" className="flex items-center gap-1 text-xs font-normal">
            <Loader2 className="size-4 animate-spin" />
            Searching…
          </span>
        ) : (
          ready && (
            <button
              className="text-xs text-primary underline"
              type="button"
              onClick={() => {
                setBroken([]);
                setRetry((n) => n + 1);
              }}
            >
              Search again
            </button>
          )
        )}
      </div>
      {!ready && !unchanged && (
        <p className="text-xs text-muted-foreground">
          Enter the brand and model above to find a photo and HSN.
        </p>
      )}
      {ready &&
        !waiting &&
        !hasImages &&
        (photos.length ? (
          <div className="space-y-1.5">
            {photos.map((photo) => (
              <div key={photo.src} className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={photo === selected}
                  onClick={() => setChoice({ key, src: photo === selected ? "" : photo.src })}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background p-2 text-left text-xs aria-pressed:border-primary aria-pressed:bg-primary/5"
                >
                  <Image
                    unoptimized
                    width={56}
                    height={56}
                    src={photo.src}
                    alt={photo.title}
                    referrerPolicy="no-referrer"
                    className="size-14 shrink-0 rounded-lg bg-white object-contain"
                    onError={() => setBroken((b) => [...b, photo.src])}
                  />
                  <span className="min-w-0 break-words">
                    {photo.title}
                    <span className="mt-1 block font-semibold text-primary">
                      {photo === selected ? "Selected · Remove" : "Use this photo"}
                    </span>
                  </span>
                </button>
                <a
                  href={photo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={"View " + photo.title + " on DentalStall"}
                  className="p-1"
                >
                  <ExternalLink className="size-4" />
                </a>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Photos from DentalStall. Uploading your own replaces this selection.
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {!result || result.photoOffline
              ? "Photo search unavailable."
              : "No matching photo found."}{" "}
            Try a shorter model name or upload a photo below.
          </p>
        ))}
      <input type="hidden" name="suggestedPhoto" value={selected?.src ?? ""} />
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-sm">
          HSN code *
          <Input
            name="hsnCode"
            inputMode="numeric"
            required
            pattern="[0-9]{4}([0-9]{2}){0,2}"
            title="Enter 4, 6 or 8 digits from your bill"
            placeholder="From supplier bill"
            value={manual ?? family?.code ?? ""}
            onChange={(e) => setManual(e.target.value)}
          />
        </label>
        <a
          className="mb-2 shrink-0 text-xs text-primary underline"
          target="_blank"
          rel="noopener noreferrer"
          href="https://services.gst.gov.in/services/searchhsnsac"
        >
          GST portal ↗
        </a>
      </div>
      {family && (
        <div className="text-xs text-muted-foreground">
          {autoHsn ? (
            "Suggested"
          ) : (
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => setManual(null)}
            >
              Use {family.code}
            </button>
          )}{" "}
          · {family.label} ·{" "}
          {result?.hsn?.online ? (
            <a
              href="https://hsnlookup.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              HSNLookup.in
            </a>
          ) : (
            "Local suggestion"
          )}
        </div>
      )}
      {ready && !waiting && !family && manual === null && (
        <p className="text-xs text-muted-foreground">
          No reliable HSN match. Use the code on your supplier bill.
        </p>
      )}
      {confirm && (
        <label className="flex items-start gap-2 text-xs leading-5">
          <input
            key={JSON.stringify([query, selected?.src, autoHsn && family?.code])}
            type="checkbox"
            required
            className="mt-1 size-4 shrink-0 accent-primary"
          />
          <span>
            {autoHsn ? "I checked the HSN against the supplier bill. " : ""}
            {selected ? "This photo matches and I have permission to use it." : ""}
          </span>
        </label>
      )}
    </div>
  );
}
