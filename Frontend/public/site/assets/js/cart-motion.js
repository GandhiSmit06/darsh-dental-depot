function center(el) {
  if (!el) return;
  const r = el.getBoundingClientRect(),
    x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  if (r.width && el.contains(document.elementFromPoint(x, y))) return { x, y };
}

// Shared by the storefront and portal. Keep the original label in flow.
export function cartMotion(button) {
  if (!button.isConnected) return;
  const label = document.createElement("span"),
    style = getComputedStyle(button);
  const old = button.style.position;
  if (style.position === "static") button.style.position = "relative";
  label.textContent = "\u2713 Added";
  label.setAttribute("role", "status");
  label.style.cssText =
    "position:absolute;inset:0;border-radius:inherit;display:grid;place-content:center;pointer-events:none;z-index:2;white-space:nowrap";
  label.style.background = "#a0e3cb";
  label.style.color = "#102f2e";
  label.style.fontSize = Math.min(parseFloat(style.fontSize), button.clientWidth / 4.7) + "px";
  button.append(label);
  setTimeout(() => {
    label.remove();
    button.style.position = old;
  }, 780);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !label.animate) return;
  label.animate(
    [
      { opacity: 0.95, scale: ".99" },
      { opacity: 1, scale: "1" },
    ],
    150,
  );
  const target = [...document.querySelectorAll("[data-cart-target],#cartBtn")].find(center);
  const image = button
    .closest(
      ".clinic-product,[role=dialog],.depot-product-grid,.p-card,.practice-product,[data-chat-product]",
    )
    ?.querySelector("img");
  const a = center(image),
    b = center(target?.querySelector("svg")) || center(target);
  if (!a || !b || !image.naturalWidth || image.currentSrc.includes("logo-mark")) return;
  const dx = b.x - a.x,
    dy = b.y - a.y,
    arc = Math.min(98, Math.hypot(dx, dy) * 0.23);
  const tile = new Image();
  tile.src = image.currentSrc;
  tile.alt = "";
  tile.style.cssText =
    "position:fixed;left:0;top:0;width:56px;height:56px;object-fit:contain;padding:4px;box-sizing:border-box;background:white;border-radius:16px;box-shadow:0 5px 20px #05292233;pointer-events:none;z-index:2147483646";
  const frames = Array.from({ length: 21 }, (_, i) => {
    const t = i / 20,
      bend = 4 * t * (1 - t) * arc;
    const x = a.x - 28 + dx * t + (dy > 0 ? -bend : 0),
      y = a.y - 28 + dy * t - (dy > 0 ? 0 : bend);
    return {
      transform: "translate3d(" + x + "px," + y + "px,0) scale(" + (1 - 0.84 * t) + ")",
      opacity: Math.min(1, t * 12, (1 - t) * 8),
    };
  });
  const flight = tile.animate(frames, { duration: 550, easing: "cubic-bezier(.25,.55,.45,1)" });
  document.body.append(tile);
  flight.oncancel = () => tile.remove();
  flight.onfinish = () => {
    tile.remove();
    if (!target.isConnected) return;
    target
      .querySelector("svg")
      ?.animate(
        [{ translate: "0 0" }, { translate: "0 -4px", scale: "1.14" }, { translate: "0 0" }],
        220,
      );
    target
      .querySelector("b,#cartBadge")
      ?.animate([{ scale: "1" }, { scale: "1.3" }, { scale: "1" }], 225);
  };
}
