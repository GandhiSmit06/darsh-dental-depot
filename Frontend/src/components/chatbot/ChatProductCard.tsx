"use client";

import React, { useState } from "react";
import { ShoppingCart, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { doctorApi } from "@/lib/api";

interface ChatProductCardProps {
  product: {
    id: string;
    _id?: string;
    name: string;
    brand?: string;
    sku?: string;
    price: number;

    stock?: number;
    image?: string;
    imageUrl?: string;
    category?: string;
  };
}

export function ChatProductCard({ product }: ChatProductCardProps) {
  const { user } = useAuth();
  const [isAdding, setIsAdding] = useState(false);
  const [added, setAdded] = useState(false);

  const price = product.price;
  const productId = product._id || product.id;
  const inStock = (product.stock ?? 0) > 0;
  const imageUrl = product.imageUrl || product.image || "/site/assets/img/brand/logo-mark-512.png";

  const handleAddToCart = async () => {
    if (!user || !productId) {
      toast.error("Please log in with your doctor account to add items to your clinic cart");
      return;
    }

    if (user.role !== "doctor") {
      toast.error("Cart ordering is available for registered doctor accounts");
      return;
    }

    setIsAdding(true);
    try {
      await doctorApi.addToCart(productId, 1);
      setAdded(true);
      toast.success(`Added ${product.name} to clinic cart!`);
      setTimeout(() => setAdded(false), 2500);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add item to cart");
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-background/95 dark:bg-gradient-to-br dark:from-card dark:to-background border border-border/80 dark:border-white/10 shadow-xs hover:border-primary/40 dark:hover:border-primary/50 transition-all text-xs">
      <img
        decoding="async"
        src={imageUrl}
        alt={product.name}
        className="h-12 w-12 rounded-lg object-contain border border-border/60 dark:border-white/10 shrink-0 bg-muted dark:bg-background"
        onError={(e) => {
          if (!e.currentTarget.src.endsWith("/brand/logo-mark-512.png"))
            e.currentTarget.src = "/site/assets/img/brand/logo-mark-512.png";
        }}
      />

      <div className="flex-1 min-w-0">
        <a
          href={"/products/" + encodeURIComponent(product.id)}
          className="block font-bold text-foreground hover:underline leading-tight"
        >
          {product.name}
        </a>
        <div className="text-[11px] text-muted-foreground dark:text-muted-foreground mt-0.5 truncate">
          {product.sku || product.brand || "Darsh Dental Depot"}
        </div>
        <div className="flex flex-wrap items-center gap-1 mt-1">
          <span className="font-extrabold text-primary dark:text-primary text-sm">
            ₹{price.toFixed(2)}
          </span>
          <Badge
            variant="outline"
            className={`text-[9px] px-1.5 py-0 h-4 font-semibold ${
              inStock
                ? "border-emerald-500/30 text-emerald-600 bg-emerald-500/10 dark:border-primary/40 dark:text-primary dark:bg-primary/15"
                : "border-rose-500/30 text-rose-600 bg-rose-500/10 dark:border-rose-500/40 dark:text-rose-400 dark:bg-rose-500/15"
            }`}
          >
            {inStock ? product.stock + " available" : "Out of Stock"}
          </Badge>
        </div>
      </div>

      {user?.role === "doctor" && (
        <Button
          size="sm"
          disabled={isAdding || !inStock}
          onClick={handleAddToCart}
          className={`h-8 px-2.5 text-xs font-bold rounded-lg shrink-0 gap-1 transition-all ${
            added
              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
              : "bg-primary hover:bg-primary/90 dark:bg-primary dark:hover:bg-primary text-white dark:text-primary-foreground shadow-xs"
          }`}
        >
          {isAdding ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : added ? (
            <>
              <Check className="h-3.5 w-3.5" /> Added
            </>
          ) : (
            <>
              <ShoppingCart className="h-3.5 w-3.5" /> Add
            </>
          )}
        </Button>
      )}
    </div>
  );
}
