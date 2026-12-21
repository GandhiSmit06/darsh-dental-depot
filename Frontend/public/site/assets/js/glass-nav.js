// Both the storefront and the dashboards use this controller.
// Units are CSS pixels and seconds. Each axis keeps its velocity on interruption.
const motion = { stiffness: 405, damping: 33, stretch: 0.00013, dragThreshold: 5 };
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
function spring() {
  return { value: 0, speed: 0, goal: 0 };
}
function advance(axis, seconds, instant) {
  // Substeps keep the same damping on 60/120 Hz displays and after a missed frame.
  const steps = Math.ceil(seconds * 180);
  const dt = seconds / steps;
  for (let i = 0; i < steps; i++) {
    const force = motion.stiffness * (axis.goal - axis.value) - motion.damping * axis.speed;
    axis.speed += force * dt;
    axis.value += axis.speed * dt;
  }
  if (instant || (Math.abs(axis.goal - axis.value) < 0.015 && Math.abs(axis.speed) < 0.25)) {
    axis.value = axis.goal;
    axis.speed = 0;
    return false;
  }
  return true;
}

let nextId = 0;
// One small displacement texture per visible rail, rebuilt only when its size changes.
// The curved rim samples inward more strongly than the almost flat centre.
function glassOptics(bar) {
  if (
    !window.chrome ||
    !window.SVGFEDisplacementMapElement ||
    !CSS.supports("backdrop-filter", 'url("#lens")') ||
    matchMedia("(prefers-reduced-transparency: reduce), (forced-colors: active)").matches ||
    navigator.connection?.saveData ||
    navigator.deviceMemory <= 2
  )
    return;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const id = "depot-optics-" + ++nextId;
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
  svg.innerHTML = `<defs><filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feImage width="100%" height="100%" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="16" xChannelSelector="R" yChannelSelector="G"/>
  </filter></defs>`;
  document.body.append(svg);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const resize = new ResizeObserver(() => {
    const w = Math.round(bar.offsetWidth / 2),
      h = Math.round(bar.offsetHeight / 2);
    if (!ctx || !w || !h || (canvas.width === w && canvas.height === h)) return;
    canvas.width = w;
    canvas.height = h;
    const data = ctx.createImageData(w, h);
    const radius = h / 2;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - clamp(x + 0.5, radius, w - radius);
        const dy = y + 0.5 - radius;
        const distance = Math.hypot(dx, dy);
        const strength = (86 * Math.pow(clamp(distance / radius, 0, 1), 3)) / Math.max(1, distance);
        const offset = (y * w + x) * 4;
        data.data[offset] = 128 - (x - w / 2) * 0.1 - dx * strength;
        data.data[offset + 1] = 128 - dy * (strength + 0.65);
        data.data[offset + 3] = 255;
      }
    ctx.putImageData(data, 0, 0);
    svg.querySelector("feImage").setAttribute("href", canvas.toDataURL());
    bar.style.setProperty("--rail-optics", `url("#${id}")`);
  });
  resize.observe(bar);
  return () => {
    resize.disconnect();
    svg.remove();
    bar.style.removeProperty("--rail-optics");
  };
}

/** @param {HTMLElement} bar */
export function installGlassNavigation(bar) {
  const tabs = Array.from(bar.querySelectorAll(":scope > [data-tab]"));
  const events = new AbortController();
  const { signal } = events;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = matchMedia("(max-width:1080px)");
  const disposeOptics = glassOptics(bar);
  let press,
    lit,
    suppressClick = false,
    frame = 0,
    previous = 0,
    boxes = [],
    ready = false;
  const center = spring(),
    width = spring(),
    bend = spring(),
    depth = spring();
  const current = () =>
    tabs.find((t) => t.getAttribute("aria-expanded") === "true") ||
    tabs.find((t) => t.matches('[aria-current="page"]'));
  const property = (key, value) => bar.style.setProperty("--" + key, value);
  const measure = () =>
    tabs.map((t) => ({ x: t.offsetLeft + t.offsetWidth / 2, w: t.offsetWidth }));
  const nearest = (x) =>
    boxes.reduce((best, b, i) => (Math.abs(b.x - x) < Math.abs(boxes[best].x - x) ? i : best), 0);

  function draw() {
    const stretch = reduce.matches ? 0 : bend.value;
    const pressure = reduce.matches ? 0 : depth.value;
    const size = Math.max(1, width.value + Math.abs(stretch) + pressure * 3);
    const left = clamp(center.value - size / 2, 2, barWidth - size - 2);
    property("lens-x", left.toFixed(2) + "px");
    property("lens-size", size.toFixed(2) + "px");
    property("lens-height", (1 + pressure * 0.085 - Math.abs(stretch) * 0.003).toFixed(3));
    property("tilt", clamp(-stretch * 0.16, -5, 5).toFixed(2) + "deg");
    property(
      "shine",
      clamp(press ? ((press.point - left) / size) * 100 : 34 - stretch * 0.7, 10, 90).toFixed(1) +
        "%",
    );
    property("contact", (left + size / 2).toFixed(2) + "px");
    for (const [i, tab] of tabs.entries()) {
      tab.toggleAttribute("data-covered", Math.abs(boxes[i].x - (left + size / 2)) < size / 2);
    }
  }
  let barWidth = 0;
  function tick(now) {
    frame = 0;
    const dt = previous ? clamp((now - previous) / 1000, 0.001, 0.04) : 1 / 60;
    previous = now;
    const instant = reduce.matches;
    const moving = advance(center, dt, instant || press?.drag);
    const sizing = advance(width, dt, instant);
    if (!press?.drag) bend.goal = clamp(center.speed * motion.stretch * width.value, -31, 31);
    else if (now - press.time > 40) bend.goal = 0;
    const stretching = advance(bend, dt, instant);
    const pressing = advance(depth, dt, instant);
    draw();
    if (moving || sizing || stretching || pressing) schedule();
    else previous = 0;
  }
  function schedule() {
    if (!frame && ready) frame = requestAnimationFrame(tick);
  }
  function target(index) {
    center.goal = boxes[index].x;
    width.goal = boxes[index].w;
    schedule();
  }
  function light(tab) {
    const changed = lit !== tab;
    const flip = changed && ready && mobile.matches && !reduce.matches && !press && tab;
    const icons = flip ? tabs.map((t) => t.querySelector("svg")).filter(Boolean) : [];
    const before = icons.map((icon) => icon.getBoundingClientRect().left);
    if (changed) {
      lit?.removeAttribute("data-lit");
      tab?.setAttribute("data-lit", "");
      lit = tab;
    }
    if (!tab || !bar.offsetWidth) {
      ready = false;
      bar.removeAttribute("data-glass-ready");
      return;
    }
    barWidth = bar.clientWidth;
    boxes = measure();
    const box = boxes[tabs.indexOf(tab)];
    if (!ready) {
      center.value = center.goal = box.x;
      width.value = width.goal = box.w;
      center.speed = width.speed = 0;
      ready = true;
      bar.setAttribute("data-glass-ready", "");
      draw();
    }
    if (!press) target(tabs.indexOf(tab));
    if (icons.length) {
      for (const icon of icons)
        icon
          .getAnimations()
          .filter((a) => a.id === "tabShift")
          .forEach((a) => a.cancel());
      const shifts = icons.map((icon, i) => before[i] - icon.getBoundingClientRect().left);
      icons.forEach((icon, i) =>
        icon.animate([{ translate: shifts[i] + "px 0" }, { translate: "0 0" }], {
          id: "tabShift",
          duration: 310,
          easing: "cubic-bezier(.2,.85,.22,1.06)",
        }),
      );
    }
  }
  function sync() {
    if (!press) light(current());
  }
  if (bar.classList.contains("depot-nav")) {
    for (const tab of tabs) {
      tab.addEventListener(
        "pointerenter",
        (e) => {
          if (!press && e.pointerType === "mouse") light(tab);
        },
        { signal },
      );
      tab.addEventListener(
        "focus",
        () => {
          if (!press) light(tab);
        },
        { signal },
      );
    }
    bar.addEventListener("pointerleave", sync, { signal });
    bar.addEventListener("focusout", sync, { signal });
    bar.querySelector("form")?.addEventListener("pointerenter", sync, { signal });
  }
  function reset(restore = true) {
    const gesture = press;
    press = undefined;
    if (gesture?.tab.hasPointerCapture(gesture.id)) gesture.tab.releasePointerCapture(gesture.id);
    bar.removeAttribute("data-sliding");
    bar.removeAttribute("data-contact");
    bar.removeAttribute("data-preview");
    depth.goal = bend.goal = 0;
    if (restore) sync();
    schedule();
  }
  bar.addEventListener(
    "pointerdown",
    (e) => {
      if (
        press ||
        e.button !== 0 ||
        !e.isPrimary ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey
      )
        return;
      suppressClick = false;
      const tab = e.target.closest("[data-tab]");
      const index = tabs.indexOf(tab);
      if (index < 0) return;
      if (!ready) light(tab);
      const left = bar.getBoundingClientRect().left + bar.clientLeft;
      press = {
        id: e.pointerId,
        tab,
        index,
        left,
        x: e.clientX,
        y: e.clientY,
        point: e.clientX - left,
        time: e.timeStamp,
        drag: false,
      };
      bar.setAttribute("data-contact", "");
      depth.goal = -0.75;
      target(index);
      tab.setPointerCapture(e.pointerId);
    },
    { signal },
  );

  function move(e) {
    if (!press || press.id !== e.pointerId) return;
    const dx = e.clientX - press.x,
      dy = e.clientY - press.y;
    if (!press.drag) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < motion.dragThreshold) return;
      suppressClick = true;
      if (Math.abs(dy) > Math.abs(dx)) return reset();
      press.drag = true;
      bar.setAttribute("data-sliding", "");
    }
    const x = e.clientX - press.left;
    const velocity = (x - press.point) / Math.max(5, e.timeStamp - press.time);
    press.time = e.timeStamp;
    press.point = x;
    const out = Math.abs(dy) > 68 || x < -32 || x > barWidth + 32;
    if (out) {
      press.target = undefined;
      bar.removeAttribute("data-preview");
      depth.goal = bend.goal = 0;
      target(press.index);
      return;
    }
    const index = nearest(x);
    const tab = tabs[index];
    if (tab !== press.target || !bar.hasAttribute("data-preview")) {
      bar.setAttribute(
        "data-preview",
        tab.querySelector(".glass-label")?.textContent || tab.textContent.trim(),
      );
      press.target = tab;
    }
    depth.goal = 1;
    center.goal = clamp(x, boxes[0].x, boxes.at(-1).x);
    width.goal = mobile.matches ? Math.min(79, boxes[index].w + 20) : boxes[index].w;
    bend.goal = clamp(velocity * 16, -26, 26);
    schedule();
  }
  bar.addEventListener("pointermove", move, { signal });
  bar.addEventListener(
    "pointerup",
    (e) => {
      if (press?.id !== e.pointerId) return;
      if (press.drag) move(e);
      const dest = press.target;
      const index = press.index;
      const drag = press.drag;
      reset(drag && !dest);
      if (dest) {
        e.preventDefault();
        target(tabs.indexOf(dest));
        dest.click();
      } else if (!drag) target(index);
    },
    { signal },
  );
  for (const type of ["pointercancel", "lostpointercapture"])
    bar.addEventListener(
      type,
      (e) => {
        if (press?.id === e.pointerId) {
          suppressClick = true;
          reset();
        }
      },
      { signal },
    );
  bar.addEventListener(
    "click",
    (e) => {
      if (suppressClick && e.detail !== 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        suppressClick = false;
      }
    },
    { capture: true, signal },
  );
  bar.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
  bar.addEventListener(
    "contextmenu",
    (e) => {
      if (press?.drag) e.preventDefault();
    },
    { signal },
  );
  bar.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && press) {
        suppressClick = true;
        reset();
        return;
      }
      const index = tabs.indexOf(e.target);
      if (index < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[
        e.key
      ];
      if (next === undefined) return;
      e.preventDefault();
      tabs[(next + tabs.length) % tabs.length].focus({ preventScroll: true });
    },
    { signal },
  );
  window.addEventListener("blur", () => reset(), { signal });
  window.addEventListener("pageshow", sync, { signal });
  const observer = new MutationObserver(sync);
  observer.observe(bar, {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-current", "aria-expanded"],
  });
  const resize = new ResizeObserver(sync);
  resize.observe(bar);
  tabs.forEach((t) => resize.observe(t));
  sync();
  return () => {
    cancelAnimationFrame(frame);
    events.abort();
    observer.disconnect();
    resize.disconnect();
    disposeOptics?.();
    bar.removeAttribute("data-glass-ready");
    for (const t of tabs) {
      t.removeAttribute("data-lit");
      t.removeAttribute("data-covered");
    }
  };
}
