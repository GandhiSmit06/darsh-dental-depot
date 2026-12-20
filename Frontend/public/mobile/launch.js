// Installed windows only. No reload on update, resume or reconnect.
(() => {
  if (window.__dddMobile) return;
  window.__dddMobile = true;
  const root = document.documentElement;
  const color = document.createElement("meta");
  color.name = "theme-color";
  document.head.append(color);
  const theme = () => {
    color.content = root.classList.contains("dark") ? "#10151e" : "#f7f5f0";
  };
  theme();
  new MutationObserver(theme).observe(root, { attributes: true, attributeFilter: ["class"] });
  const css = document.createElement("style");
  css.textContent =
    "@media(max-width:320px){html{overflow-x:clip}}html{scroll-padding-block:env(safe-area-inset-top) env(safe-area-inset-bottom)}body{padding-top:env(safe-area-inset-top);padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);padding-bottom:env(safe-area-inset-bottom)}@media(pointer:coarse){input:focus,textarea:focus,select:focus{font-size:max(16px,1em)}}";
  document.head.appendChild(css);
  let frame;
  window.visualViewport?.addEventListener("resize", () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const el = document.activeElement,
        v = window.visualViewport;
      if (
        v.scale === 1 &&
        el?.matches("input,textarea,[contenteditable=true]") &&
        el.getBoundingClientRect().bottom > v.height + v.offsetTop
      )
        el.scrollIntoView({ block: "nearest" });
    });
  });
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let last = Date.now(),
    reg;
  const hello = () => sw.controller?.postMessage("app");
  sw.addEventListener("controllerchange", hello);
  sw.addEventListener("message", (event) => {
    if (typeof event.data?.version === "string") root.dataset.appVersion = event.data.version;
  });
  hello();
  async function check(force = false) {
    if (document.hidden || !navigator.onLine || (!force && Date.now() - last < 60000)) return;
    last = Date.now();
    try {
      if (!reg) reg = await sw.register("/ddd-worker.js", { updateViaCache: "none" });
      else await reg.update();
      hello();
    } catch {
      last = 0;
    }
  }
  check(true);
  document.addEventListener("visibilitychange", () => check());
  addEventListener("pageshow", () => check());
  addEventListener("online", () => check(true));
})();
