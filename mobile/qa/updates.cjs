const { chromium } = require("playwright-core");
const http = require("http"),
  assert = require("assert/strict");
(async () => {
  const source = "http://127.0.0.1:3617";
  let rev = 1;
  const script = await (await fetch(source + "/ddd-worker.js")).text();
  assert(script.includes("ddd-install-"));
  const server = http.createServer(async (req, res) => {
    const path = req.url.split("?")[0];
    res.setHeader("Cache-Control", "no-store");
    if (path === "/ddd-worker.js") {
      res.setHeader("Content-Type", "application/javascript");
      return res.end(script.replace(/const VERSION="[^"]+"/, 'const VERSION="test' + rev + '"'));
    }
    if (path.startsWith("/mobile/")) {
      const r = await fetch(source + path);
      res.setHeader("Content-Type", r.headers.get("content-type"));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<html><head><script defer src="/mobile/launch.js"></script></head><body><input id="draft"/></body></html>',
    );
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const base = "http://127.0.0.1:" + server.address().port;
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const ctx = await b.newContext(),
      p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    await p.goto(base + "/?app=1");
    await p.waitForFunction(() => document.documentElement.dataset.appVersion === "test1");
    await p.fill("#draft", "unsaved");
    await p.evaluate(async () => {
      window.marker = 7;
      await caches.open("unrelated");
    });
    rev = 2;
    await p.evaluate(() => window.dispatchEvent(new Event("online")));
    await p.waitForFunction(() => document.documentElement.dataset.appVersion === "test2");
    assert.equal(await p.inputValue("#draft"), "unsaved");
    assert.equal(await p.evaluate(() => window.marker), 7);
    for (let i = 0; i < 100 && (await p.evaluate(() => caches.has("ddd-install-test1"))); i++)
      await p.waitForTimeout(100);
    assert.equal(await p.inputValue("#draft"), "unsaved");
    assert.equal(await p.evaluate(() => window.marker), 7);
    assert.deepEqual(await p.evaluate(async () => (await caches.keys()).sort()), [
      "ddd-install-test2",
      "unrelated",
    ]);
    console.log("update passed, draft preserved, only old DDD cache deleted");
    await p.evaluate(async () =>
      (await caches.open("ddd-install-test2")).delete("/mobile/offline.html"),
    );
    await ctx.setOffline(true);
    await p.goto(base + "/?app=1", { waitUntil: "domcontentloaded" });
    assert.match(await p.innerText("body"), /offline/);
    await ctx.setOffline(false);
    await p.reload();
    await p.waitForSelector("#draft");
    console.log("missing cache recovery passed");
  } finally {
    await b.close();
    server.closeAllConnections();
    server.close();
  }
})();
