// Serialized at build time for the shared HTML / React pre-paint bootstrap.
// Keep this function self-contained. All distances use the production mark's 80-unit grid.
export function introduce(mark) {
  let host, timer, frame, sound;
  const stop = (event) => {
    if (event?.type === "visibilitychange" && !document.hidden) return;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    host?.remove();
    sound?.close().catch(() => {});
    for (const event of ["keydown", "pagehide", "popstate", "hashchange", "visibilitychange"])
      window.removeEventListener(event, stop, true);
  };
  try {
    const { pathname, hostname, search, hash } = location;
    const params = new URLSearchParams(search);
    const preview = [
      "localhost",
      "127.0.0.1",
      "mobile-darsh-dental-depot.gsmit5605.workers.dev",
    ].includes(hostname);
    const replay = preview && params.has("intro");
    // A background tab must not consume its first visit before it becomes visible.
    if (document.hidden) {
      document.addEventListener(
        "visibilitychange",
        () => {
          if (!document.hidden && location.href === initialUrl) introduce(mark);
        },
        { once: true },
      );
      const initialUrl = location.href;
      return;
    }
    const key = "ddd.intro.seen";
    // A fresh direct launch can reuse the previous Android task's session storage.
    const direct = !document.referrer || document.referrer.startsWith("android-app:");
    let first = direct;
    try {
      first =
        !sessionStorage.getItem(key) || (direct && pathname === "/" && params.get("app") === "1");
      sessionStorage.setItem(key, "1");
    } catch {
      /* Storage may be disabled. Keep internal navigation silent. */
    }
    if (
      window !== top ||
      hash ||
      !/^\/(products|brands|about|location|contact|doctor|admin|shop)?$/.test(pathname) ||
      [...params.keys()].some((k) => k !== "app" && !(preview && k === "intro")) ||
      (!replay &&
        (!first ||
          performance.getEntriesByType("navigation")[0]?.type !== "navigate" ||
          (document.referrer &&
            (new URL(document.referrer).origin === location.origin ||
              /razorpay|paytm|cashfree|accounts\.google\.com|supabase/i.test(document.referrer)))))
    )
      return;

    const dark = document.documentElement.classList.contains("dark");
    const minimal = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lite = navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4;
    const speed = replay && params.get("intro") === "slow" ? 0.4 : 1;
    const end = minimal ? 430 : 2700;
    const tone = dark
      ? ["#10151e", "#152a2c", "#a1e1c6", "#f8f5ee", "#bdfaff", "#296965"]
      : ["#f0ece3", "#f7f5f0", "#236d60", "#152a2c", "#fff9e5", "#c5e1d8"];
    const [edge, base, mint, ink, shine, halo] = tone;
    host = document.createElement("ddd-intro");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText =
      "position:fixed;inset:0;z-index:2147483647;contain:strict;display:block;cursor:pointer;touch-action:none;isolation:isolate";
    const root = host.attachShadow({ mode: "open" });
    const svg = mark.replace("<svg ", '<svg width="80" height="80" ');
    const tooth = mark.match(/fill="#f7f5f0" d="([^"]+)"/)[1];
    const spark = mark.match(/d="(M60 5[^"]+)"/)[1];
    const body = svg.slice(svg.indexOf("<rect"), svg.indexOf('<path d="M60 5'));
    root.innerHTML = `<style>
    :host{background:radial-gradient(ellipse at 50% 46%,${base} 18%,${edge} 85%);color:${ink}}
    .stage{position:absolute;inset:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);display:grid;place-items:center}
    #aura{position:absolute;will-change:opacity;width:min(150vw,122vh);aspect-ratio:1; background:radial-gradient(closest-side,${halo},transparent);opacity:.5}
    #scene{width:min(98vw,660px,118vh);overflow:visible;position:relative;font-family:Jost,system-ui,sans-serif}
    </style><div class="stage"><div id="aura"></div>
    <svg id="scene" xmlns="http://www.w3.org/2000/svg" viewBox="-10 0 100 80">
    <defs>
      <radialGradient id="flare"><stop stop-color="#fff"/><stop offset=".14" stop-color="${shine}"/><stop offset=".38" stop-color="${mint}" stop-opacity=".55"/><stop offset="1" stop-color="${mint}" stop-opacity="0"/></radialGradient>
      <linearGradient id="enamel" x1="0" y1="0" x2=".6" y2="1">
        <stop stop-color="#fff"/><stop offset=".25" stop-color="${shine}"/><stop offset=".52" stop-color="#96cabc"/><stop offset=".78" stop-color="#f7f5f0"/><stop offset="1" stop-color="#b0e4d8"/>
      </linearGradient>
      <linearGradient id="sweep"><stop stop-color="white" stop-opacity="0"/><stop offset=".54" stop-color="white" stop-opacity=".58"/><stop offset=".58" stop-color="white" stop-opacity=".2"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
      <clipPath id="tile"><rect width="80" height="80" rx="23"/></clipPath>
      <clipPath id="mask"><rect id="wipe" x="44" y="24" width="0" height="32"/></clipPath>
      <path id="crown" d="${tooth}"/>
      <g id="light" stroke="none"><circle r="6" fill="url(#flare)"/><path d="M-9 0 Q0 -.36 9 0 Q0 .36 -9 0" fill="${shine}"/><circle r=".69" fill="white"/></g>
    </defs>
    <g id="dust" fill="${mint}"><circle cx="16" cy="29" r=".14"/><circle cx="72" cy="27" r=".2"/><circle cx="7" cy="49" r=".22"/><circle cx="56" cy="65" r=".14"/><circle cx="26" cy="15" r=".21"/><circle cx="78" cy="51" r=".16"/></g>
    <g id="camera">
    <g id="form">
      <g id="tools" fill="none" stroke="${mint}" stroke-linejoin="round" stroke-linecap="round">
        <g id="details" stroke-width=".29">
          <circle cx="21" cy="24" r="5.85" fill="url(#enamel)" fill-opacity=".21"/>
          <path d="M16.7 24Q17 20.4 20.6 19.7 M29 38l2 -1m-1 2.7 2 -1m-1 2.7 2 -1 M49 37l2 1m-3 .7 2 1m-3 .7 2 1"/>
        </g>
        ${[0, 1]
          .map(
            (i) => `<g><path id="line${i}" stroke-width=".49"/>
        <use href="#line${i}" stroke-width="1.5" opacity=".13"/>
        <polyline id="tail${i}" stroke-width=".83" stroke="${dark ? shine : "#104b45"}"/>
        <polyline id="wake${i}" stroke="${mint}" stroke-width="2" opacity=".23"/><use id="tip${i}" href="#light"/></g>`,
          )
          .join("")}
      </g>
      <g id="glass"><use href="#crown" fill="url(#enamel)" stroke="${mint}" stroke-width=".32"/>
      <path d="M25 33Q25 25 34 28Q27 28 25 33 M48 43Q54 31 50 29Q52 34 48 43" fill="white"/></g>
      <g id="badge">
        <rect x="1" y="3" width="78" height="79" rx="23" fill="#07181c" opacity=".13"/>
        ${body}
        <path id="rim" d="M15 65V15H38C56 15 67 25 67 40S55 65 38 65Z" fill="none" pathLength="100" stroke="#edfffb" stroke-width="1.25" stroke-linecap="round"/>
        <g clip-path="url(#tile)"><rect id="beam" x="-21" width="42" height="80" fill="url(#sweep)"/></g>
        <g id="star"><path d="${spark}" fill="#f7f5f0" stroke="#152a2c" stroke-width="2.5" stroke-linejoin="round"/><use id="glint" href="#light" transform="translate(60 18) scale(3)"/></g>
      </g>
    </g>
    <g clip-path="url(#mask)" fill="currentColor" id="word" font-weight="600">
      <text x="45" y="42" font-size="11.4" letter-spacing="1.7">DARSH</text>
      <text x="45.5" y="51" font-size="4" letter-spacing="1.25" font-weight="500">DENTAL DEPOT</text>
    </g>
    </g></svg></div>`;
    const el = (id) => root.getElementById(id);
    const values = new Map();
    const attr = (id, key, value) => {
      const k = id + key;
      if (values.get(k) === value) return;
      values.set(k, value);
      el(id).setAttribute(key, value);
    };
    const move = (id, value) => attr(id, "transform", value);
    const fade = (id, value) => attr(id, "opacity", value);
    // Matched cubic segments turn the two instruments into complementary crown contours.
    const paths = [
      [
        [
          40, 59, 39, 60, 38, 59, 37, 57, 34, 51, 30, 43, 28, 39, 27, 36, 28, 35, 25, 30, 18, 34,
          10, 24, 16, 18.8, 21, 13.6, 30, 18, 28.1, 26, 27.7, 28, 26, 29.5, 25, 30, 27, 34, 28, 33,
          30, 37, 33, 43, 37, 51, 40, 59,
        ],
        [
          38, 41, 35, 41, 34, 51, 32, 53, 30, 55, 28, 53, 27, 47, 26.5, 44, 25, 41, 24, 38, 23, 34,
          23, 31, 25, 28, 27, 25.5, 29.5, 25.25, 32, 25.7, 33, 25.9, 34, 26.2, 35, 26.6, 36, 27, 37,
          27.5, 38, 27.75, 38.4, 27.85, 38.7, 27.94, 39, 28,
        ],
      ],
      [
        [
          40, 59, 41, 60, 42, 59, 43, 57, 46, 51, 50, 43, 52, 39, 54, 35, 53, 35, 56, 30, 57, 28,
          56, 27, 54, 25, 50, 21, 56, 16, 64, 19, 59, 18, 54, 20, 55, 23, 57, 26, 59, 27, 57, 31,
          52, 41, 46, 48, 40, 59,
        ],
        [
          38, 41, 42, 41, 42, 51, 44, 53, 46, 55, 49, 52, 50, 46, 50.5, 43.5, 52, 40, 53, 37, 54,
          34, 54, 30.5, 52, 28, 50.5, 26, 48.5, 25.5, 46, 25.9, 45, 26, 44, 26.2, 43, 26.55, 42,
          26.9, 41, 27.2, 40, 27.6, 39.6, 27.75, 39.3, 27.88, 39, 28,
        ],
      ],
    ];
    const curve = (a, b, f) =>
      "M" +
      a
        .map(
          (v, i) =>
            (v + (b[i] - v) * (i >= 23 ? 1 - (1 - f) ** 2 : f)).toFixed(3) + (i === 1 ? "C" : " "),
        )
        .join("");
    const tracks = paths.map(([a, b], i) => {
      const path = el("line" + i);
      path.setAttribute("d", curve(a, b, 0));
      const length = path.getTotalLength();
      path.setAttribute("stroke-dasharray", "0 " + (length + 1));
      return {
        path,
        length,
        points: Array.from({ length: 121 }, (_, j) => path.getPointAtLength((length * j) / 120)),
      };
    });
    const progress = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    const smooth = (x) => x * x * (3 - 2 * x);
    function render(time) {
      const t = minimal ? 2180 : time;
      const ease = (a, b) => smooth(progress(t, a, b));
      const bend = ease(840, 1340),
        reveal = ease(1330, 1700),
        settle = ease(1650, 1990);
      const zoom = progress(t, 2220, 2700) ** 2;
      const scale = 1.42 - 0.11 * ease(0, 840) - 0.15 * bend - 0.76 * reveal;
      const center = 40 - 18 * settle;
      move(
        "form",
        `translate(${center} ${40 - 26 * (1 - ease(0, 240))}) scale(${scale}) translate(${-38 - 2 * reveal} -40)`,
      );
      fade("tools", 1 - ease(1240, 1360));
      fade("details", ease(565, 815) * (1 - ease(830, 980)));
      if (t <= 1360)
        tracks.forEach(({ path, length, points }, i) => {
          const draw = ease(215, 850);
          if (t < 850) {
            const n = draw * length;
            path.setAttribute("stroke-dasharray", n + " " + (length + 1));
            const index = draw * 120,
              j = Math.floor(index),
              p = points[j],
              q = points[Math.min(120, j + 1)];
            const point = {
              x: p.x + (q.x - p.x) * (index - j),
              y: p.y + (q.y - p.y) * (index - j),
            };
            const trail = (size) =>
              points
                .slice(Math.max(0, j - size), j + 1)
                .map((p) => p.x.toFixed(2) + "," + p.y.toFixed(2))
                .join(" ");
            attr("tail" + i, "points", trail(6));
            if (!lite) attr("wake" + i, "points", trail(11));
            move(
              "tip" + i,
              `translate(${point.x} ${point.y}) scale(${0.85 + 0.86 * ease(0, 245) - 0.65 * ease(245, 515)})`,
            );
          } else {
            path.removeAttribute("stroke-dasharray");
            path.setAttribute("d", curve(...paths[i], bend));
          }
          fade("tip" + i, (1 - ease(775, 850)) * (i ? ease(210, 350) : 1));
          fade("wake" + i, 0.19 * (1 - ease(700, 840)));
          fade("tail" + i, 1 - ease(750, 850));
        });
      fade("glass", ease(1180, 1340) * (1 - ease(1380, 1640)));
      fade("badge", ease(1350, 1650));
      attr("rim", "stroke-dasharray", ease(1340, 1720) * 100 + " 102");
      fade("rim", 1 - ease(1600, 1790));
      move("beam", `translate(${-35 + 170 * ease(1490, 2000)} 0) skewX(-19)`);
      move("star", `translate(60 18) scale(${ease(1560, 1790)}) translate(-60 -18)`);
      fade("glint", ease(1630, 1740) * (1 - ease(1740, 1930)));
      fade("word", ease(1770, 2020) * (1 - ease(2220, 2430)));
      attr("wipe", "width", 52 * ease(1760, 2150));
      move("word", `translate(${3 * (1 - ease(1750, 2140))} 0)`);
      fade("dust", lite ? 0 : 0.42 * ease(60, 510) * (1 - ease(1810, 2240)));
      if (!lite) move("dust", "translate(0 " + -t * 0.003 + ")");
      el("aura").style.opacity = 0.38 + 0.38 * ease(0, 1200) - 0.33 * reveal + 0.48 * zoom;
      move(
        "camera",
        `translate(${22 + 18 * ease(2220, 2460)} 40) scale(${1 + zoom * 5}) translate(-22 -40)`,
      );
      host.style.opacity = minimal ? 1 - smooth(progress(time, 255, end)) : 1 - ease(2420, end);
      if (t > 2380 && !lite) {
        const r = 115 * ease(2380, 2700);
        host.style.maskImage = `radial-gradient(circle at 50% 50%,transparent ${r * 0.55}vmax,black ${r}vmax)`;
      }
    }
    render(0);
    document.documentElement.append(host);
    // A slow first paint must not consume the animation's playback budget.
    timer = setTimeout(stop, 8000);
    host.addEventListener("click", stop);
    for (const event of ["keydown", "pagehide", "popstate", "hashchange", "visibilitychange"])
      window.addEventListener(event, stop, true);
    // A frame callback can run behind the system launch surface before the
    // browser paints. Keep the first light still until the page can be seen.
    const reportsPaint = window.PerformanceObserver?.supportedEntryTypes?.includes("paint");
    const route = location.href;
    let firstFrame, previous, elapsed = 0;
    const tick = () => {
      if (route !== location.href || document.hidden) return stop();
      const now = performance.now();
      if (previous === undefined) {
        if (firstFrame === undefined) firstFrame = now;
        const awaitingPaint = reportsPaint && !performance.getEntriesByType("paint").length;
        if (now === firstFrame || (awaitingPaint && now - firstFrame < 1000)) {
          frame = requestAnimationFrame(tick);
          return;
        }
        clearTimeout(timer);
        timer = setTimeout(stop, end / speed + (minimal ? 500 : 2000));
        previous = now;
      }
      // Never skip a whole phase when catalogue hydration blocks the main thread.
      elapsed += Math.min(64, now - previous) * speed;
      previous = now;
      if (elapsed >= end) return stop();
      try {
        render(elapsed);
        frame = requestAnimationFrame(tick);
      } catch {
        stop();
      }
    };
    frame = requestAnimationFrame(tick);
    if (
      !minimal &&
      speed === 1 &&
      navigator.userActivation?.hasBeenActive &&
      localStorage.getItem("ddd.intro.sound") === "on" &&
      window.AudioContext
    ) {
      sound = new AudioContext();
      if (sound.state === "running")
        for (const [at, hz, to, level] of [
          [0.15, 440, 880, 0.012],
          [1.23, 1318, 1318, 0.017],
          [1.63, 330, 330, 0.037],
          [1.74, 494, 494, 0.019],
        ]) {
          const osc = sound.createOscillator(),
            gain = sound.createGain(),
            time = sound.currentTime + at;
          osc.frequency.setValueAtTime(hz, time);
          osc.frequency.exponentialRampToValueAtTime(to, time + 0.76);
          gain.gain.setValueAtTime(0, time);
          gain.gain.linearRampToValueAtTime(level, time + (at < 1 ? 0.55 : 0.025));
          gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.84);
          osc.connect(gain).connect(sound.destination);
          osc.start(time);
          osc.stop(time + 0.85);
        }
    }
  } catch {
    stop();
  }
}
