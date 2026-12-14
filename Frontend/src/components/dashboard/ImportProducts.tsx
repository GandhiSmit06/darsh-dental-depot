"use client";
import { useState } from "react";
import { columns, parseCatalog } from "@darsh/backend/catalog";
import { supabase } from "@/lib/supabase";
import { siteContentApi } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function ImportProducts({
  existing,
  onImported,
}: {
  existing: string[];
  onImported: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState<ReturnType<typeof parseCatalog>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function preview(file?: File) {
    setProducts([]);
    setError("");
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 4 * 1024 * 1024)
        throw Error("Split this file into batches smaller than 4 MB.");
      setProducts(parseCatalog(await file.text(), existing));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check the CSV file.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.from("products").insert(products);
      if (error) {
        setError(
          error.code === "23505"
            ? "A SKU already exists. Refresh the list and check the file."
            : error.message,
        );
        return;
      }
      void siteContentApi.refreshPublicSite();
      toast.success(products.length + " products imported.");
      setOpen(false);
      setProducts([]);
      onImported();
    } catch {
      setError("Refresh the catalog to check the result before trying again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          setOpen(value);
          setProducts([]);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">Import CSV</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-auto">
        <DialogHeader>
          <DialogTitle>Import new products</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Add up to 5,000 new SKUs in a UTF-8 CSV. Existing products stay unchanged. Enter selling
          prices before GST, percentages as numbers and expiry dates as YYYY-MM-DD.
        </p>
        <a
          download="darsh-products.csv"
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(columns + "\r\n")}
          className="text-primary underline"
        >
          Download the blank CSV template
        </a>
        <input
          aria-label="Select CSV"
          className="w-full text-sm file:mr-3 file:rounded-lg file:bg-muted file:p-2"
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(e) => void preview(e.target.files?.[0])}
        />
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {products.length > 0 && (
          <div className="text-sm">
            <p className="font-semibold">{products.length} new products · Prices including GST</p>
            {products.slice(0, 5).map((p) => (
              <div key={p.sku} className="flex justify-between gap-2 border-b py-2">
                <span className="truncate">
                  {p.sku} · {p.name}
                </span>
                <span>₹{p.selling_price.toFixed(2)}</span>
              </div>
            ))}
            {products.length > 5 && <small>Showing the first five products</small>}
          </div>
        )}
        <Button disabled={busy || !products.length} onClick={save}>
          {busy
            ? "Working…"
            : products.length
              ? "Publish " + products.length + " products"
              : "Choose a CSV to preview"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
