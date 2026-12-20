const fs = require("fs"),
  sharp = require("sharp"),
  root = __dirname + "/screenshots/";
const read = (name) => JSON.parse(fs.readFileSync(root + name + "/results.json"));
(async () => {
  for (const [left, right] of [
    ["baseline", "website"],
    ["website", "standalone"],
  ]) {
    const a = read(left),
      b = read(right),
      report = [];
    for (const { key, overflow, dark, h, errors, controls } of a) {
      const q = b.find((s) => s.key === key);
      const raw = (name) =>
        sharp(root + name + "/" + key + ".png")
          .removeAlpha()
          .raw()
          .toBuffer();
      const [x, y] = await Promise.all([raw(left), raw(right)]);
      let count = 0;
      for (let i = 0; i < x.length; i += 3)
        if (
          Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) >
          42
        )
          count++;
      report.push({
        key,
        difference: Math.round((count * 300000) / x.length) / 1000,
        overflow: q.overflow - overflow,
        height: q.h - h,
        theme: q.dark === dark,
        errors: q.errors,
        controls: q.controls - controls,
      });
    }
    fs.writeFileSync(root + right + "-diff.json", JSON.stringify(report, null, 2));
    console.log(
      right,
      report.length,
      "same",
      report.filter((x) => !x.difference).length,
      "layout changes",
      report.filter((x) => x.height || x.overflow || !x.theme || x.controls).length,
      "errors",
      report.filter((x) => x.errors.length).length,
      "overflows",
      b.filter((x) => x.overflow > 0).length,
    );
    console.log(report.sort((a, b) => b.difference - a.difference).slice(0, 3));
    for (const rows of [a, b])
      console.log(
        "mean FCP",
        rows.reduce((v, r) => v + r.fcp, 0) / rows.length,
        "mean requests",
        rows.reduce((v, r) => v + r.requests, 0) / rows.length,
      );
  }
})();
