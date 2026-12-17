(() => {
  const enabled = matchMedia(
    "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)",
  );
  let dispose;
  function sync() {
    dispose?.();
    if (!enabled.matches) return;
    const root = document.createElement("div");
    root.id = "depot-pointer";
    root.setAttribute("aria-hidden", "true");
    document.body.append(root);
    function layer(name, parent = root) {
      const node = document.createElement("div");
      node.className = name;
      parent.append(node);
      return node;
    }
    const tail = layer("dp-tail");
    const lens = layer("dp-lens");
    const orbit = layer("dp-orbit", lens);
    layer("dp-glint", orbit);
    const burst = layer("dp-burst");
    for (let i = 0; i < 6; i++) {
      const star = layer("dp-glint", burst);
      star.style.setProperty("--angle", i * 60 + 15 + "deg");
    }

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
    const translate = (x, y) => "translate3d(" + x + "px," + y + "px,0)";
    // A fixed number of translucent droplets stretches into one tapered wake.
    const drops = Array.from({ length: 12 }, () => ({ node: layer("dp-drop", tail), x: 0, y: 0 }));
    let frame = 0,
      previous = 0,
      x = 0,
      y = 0,
      px = 0,
      py = 0,
      target,
      control,
      bounds;
    function hide() {
      if (!target && !frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
      target?.removeAttribute("data-depot-cursor");
      target = control = bounds = null;
      lens.style.width = lens.style.height = lens.style.borderRadius = "";
      root.className = "";
    }
    function draw(now) {
      frame = 0;
      if (!target?.isConnected) return hide();
      const dt = Math.min(64, Math.max(1, now - previous));
      previous = now;
      const ease = 1 - Math.exp(-dt / 35);
      px += (x - px) * ease;
      py += (y - py) * ease;
      let ax = x,
        ay = y;
      const follow = dt / (dt + 8);
      for (const [i, drop] of drops.entries()) {
        const dx = drop.x - ax,
          dy = drop.y - ay;
        const gap = Math.hypot(dx, dy);
        const step = Math.min(1 - follow, 9 / Math.max(1, gap));
        drop.x = ax + dx * step;
        drop.y = ay + dy * step;
        const scale = (1 - i / 13) * Math.min(1, gap / 6);
        drop.node.style.transform =
          translate((drop.x + ax) / 2, (drop.y + ay) / 2) +
          " rotate(" +
          Math.atan2(dy, dx) +
          "rad) scale(" +
          (scale + (gap * step) / 10) +
          "," +
          scale +
          ")";
        ax = drop.x;
        ay = drop.y;
      }
      if (!bounds) {
        lens.style.transform = translate(px - 18, py - 18);
      }
      if (Math.abs(ax - x) + Math.abs(ay - y) + Math.abs(px - x) + Math.abs(py - y) > 0.35)
        frame = requestAnimationFrame(draw);
      else {
        for (const drop of drops) drop.node.style.transform = "scale(0)";
        if (!bounds) lens.style.transform = translate(x - 18, y - 18);
      }
    }
    function move(e) {
      if (e.pointerType !== "mouse" || (e.buttons && !control)) return hide();
      const el = e.target;
      x = e.clientX;
      y = e.clientY;
      if (target !== el) {
        if (
          !(el instanceof Element) ||
          el.closest(ignore) ||
          (el.matches("input") && !el.matches(controls))
        )
          return hide();
        const cursor = getComputedStyle(el).cursor.split(",").pop().trim();
        if (!["auto", "default", "pointer"].includes(cursor)) return hide();
        if (!target) {
          lens.style.transform = translate(x - 18, y - 18);
          px = x;
          py = y;
          for (const drop of drops) {
            drop.x = x;
            drop.y = y;
          }
        }
        target?.removeAttribute("data-depot-cursor");
        target = el;
        target.setAttribute("data-depot-cursor", cursor === "pointer" ? "link" : "arrow");
        root.classList.add("dp-on");
        const next = el.closest(controls);
        if (next !== control) {
          control = next;
          const rect = control?.getBoundingClientRect();
          bounds =
            rect && rect.width >= 26 && rect.width <= 290 && rect.height >= 22 && rect.height <= 78
              ? rect
              : null;
          root.classList.toggle("dp-lock", !!bounds);
          if (bounds) {
            lens.style.transform = translate(bounds.x, bounds.y);
            // Replay the glint when moving straight between adjacent controls.
            for (const anim of orbit.getAnimations({ subtree: true })) {
              if (anim.animationName?.startsWith("depot-")) anim.currentTime = 0;
            }
          } else {
            orbit.animate(
              [
                { opacity: 0, scale: 0.65 },
                { opacity: 1, scale: 1 },
              ],
              { duration: 180, easing: "ease-out" },
            );
          }
          lens.style.width = bounds ? bounds.width + "px" : "36px";
          lens.style.height = bounds ? bounds.height + "px" : "36px";
          lens.style.borderRadius = bounds ? getComputedStyle(control).borderRadius : "50%";
        }
      }
      if (!frame) {
        previous = performance.now() - 16;
        frame = requestAnimationFrame(draw);
      }
    }
    listen("pointermove", move);
    listen("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !target) return hide();
      burst.style.transform = translate(e.clientX, e.clientY);
      for (const animation of burst.getAnimations({ subtree: true })) animation.cancel();
      burst.animate(
        [
          { transform: "scale(.2)", opacity: 1 },
          { transform: "scale(2.7)", opacity: 0 },
        ],
        { pseudoElement: "::before", duration: 440, easing: "ease-out" },
      );
      for (const [i, star] of Array.from(burst.children).entries()) {
        const rotation = "rotate(" + star.style.getPropertyValue("--angle") + ") ";
        star.animate(
          [
            { transform: rotation + "translateY(6px) scale(.2)", opacity: 1 },
            { transform: rotation + "translateY(25px) scale(1)", opacity: 1, offset: 0.38 },
            {
              transform: rotation + "translateY(" + (i % 2 ? 38 : 48) + "px) scale(0)",
              opacity: 0,
            },
          ],
          { duration: 490, easing: "ease-out" },
        );
      }
      root.classList.add("dp-down");
    });
    listen("pointerup", () => root.classList.remove("dp-down"));
    listen("pointerout", (e) => {
      if (!e.relatedTarget) hide();
    });
    listen("blur", (e) => {
      if (e.target === window) hide();
    });
    for (const event of [
      "pointercancel",
      "dragstart",
      "keydown",
      "visibilitychange",
      "scroll",
      "resize",
      "pagehide",
    ])
      listen(event, hide);
    dispose = () => {
      controller.abort();
      hide();
      root.remove();
    };
  }
  enabled.addEventListener("change", sync);
  sync();
})();
