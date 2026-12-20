const { chromium } = require("playwright-core");
const fs = require("fs"),
  root = __dirname + "/screenshots/" + process.argv[2],
  base = "http://127.0.0.1:3617";
fs.mkdirSync(root, { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: "msedge" }),
    results = [];
  try {
    for (const theme of ["light", "dark"]) {
      const context = await b.newContext({
        colorScheme: theme,
        viewport: { width: 390, height: 844 },
      });
      await context.addInitScript(
        ({ theme, app }) => {
          localStorage.theme = theme;
          if (app) {
            const mm = window.matchMedia.bind(window);
            window.matchMedia = (q) => (q === "(display-mode: standalone)" ? mm("all") : mm(q));
          }
        },
        { theme, app: process.argv[2] === "standalone" },
      );
      await Promise.all(
        ["", "products", "login", "register"].map(async (route) => {
          const p = await context.newPage(),
            errors = [];
          p.on("pageerror", (e) => errors.push(e.message));
          const res = await p.goto(base + "/" + route, {
            waitUntil: "domcontentloaded",
            timeout: 90000,
          });
          await p.waitForLoadState("load", { timeout: 25000 }).catch(() => {});
          await p.evaluate(() => document.fonts.ready);
          await p.waitForTimeout(1800);
          const perf = await p.evaluate(() => ({
            dcl: performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd,
            fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
            requests: performance.getEntriesByType("resource").length,
            loaded: document.body.innerText.slice(0, 50),
          }));
          for (const w of [320, 360, 375, 390, 412, 430, 768, 1024, 1366, 1440, 1920]) {
            const key = (route || "home") + "-" + theme + "-" + w;
            await p.setViewportSize({ width: w, height: w >= 1000 ? 900 : 844 });
            await p.waitForTimeout(270);
            const meta = await p.evaluate(() => ({
              overflow: document.documentElement.scrollWidth - innerWidth,
              dark: document.documentElement.classList.contains("dark"),
              h: document.body.scrollHeight,
              controls: document.querySelectorAll("input,button,a").length,
            }));
            await p.screenshot({
              path: root + "/" + key + ".png",
              animations: "disabled",
              timeout: 30000,
            });
            results.push({ key, ...meta, ...perf, status: res.status(), errors });
          }
          console.log(theme, route, perf);
          await p.close();
        }),
      );
      await context.close();
    }
  } finally {
    await b.close();
    fs.writeFileSync(root + "/results.json", JSON.stringify(results, null, 2));
  }
})();
