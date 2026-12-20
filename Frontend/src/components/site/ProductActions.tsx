"use client";
import { useSyncExternalStore } from "react";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { doctorApi, getLocalWishlist } from "@/lib/api";
import { cartMotion } from "../../../public/site/assets/js/cart-motion";

const adding = new Set<string>();
export async function addProduct(
  button: HTMLButtonElement,
  id: string,
  quantity = 1,
  expectedPrice?: number,
) {
  if (adding.has(id)) return false;
  adding.add(id);
  try {
    await doctorApi.addToCart(id, quantity, expectedPrice);
  } catch (error) {
    adding.delete(id);
    throw error;
  }
  setTimeout(() => adding.delete(id), 780);
  try {
    cartMotion(button);
  } catch {
    /* Cart already saved on browsers without animation support. */
  }
  return true;
}

function subscribe(sync: () => void) {
  window.addEventListener("ddd_wishlist_updated", sync);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener("ddd_wishlist_updated", sync);
    window.removeEventListener("storage", sync);
  };
}

const saving = new Set<string>();
export function WishlistButton({
  id,
  name,
  className,
  onRemove,
  signIn,
}: {
  id: string;
  name: string;
  className: string;
  onRemove?: () => void;
  signIn?: () => void;
}) {
  const saved = useSyncExternalStore(
    subscribe,
    () => !signIn && getLocalWishlist().some((w) => w.productId === id),
    () => false,
  );
  async function toggle(button: HTMLButtonElement) {
    if (signIn) return signIn();
    if (saving.has(id)) return;
    saving.add(id);
    try {
      if (saved) await doctorApi.removeFromWishlist(id);
      else await doctorApi.addToWishlist(id);
    } catch {
      toast.error("Could not update wishlist");
      return;
    } finally {
      saving.delete(id);
    }
    toast.success(saved ? "Removed from wishlist" : "Saved to wishlist");
    if (saved) onRemove?.();
    const heart = button.querySelector("svg");
    if (
      !heart?.animate ||
      !button.isConnected ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    heart.animate(
      (saved ? [1, 0.78, 1] : [0.85, 1.32, 0.95, 1.08, 1]).map((scale) => ({ scale })),
      { duration: saved ? 235 : 480, easing: "ease-out" },
    );
    if (saved) return;
    button.animate(
      [
        { boxShadow: "0 0 0 #ff3b5c00" },
        { boxShadow: "0 0 16px #ff3b5c66" },
        { boxShadow: "0 0 0 #ff3b5c00" },
      ],
      490,
    );
    const r = button.getBoundingClientRect();
    for (const [x, y] of [
      [-24, -15],
      [-10, -30],
      [12, -26],
      [26, -9],
      [20, 14],
    ]) {
      const dot = heart.cloneNode(true) as SVGElement;
      dot.setAttribute("class", "wishlist-spark");
      dot.style.cssText =
        "position:fixed;pointer-events:none;z-index:99999;width:8px;height:8px;left:" +
        (r.left + r.width / 2 - 4) +
        "px;top:" +
        (r.top + r.height / 2 - 4) +
        "px";
      document.body.append(dot);
      const burst = dot.animate(
        [
          { transform: "scale(.5)" },
          { opacity: 1, offset: 0.32 },
          {
            transform: "translate(" + x + "px," + y + "px) rotate(" + x + "deg) scale(.55)",
            opacity: 0,
          },
        ],
        { duration: 510, easing: "ease-out" },
      );
      burst.onfinish = burst.oncancel = () => dot.remove();
    }
  }
  return (
    <Button
      className={className}
      variant="outline"
      size="icon"
      aria-label={(saved ? "Remove from wishlist: " : "Add to wishlist: ") + name}
      aria-pressed={saved}
      onClick={(e) => void toggle(e.currentTarget)}
    >
      <Heart className="wishlist-heart" size={16} />
    </Button>
  );
}
