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
    // The furthest sample is 12 * 9px from the tip. Never repaint a full viewport.
    const tail = document.createElement("canvas");
    tail.className = "dp-tail";
    const ratio = Math.round(256 * Math.min(2, window.devicePixelRatio || 1)) / 256;
    tail.width = tail.height = 256 * ratio;
    const ctx = tail.getContext("2d");
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 48;
    const brush = sprite.getContext("2d");
    if (!ctx || !brush) {
      root.remove();
      return;
    }
    root.append(tail);
    let dark;
    function updateBrush() {
      const theme = document.documentElement.classList.contains("dark");
      if (dark === theme) return;
      dark = theme;
      // Rasterize the same gradient and glow just once per theme.
      const colors = getComputedStyle(root);
      const fill = brush.createLinearGradient(0, 34, 0, 14);
      fill.addColorStop(0, colors.getPropertyValue("--jade").trim());
      fill.addColorStop(0.65, colors.getPropertyValue("--ice").trim());
      fill.addColorStop(1, "white");
      brush.clearRect(0, 0, 48, 48);
      brush.shadowColor = colors.getPropertyValue("--glow").trim();
      brush.shadowBlur = 12;
      brush.fillStyle = fill;
      brush.beginPath();
      brush.arc(24, 24, 10, 0, Math.PI * 2);
      brush.fill();
    }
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
    const drops = Array.from({ length: 12 }, () => ({ x: 0, y: 0 }));
    let pending,
      frame = 0,
      previous = 0,
      x = 0,
      y = 0,
      px = 0,
      py = 0,
      target,
      control,
      bounds;
    function hide() {
      pending = null;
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
      if (pending) {
        const el = pending;
        pending = null;
        if (el !== target && !enter(el)) return hide();
      }
      if (!target?.isConnected) return hide();
      updateBrush();
      const dt = Math.min(64, Math.max(1, now - previous));
      previous = now;
      const ease = 1 - Math.exp(-dt / 35);
      px += (x - px) * ease;
      py += (y - py) * ease;
      let ax = x,
        ay = y;
      const follow = dt / (dt + 8);
      ctx.resetTransform();
      ctx.clearRect(0, 0, tail.width, tail.height);
      tail.style.transform = translate(x - 128, y - 128);
      for (let i = 0; i < drops.length; i++) {
        const drop = drops[i];
        const dx = drop.x - ax,
          dy = drop.y - ay;
        const gap = Math.hypot(dx, dy);
        const step = Math.min(1 - follow, 9 / Math.max(1, gap));
        drop.x = ax + dx * step;
        drop.y = ay + dy * step;
        const scale = (1 - i / 13) * Math.min(1, gap / 6);
        if (scale > 0.01) {
          const sx = ((scale + (gap * step) / 10) * ratio) / gap,
            sy = (scale * ratio) / gap;
          ctx.setTransform(
            dx * sx,
            dy * sx,
            -dy * sy,
            dx * sy,
            (128 + (drop.x + ax) / 2 - x) * ratio,
            (128 + (drop.y + ay) / 2 - y) * ratio,
          );
          ctx.globalAlpha = i < 6 ? 0.62 : 0.36;
          ctx.drawImage(sprite, -12, -12, 24, 24);
        }
        ax = drop.x;
        ay = drop.y;
      }
      if (!bounds) {
        lens.style.transform = translate(px - 18, py - 18);
      }
      if (Math.abs(ax - x) + Math.abs(ay - y) + Math.abs(px - x) + Math.abs(py - y) > 0.35)
        frame = requestAnimationFrame(draw);
      else {
        ctx.resetTransform();
        ctx.clearRect(0, 0, tail.width, tail.height);
        if (!bounds) lens.style.transform = translate(x - 18, y - 18);
      }
    }
    // Coalesce pointer events and read all geometry before touching styles.
    function enter(el) {
      if (
        !(el instanceof Element) ||
        el.closest(ignore) ||
        (el.matches("input") && !el.matches(controls))
      )
        return false;
      const styleCursor = getComputedStyle(el).cursor;
      const cursor = styleCursor.split(",").pop().trim();
      if (!["auto", "default", "pointer"].includes(cursor)) return false;
      const next = el.closest(controls);
      const rect = next !== control ? next?.getBoundingClientRect() : null;
      const glints = rect && bounds ? orbit.getAnimations({ subtree: true }) : [];
      const radius = rect ? getComputedStyle(next).borderRadius : "50%";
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
      if (!styleCursor.includes("darsh-tip.svg"))
        target.setAttribute("data-depot-cursor", cursor === "pointer" ? "link" : "arrow");
      if (!root.classList.contains("dp-on")) root.classList.add("dp-on");
      if (next !== control) {
        control = next;

        bounds =
          rect && rect.width >= 26 && rect.width <= 290 && rect.height >= 22 && rect.height <= 78
            ? rect
            : null;
        root.classList.toggle("dp-lock", !!bounds);
        if (bounds) {
          lens.style.transform = translate(bounds.x, bounds.y);
          for (const anim of glints)
            if (anim.animationName?.startsWith("depot-")) anim.currentTime = 0;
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
        lens.style.borderRadius = bounds ? radius : "50%";
      }
      return true;
    }
    function move(e) {
      if (e.pointerType !== "mouse" || (e.buttons && !control)) return hide();
      if (!pending && e.target === target && e.clientX === x && e.clientY === y) return;
      pending = e.target;
      x = e.clientX;
      y = e.clientY;
      if (!frame) {
        previous = performance.now() - 16;
        frame = requestAnimationFrame(draw);
      }
    }
    listen("pointermove", move);
    listen("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return hide();
      // A click can arrive before the next animation frame.
      if (pending) {
        cancelAnimationFrame(frame);
        draw(performance.now());
      }
      if (!target) return;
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
