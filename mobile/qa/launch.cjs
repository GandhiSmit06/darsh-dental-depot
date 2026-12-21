const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const base = process.env.TARGET || "http://127.0.0.1:3617";

// Sample the actual shadow SVG. Element lifetime alone includes invisible startup time.
function probe({ app, stall }) {
  if (app) {
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) => match(query === "(display-mode: standalone)" ? "all" : query);
  }
  const seen = (window.phases = {});
  const watch = new MutationObserver(() => {
    const host = document.querySelector("ddd-intro");
    if (!host) return;
    watch.disconnect();
    const root = host.shadowRoot;
    const sample = () => {
      const now = performance.now();
      if (!host.isConnected) {
        seen.duration = Math.round(now - performance.getEntriesByName("first-paint")[0].startTime);
        return;
      }
      for (const id of ["details", "glass", "badge", "word"]) {
        if (!seen[id] && +getComputedStyle(root.getElementById(id)).opacity > 0.5) {
          seen[id] = Math.round(now);
          if (stall && id === "details") {
            // Simulate a long main-thread task during startup.
            const end = performance.now() + 620;
            while (performance.now() < end) {}
          }
        }
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  watch.observe(document, { childList: true, subtree: true });
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const theme of ["dark", "light"]) {
      for (const app of [false, true]) {
        const p = await browser.newPage({
          colorScheme: theme,
          viewport: { width: app ? 390 : 1366, height: 844 },
          isMobile: app,
          hasTouch: app,
          reducedMotion: "no-preference",
        });
        p.setDefaultTimeout(15000);
        try {
          if (app) {
            await p.goto(base + "/install", { waitUntil: "domcontentloaded" });
            await p.evaluate(async () => {
              await navigator.serviceWorker.register("/ddd-worker.js");
              await navigator.serviceWorker.ready;
            });
          }
          const stall = app && theme === "light";
          await p.addInitScript(probe, { app, stall });
          await p.goto(base + (app ? "/?app=1" : "/"), { waitUntil: "commit" });
          await p.waitForFunction(() => window.phases?.duration);
          const result = await p.evaluate(() => ({
            ...window.phases,
            app: !!window.__dddMobile,
            controlled: !!navigator.serviceWorker.controller,
            page: document.body.dataset.page,
          }));
          console.log(
            theme,
            app ? "app" : "web",
            result.duration,
            "ms",
            Object.keys(result).join(","),
          );
          assert.equal(result.page, "home");
          assert.equal(result.app, app);
          if (app) assert(result.controlled);
          assert(
            result.details < result.glass &&
              result.glass < result.badge &&
              result.badge < result.word,
          );
          assert(result.duration >= (stall ? 3100 : 2650) && result.duration < 5500);
          await p.goto(base + "/brands", { waitUntil: "domcontentloaded" });
          assert.equal(await p.locator("ddd-intro").count(), 0);
        } finally {
          await p.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
})();
