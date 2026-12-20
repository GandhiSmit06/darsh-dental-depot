const { chromium } = require("playwright-core"),
  assert = require("assert/strict"),
  fs = require("fs"),
  out = __dirname + "/screenshots";
fs.mkdirSync(out, { recursive: true });
(async () => {
  const c = await chromium.launchPersistentContext("", {
    channel: "msedge",
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const p = await c.newPage();
    p.setDefaultTimeout(11000);
    const base = process.argv[2] || "http://127.0.0.1:3617";
    p.on("pageerror", (e) => console.log("error", e.message));
    await p.goto(base + "/install", { waitUntil: "domcontentloaded" });
    await p.waitForSelector("aside svg[width='204']");
    await p.waitForFunction(
      async () => !!(await navigator.serviceWorker.getRegistration())?.active,
    );
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    console.log(
      "manifest",
      (await (await c.request.get(base + "/clinic.webmanifest")).json()).short_name,
    );
    console.log(
      "installed worker",
      await p.evaluate(() => navigator.serviceWorker.controller?.scriptURL),
    );
    const session = await c.newCDPSession(p);
    console.log("selected", await p.innerText('button[aria-pressed="true"]'));
    assert.equal(await p.innerText('button[aria-pressed="true"]'), "Android");
    assert.deepEqual((await session.send("Page.getInstallabilityErrors")).installabilityErrors, []);
    for (const w of [320, 360, 375, 390, 412, 430, 768, 1024, 1366, 1440, 1920]) {
      await p.setViewportSize({ width: w, height: 844 });
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if ([390, 1366].includes(w))
        await p.screenshot({ path: out + "/install-" + w + ".png", fullPage: true });
    }
    await p.addInitScript(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q === "(display-mode: standalone)" ? mm("all") : mm(q));
    });
    await p.goto(base + "/login?app=1", { waitUntil: "domcontentloaded" });
    await p.waitForFunction(() => !!document.documentElement.dataset.appVersion);
    console.log("version", await p.evaluate(() => document.documentElement.dataset.appVersion));
    console.log(
      "cache",
      await p.evaluate(
        async () =>
          await Promise.all(
            (await caches.keys()).map(async (k) =>
              (await (await caches.open(k)).keys()).map((r) => r.url),
            ),
          ),
      ),
    );
    await c.setOffline(true);
    await p.goto(base + "/?app=1", { waitUntil: "domcontentloaded" });
    await p.waitForSelector("h1");
    assert.match(await p.innerText("h1"), /offline/i);
    await c.setOffline(false);
    await p.waitForFunction(
      () => document.title.includes("Darsh") && !document.title.includes("Offline"),
      {},
      { timeout: 25000 },
    );
    console.log("recovered", await p.title());
  } finally {
    await c.close();
  }
})();
