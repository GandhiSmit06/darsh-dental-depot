const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "msedge" }),
    base = process.env.TARGET || "http://127.0.0.1:3617";
  try {
    for (const [path, w, theme, reduced] of [
      ["/", 390, "dark", false],
      ["/", 1440, "light", false],
      ["/", 412, "light", true],
      ["/login", 360, "dark", false],
      ["/doctor?tab=orders", 420, "light", false],
    ]) {
      const p = await b.newPage({
        viewport: { width: w, height: 844 },
        colorScheme: theme,
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      p.on("pageerror", (e) => console.log("error", e.message.slice(0, 120)));
      await p.addInitScript(() => {
        const times = [],
          m = new MutationObserver(() => {
            if (document.querySelector("ddd-intro")) {
              m.disconnect();
              const start = performance.now();
              const t = (x) => {
                if (document.querySelector("ddd-intro")) {
                  times.push(x);
                  requestAnimationFrame(t);
                } else {
                  const d = times
                    .slice(1)
                    .map((x, i) => x - times[i])
                    .sort((a, b) => a - b);
                  window.done = {
                    elapsed: Math.round(performance.now() - start),
                    frames: times.length,
                    hz: Math.round((1000 * (times.length - 1)) / (times.at(-1) - times[0])),
                    p95: d[Math.floor(d.length * 0.95)],
                    worst: d.at(-1),
                    over33: d.filter((x) => x > 33.4).length,
                  };
                }
              };
              requestAnimationFrame(t);
            }
          });
        m.observe(document, { childList: true, subtree: true });
      });
      await p.goto(base + path, { waitUntil: "domcontentloaded" });
      if (path.includes("login") || path.includes("doctor")) {
        assert.equal(await p.locator("ddd-intro").count(), 0);
        await p.close();
        continue;
      }
      await p.waitForFunction(() => !!window.done, null, { timeout: 6000 });
      const stats = await p.evaluate(() => window.done);
      console.log(path, w, stats);
      assert.equal(await p.locator("ddd-intro").count(), 0);
      assert(stats.elapsed < (reduced ? 1700 : 4900));
      await p.goto(base + "/brands", { waitUntil: "domcontentloaded" });
      assert.equal(await p.locator("ddd-intro").count(), 0);
      if (!reduced) {
        await p.goto(base + "/?intro=slow", { waitUntil: "commit" });
        await p.locator("ddd-intro").waitFor();
        await p.keyboard.press("Escape");
        assert.equal(await p.locator("ddd-intro").count(), 0);
      }
      await p.close();
    }
  } finally {
    await b.close();
  }
})();
