"use client";
import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { shopApi, type ShopProduct } from "@/lib/api";
import { priceIncludingGst, quotePrice } from "@darsh/backend/catalog";

export function ProductPricing({ product }: { product?: ShopProduct | null }) {
  const [cost, setCost] = useState("");
  const [canSaveCost, setCanSaveCost] = useState<boolean | null>(null);
  const [changedCost, setChangedCost] = useState(false);
  const [rate, setRate] = useState(String(product?.gstPercentage ?? ""));
  const [entry, setEntry] = useState<{ kind: "cost" | "net" | "gross"; value: string }>(() =>
    product
      ? product.priceBeforeGst == null
        ? { kind: "gross", value: String(product.price ?? product.sellingPrice) }
        : { kind: "net", value: String(product.priceBeforeGst) }
      : { kind: "cost", value: "" },
  );
  const [changedPrice, setChangedPrice] = useState(!product);
  useEffect(() => {
    let active = true;
    shopApi
      .getProductCost(product?._id)
      .then((result) => {
        if (!active) return;
        setCanSaveCost(result !== null);
        if (result) setCost(String(result.cost || ""));
      })
      .catch(() => {
        if (active) setCanSaveCost(false);
      });
    return () => {
      active = false;
    };
  }, [product?._id]);
  const automatic = entry.kind === "cost";
  const gross = entry.kind === "gross";
  const amount = automatic ? cost : entry.value;
  const quote = quotePrice(amount, rate, gross);
  const reference = cost && rate !== "" ? priceIncludingGst(Number(cost), Number(rate)) : null;
  const profit = quote && cost ? quote.net - Number(cost) : null;
  const edit = (kind: "net" | "gross" | "cost", value: string) => {
    setEntry({ kind, value });
    setChangedPrice(true);
  };
  const money = {
    type: "number",
    min: "0.01",
    max: "999999999.99",
    step: "0.01",
    inputMode: "decimal" as const,
    placeholder: "0.00",
  };
  return (
    <fieldset className="col-span-2 min-w-0 space-y-3 rounded-2xl border border-border bg-muted/25 p-3.5">
      <legend className="px-1 text-sm font-semibold">Pricing per unit</legend>
      <div className="grid grid-cols-2 gap-3">
        <label className="min-w-0 text-sm">
          Purchase price (₹)
          <Input
            {...money}
            min="0"
            disabled={canSaveCost === null}
            name={canSaveCost && changedCost ? "costInput" : undefined}
            value={cost}
            onChange={(e) => {
              setCost(e.target.value);
              setChangedCost(true);
            }}
          />
        </label>
        <label className="min-w-0 text-sm">
          GST (%) *
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            step="0.01"
            name="gst"
            required
            value={rate}
            onChange={(e) => {
              setRate(e.target.value);
              setChangedPrice(true);
            }}
            placeholder="Enter rate"
          />
        </label>
      </div>
      <div className="text-xs text-muted-foreground">
        {canSaveCost === false
          ? "Purchase price is for calculation only and won’t be saved."
          : "Enter your cost before GST. Only staff can see it."}
        {reference !== null && (
          <span className="mt-1 block font-medium text-foreground">
            Cost with GST ₹{reference.toFixed(2)}
          </span>
        )}
      </div>
      <label className="block text-sm">
        Selling price before GST (₹)
        <Input
          {...money}
          required={!gross}
          value={gross ? (quote?.net.toFixed(2) ?? "") : amount}
          onChange={(e) => edit("net", e.target.value)}
        />
      </label>
      <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
        <label className="block text-sm font-semibold">
          Final doctor price including GST (₹) *
          <Input
            {...money}
            className="mt-1 bg-background text-lg font-bold md:text-lg"
            required
            value={gross ? entry.value : (quote?.gross.toFixed(2) ?? "")}
            onChange={(e) => edit("gross", e.target.value)}
          />
        </label>
        <p className="mt-1 text-xs text-muted-foreground">
          {gross
            ? "Your final price stays fixed when GST changes."
            : "Type a final price here to override the calculation."}
        </p>
        {quote && (
          <output className="mt-2 flex flex-wrap justify-between gap-1 text-sm">
            <span>GST ₹{quote.tax.toFixed(2)}</span>
            {profit !== null && (
              <strong className={profit < 0 ? "text-destructive" : "text-foreground"}>
                {profit < 0 ? "Loss" : "Profit"} before GST ₹{Math.abs(profit).toFixed(2)}
              </strong>
            )}
          </output>
        )}
      </div>
      {!automatic && cost && (
        <button
          type="button"
          className="text-xs font-semibold text-primary underline"
          onClick={() => edit("cost", "")}
        >
          Use purchase price + GST
        </button>
      )}
      <input type="hidden" name="priceEntry" value={amount} />
      <input type="hidden" name="inclusive" value={String(gross)} />
      <input type="hidden" name="priceChanged" value={String(changedPrice)} />
    </fieldset>
  );
}
