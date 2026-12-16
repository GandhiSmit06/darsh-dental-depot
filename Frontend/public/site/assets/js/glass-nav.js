// Shared by the static storefront and the React portals. Only release navigates.
// Use the original hit boxes during a drag so expanding a label can't move its own target.
/** @param {HTMLElement} bar */
export function installGlassNavigation(bar) {
  const tabs = Array.from(bar.querySelectorAll(":scope > [data-tab]"));
  const events = new AbortController();
  const { signal } = events;
  let press,
    lit,
    suppressClick = false;
  const current = () =>
    tabs.find((tab) => tab.getAttribute("aria-expanded") === "true") ||
    tabs.find((tab) => tab.matches('[aria-current="page"]'));

  function light(tab) {
    if (lit !== tab) {
      lit?.removeAttribute("data-lit");
      tab?.setAttribute("data-lit", "");
      lit = tab;
    }
    if (!tab || !bar.offsetWidth) {
      bar.removeAttribute("data-glass-ready");
      return;
    }
    const x = tab.offsetLeft + "px",
      size = tab.offsetWidth + "px";
    bar.style.setProperty("--lens-x", x);
    bar.style.setProperty("--lens-size", size);
    if (!bar.hasAttribute("data-glass-ready")) bar.setAttribute("data-glass-ready", "");
  }

  function sync() {
    if (!press?.drag) light(current());
  }
  // Authentication routes have no selected storefront tab.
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
  let frame = 0;
  function reset(restore = true) {
    cancelAnimationFrame(frame);
    frame = 0;
    press = undefined;
    bar.removeAttribute("data-sliding");
    bar.style.removeProperty("--pull");
    bar.style.removeProperty("--glow");
    if (restore) sync();
  }
  bar.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0 || !e.isPrimary || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)
        return;
      suppressClick = false;
      const tab = e.target.closest("[data-tab]");
      const index = tabs.indexOf(tab);
      if (index < 0) return;
      press = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        index,
        drag: false,
        left: bar.getBoundingClientRect().left,
        boxes: tabs.map((t) => t.getBoundingClientRect()),
      };
    },
    { signal },
  );
  function move(e) {
    if (!press || press.id !== e.pointerId) return;
    const { x, y, index, boxes } = press;
    const dx = e.clientX - x;
    const dy = e.clientY - y;
    if (!press.drag) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      suppressClick = true;
      if (Math.abs(dy) > Math.abs(dx)) return reset();
      press.drag = true;
      tabs[index].setPointerCapture(e.pointerId);
      bar.setAttribute("data-sliding", "");
    }
    const out = e.clientY < boxes[0].top - 42 || e.clientY > boxes[0].bottom + 42;
    let dest = boxes.findIndex((b) => e.clientX <= b.right);
    if (dest < 0) dest = boxes.length - 1;
    // A short intentional sweep on the expanded pill advances one section.
    if (dest === index && Math.abs(dx) >= 30)
      dest = Math.min(tabs.length - 1, Math.max(0, index + Math.sign(dx)));
    press.target = out ? undefined : tabs[dest];
    press.glow = e.clientX - press.left;
    const delta = e.clientX - boxes[dest].left - boxes[dest].width / 2;
    press.pull = out ? 0 : Math.max(-8, Math.min(8, delta * 0.22));
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!press) return;
        const target = press.target || current();
        if (target !== lit) light(target);
        bar.style.setProperty("--glow", press.glow + "px");
        bar.style.setProperty("--pull", press.pull + "px");
      });
  }
  bar.addEventListener("pointermove", move, { signal });
  bar.addEventListener(
    "pointerup",
    (e) => {
      if (press?.id !== e.pointerId) return;
      if (press.drag) move(e);
      const dest = press?.target;
      reset(!dest);
      if (dest) {
        e.preventDefault();
        dest.click();
        requestAnimationFrame(sync);
      }
    },
    { signal },
  );
  for (const type of ["pointercancel", "lostpointercapture"])
    bar.addEventListener(
      type,
      (e) => {
        if (press?.id === e.pointerId) reset();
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
  window.addEventListener("blur", reset, { signal });
  window.addEventListener("pageshow", reset, { signal });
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
  };
}
