const { chromium } = require("playwright-core");
(async () => {
  const b = await chromium.launch({
    channel: "msedge",
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  try {
    const ctx = await b.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ["geolocation", "microphone", "camera"],
      geolocation: { longitude: 73.19, latitude: 22.3 },
    });
    await ctx.addInitScript(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q === "(display-mode: standalone)" ? mm("all") : mm(q));
    });
    await Promise.all(
      ["/doctor", "/shop", "/admin"].map(async (path) => {
        const p = await ctx.newPage();
        p.on("pageerror", (e) => console.log(e.message.slice(0, 140)));
        p.on("requestfailed", (r) =>
          console.log("fail", new URL(r.url()).pathname.slice(-60), r.failure().errorText),
        );
        p.on("response", (r) => {
          if (r.status() >= 400)
            console.log("status", r.status(), new URL(r.url()).pathname.slice(-60));
        });
        await p.goto((process.argv[2] || "http://127.0.0.1:3617") + path, {
          waitUntil: "domcontentloaded",
          timeout: 40000,
        });
        await p.waitForURL(/login/, { timeout: 30000 });
        await p.waitForTimeout(1200);
        console.log(
          path,
          p.url(),
          (await p.innerText("body")).slice(0, 100),
          await p.evaluate(() => document.documentElement.dataset.appVersion),
        );
        if (path === "/doctor")
          console.log(
            await p.evaluate(async () => {
              let r = {};
              try {
                const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
                r.media = s.getTracks().map((t) => t.kind);
                s.getTracks().forEach((t) => t.stop());
              } catch (e) {
                r.media = e.name;
              }
              r.location = await new Promise((res) =>
                navigator.geolocation.getCurrentPosition(
                  () => res("OK"),
                  (e) => res(e.message),
                  { timeout: 3000 },
                ),
              );
              return r;
            }),
          );
      }),
    );
  } finally {
    await b.close();
  }
})();
