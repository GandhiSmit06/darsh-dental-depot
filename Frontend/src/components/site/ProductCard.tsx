"use client";
import { Reviews } from "../counter/Reviews";
import Link from "next/link";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Heart, Plus, Expand } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { doctorApi } from "@/lib/api";
import { Button } from "@/components/ui/button";

export interface ProductCardProps {
  product: {
    id?: string;
    _id?: string;
    name: string;
    brand: string;
    sku?: string;
    price?: number;
    sellingPrice?: number;
    discountPrice?: number;
    stock: number;
    imageUrl?: string;
    image?: string;
    images?: string[];
    description?: string;
    rating: number;
    reviewCount: number;
  };
  onAdd?: () => Promise<void>;
  onWishlist?: () => Promise<void>;
}
export function ProductCard({ product: p, onAdd, onWishlist }: ProductCardProps) {
  const { user } = useAuth();
  const [zoom, toggle] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = (p._id || p.id)!;
  const sample = id.startsWith("trial-");
  const original = p.sellingPrice ?? p.price ?? 0;
  const price =
    p.discountPrice && p.discountPrice > 0 && p.discountPrice < original
      ? p.discountPrice
      : original;
  const canShop = !user || user.role === "doctor";
  async function add() {
    setBusy(true);
    try {
      if (onAdd) await onAdd();
      else {
        await doctorApi.addToCart(id);
        toast.success("Added to cart");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to add product");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="clinic-product group relative flex min-w-0 flex-col rounded-2xl border border-border bg-card p-3 transition-colors hover:border-primary">
      <Dialog
        onOpenChange={(open) => {
          toggle(false);
          if (open && user) {
            try {
              const key = "recent." + user._id;
              const old: string[] = JSON.parse(localStorage.getItem(key) || "[]");
              localStorage.setItem(
                key,
                JSON.stringify([id, ...old.filter((i) => i !== id)].slice(0, 8)),
              );
            } catch {
              /* Storage is optional. */
            }
          }
        }}
      >
        <DialogTrigger
          aria-label={"Preview " + p.name}
          className="absolute left-5 top-5 z-10 rounded-full border bg-card p-2"
        >
          <Expand size={17} />
        </DialogTrigger>
        <DialogContent className="max-h-[88dvh] w-[94vw] overflow-auto rounded-3xl">
          <DialogTitle className="pr-7">{p.name}</DialogTitle>
          <DialogDescription>
            {p.brand} · {p.sku} · {sample ? "Training" : "Shop"} · ₹{price.toFixed(2)}
          </DialogDescription>
          <div className="overflow-auto max-h-[45dvh] rounded-2xl bg-white">
            <button
              type="button"
              aria-label="Zoom product image"
              aria-pressed={zoom}
              className={zoom ? "w-[180%] cursor-zoom-out" : "w-full cursor-zoom-in"}
              onClick={() => toggle(!zoom)}
            >
              <img
                alt={p.name}
                className="w-full object-contain"
                src={
                  p.imageUrl ||
                  p.image ||
                  p.images?.[0] ||
                  "/site/assets/img/brand/logo-mark-512.png"
                }
              />
            </button>
          </div>
          {p.description && <p className="text-sm">{p.description}</p>}
          {!sample && canShop && (
            <Button disabled={!p.stock || busy} onClick={add}>
              {p.stock ? "Add to cart" : "Out of stock"}
            </Button>
          )}
          {!sample && user?.role === "doctor" && <Reviews product={id} uid={user._id} />}
        </DialogContent>
      </Dialog>
      {!sample && onWishlist && (
        <Button
          variant="outline"
          size="icon"
          className="absolute right-5 top-5 z-10 rounded-full"
          aria-label={"Update wishlist for " + p.name}
          onClick={() => void onWishlist()}
        >
          <Heart className="wishlist-heart" />
        </Button>
      )}
      <Link
        prefetch={sample ? false : undefined}
        href={sample ? "/products?item=" + encodeURIComponent(id) : "/products/" + id}
        className="block flex-1"
      >
        <div className="aspect-[4/3] overflow-hidden rounded-xl bg-white p-4">
          <img
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            src={
              p.imageUrl || p.image || p.images?.[0] || "/site/assets/img/brand/logo-mark-512.png"
            }
            alt=""
            className="size-full object-contain"
          />
        </div>
        <div className="px-1 py-4">
          <small className="text-muted-foreground">
            {sample && "Training · "}
            {[p.brand, p.sku].filter(Boolean).join(" · ")}
          </small>
          <h3 className="mt-1 font-heading font-semibold leading-snug group-hover:underline">
            {p.name}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {p.stock ? p.stock + " available" : "Out of stock"}
            {p.reviewCount > 0 ? " · ★ " + p.rating.toFixed(1) : ""}
          </p>
        </div>
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
        <div>
          <b className="text-lg">₹{price.toFixed(2)}</b>
          <small className="block text-muted-foreground">
            {sample ? "Sample price" : "Incl. GST"}
          </small>
        </div>
        {sample ? (
          <a
            className="text-sm font-semibold underline"
            href={"/products?item=" + encodeURIComponent(id)}
          >
            View details
          </a>
        ) : (
          canShop && (
            <Button className="rounded-full" disabled={!p.stock || busy} onClick={add}>
              <Plus />
              {busy ? "Adding…" : "Add to cart"}
            </Button>
          )
        )}
      </div>
    </article>
  );
}
