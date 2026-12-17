// A decorative layer only. Keep native cursors, hit testing and drag gestures intact.
(() => {
  const enabled = matchMedia(
    "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)",
  );
  let dispose;
  function sync() {
    dispose?.();
    if (!enabled.matches) return;
    const halo = document.createElement("div");
    halo.id = "depot-pointer";
    halo.setAttribute("aria-hidden", "true");
    document.body.append(halo);

    const controller = new AbortController();
    const listen = (event, fn) =>
      window.addEventListener(event, fn, {
        passive: true,
        capture: true,
        signal: controller.signal,
      });
    const controls =
      'a[href],button,summary,select,label[for],[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="option"],input:is([type=checkbox],[type=radio],[type=submit],[type=button])';
    const ignore =
      "textarea,[contenteditable]:not([contenteditable=false]),iframe,:disabled,[aria-disabled=true],[aria-busy=true]";
    let frame = 0,
      x = 0,
      y = 0,
      tx = 0,
      ty = 0,
      previous = 0,
      target,
      pulse;
    function hide() {
      cancelAnimationFrame(frame);
      frame = 0;
      target = null;
      halo.className = "";
      pulse?.cancel();
    }
    function draw(now) {
      // Time-based easing keeps the trail short on high refresh rate screens.
      const ease = 1 - Math.exp(-Math.max(1, now - previous) / 32);
      previous = now;
      x += (tx - x) * ease;
      y += (ty - y) * ease;
      const settled = Math.abs(tx - x) + Math.abs(ty - y) < 0.4;
      if (settled) {
        x = tx;
        y = ty;
      }
      halo.style.transform = "translate3d(" + x + "px," + y + "px,0)";
      frame = settled ? 0 : requestAnimationFrame(draw);
    }
    function move(e) {
      if (e.pointerType !== "mouse" || (e.buttons && !target)) return hide();
      const el = e.target;
      tx = e.clientX;
      ty = e.clientY;
      if (target !== el) {
        if (
          !(el instanceof Element) ||
          el.closest(ignore) ||
          (el.matches("input") && !el.matches(controls))
        )
          return hide();
        if (!target) {
          x = tx;
          y = ty;
        }
        target = el;
        halo.classList.add("visible-halo");
        halo.classList.toggle("over", !!el.closest(controls));
      }
      if (!frame) {
        previous = performance.now() - 16;
        frame = requestAnimationFrame(draw);
      }
    }
    listen("pointermove", move);
    listen("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !halo.classList.contains("over"))
        return hide();
      halo.classList.add("pressed");
      pulse?.cancel();
      pulse = halo.animate(
        [
          { transform: "scale(.8)", opacity: 0.7 },
          { transform: "scale(1.85)", opacity: 0 },
        ],
        { pseudoElement: "::after", duration: 360, easing: "ease-out" },
      );
    });
    listen("pointerup", () => halo.classList.remove("pressed"));
    listen("pointerout", (e) => {
      if (!e.relatedTarget) hide();
    });
    for (const event of [
      "pointercancel",
      "dragstart",
      "keydown",
      "blur",
      "visibilitychange",
      "scroll",
    ]) {
      listen(event, (e) => {
        if (event !== "blur" || e.target === window) hide();
      });
    }
    dispose = () => {
      controller.abort();
      hide();
      halo.remove();
    };
  }
  enabled.addEventListener("change", sync);
  sync();
})();
