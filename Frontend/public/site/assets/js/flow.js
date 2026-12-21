function mountHome() {
  // Testimonials
  document.getElementById("testiGrid").closest("section").hidden = !DDD.testimonials.length;
  document.getElementById("testiGrid").innerHTML = DDD.testimonials
    .map(
      (t, i) => `
      <article class="t-card reveal d${i}">
        <div class="t-quote">“</div>
        <blockquote>${escapeCardText(t.quote)}</blockquote>
        <div class="t-who">
          <span class="t-ava">${escapeCardText(t.initials)}</span>
          <div><div class="t-name">${escapeCardText(t.name)}</div><div class="t-role">${escapeCardText(t.role)}</div></div>
        </div>
      </article>`,
    )
    .join("");

  // FAQs
  document.getElementById("faqWrap").innerHTML = DDD.faqs
    .map(
      (f, i) => `
      <div class="faq-item">
        <button type="button" class="faq-q" aria-expanded="false" aria-controls="answer-${i}"><span class="help-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>${escapeCardText(f.q)}<span class="f-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span></button>
        <div class="faq-a" id="answer-${i}" aria-hidden="true"><div><p>${escapeCardText(f.a)}</p></div></div>
      </div>`,
    )
    .join("");
}
function mountContact() {
  (function () {
    const form = document.getElementById("enquiryForm");
    const success = document.getElementById("enquirySuccess");
    let lastWa = "";
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const d = Object.fromEntries(new FormData(form).entries());
      const msg =
        `Hello Darsh Dental Depot! New clinic material enquiry:\n\n` +
        `• Doctor: ${d.name}\n• Clinic: ${d.clinic}\n• Contact: ${d.phone}\n• Area: ${d.area}\n` +
        `• Product needed: ${d.product}` +
        (d.notes ? `\n• Notes: ${d.notes}` : "") +
        `\n\nPlease share stock, price and delivery time. Thank you!`;
      lastWa = DDD.wa(msg);
      document.getElementById("enquiryWaRetry").href = lastWa;
      window.open(lastWa, "_blank");
      form.style.display = "none";
      success.classList.add("show");
      toast("Enquiry prepared — opening WhatsApp…", "wa");
    });
  })();
}
function bindContent(signal) {
  // Reveal on scroll
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add("in");
          io.unobserve(en.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -30px 0px" },
  );
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  // Animated counters
  const counters = document.querySelectorAll("[data-count]");
  const cio = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        cio.unobserve(en.target);
        const el = en.target,
          end = parseFloat(el.dataset.count),
          suffix = el.dataset.suffix || "",
          dur = 1600,
          t0 = performance.now();
        const step = (t) => {
          const k = Math.min((t - t0) / dur, 1),
            eased = 1 - Math.pow(1 - k, 3);
          const value =
            (Number.isInteger(end) ? Math.round(end * eased) : (end * eased).toFixed(1)) + suffix;
          if (el.textContent !== value) el.textContent = value;
          if (!signal.aborted && k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    },
    { threshold: 0.4 },
  );
  counters.forEach((el) => cio.observe(el));

  // FAQ accordion
  document.querySelectorAll(".faq-item").forEach((item) => {
    const q = item.querySelector(".faq-q"),
      a = item.querySelector(".faq-a");
    if (!q || !a) return;
    q.addEventListener("click", () => {
      const open = item.classList.contains("open");
      document.querySelectorAll(".faq-item.open").forEach((o) => {
        o.classList.remove("open");
        o.querySelector(".faq-q").setAttribute("aria-expanded", "false");
        o.querySelector(".faq-a").setAttribute("aria-hidden", "true");
      });
      if (!open) {
        item.classList.add("open");
        q.setAttribute("aria-expanded", "true");
        a.setAttribute("aria-hidden", "false");
      }
    });
  });

  signal.addEventListener("abort", () => {
    io.disconnect();
    cio.disconnect();
  });
}

// Keep the dock, cart and catalogue alive across public pages.
document.addEventListener("DOMContentLoaded", () => {
  const routes = ["/", "/products", "/brands", "/about", "/location", "/contact"];
  const css = document.querySelector('link[href*="/store.css"]');
  const cache = new Map();
  for (const [path, html] of Object.entries(DDD.pages || {})) {
    if (training && routes.indexOf(path) >= 3) continue;
    const raw = training
      ? html.replace('<html lang="en">', '<html lang="en" data-training>')
      : html;
    cache.set(path + (training ? "?trial=1" : ""), {
      time: Date.now(),
      html: Promise.resolve(raw),
    });
  }
  delete DDD.pages;
  let scope,
    version = 0,
    current = new URL(location.href);
  function mount() {
    const page = document.body.dataset.page;
    scope = new AbortController();
    const { signal } = scope;
    for (const link of document.querySelectorAll("[data-nav],#dockMenu")) {
      const active =
        link.id === "dockMenu" ? ["about", "contact"].includes(page) : link.dataset.nav === page;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (page === "home") mountHome();
    if (page === "contact") mountContact();
    Shop.start(signal);
    if (page === "products") mountCatalog(signal);
    bindContent(signal);
    current = new URL(location.href);
  }
  mount();
  function eligible(url) {
    return (
      url.origin === location.origin &&
      routes.includes(url.pathname) &&
      training === (url.searchParams.get("trial") === "1") &&
      (!training || routes.indexOf(url.pathname) < 3)
    );
  }
  function read(url) {
    const key = url.pathname + (training ? "?trial=1" : "");
    let entry = cache.get(key);
    if (!entry || (Date.now() - entry.time > 300000 && !entry.pending)) {
      const next = { time: Date.now(), pending: true };
      next.html = fetch(key)
        .then((res) => {
          if (!res.ok || res.redirected) throw Error("Unavailable");
          return res.text();
        })
        .then((raw) => {
          next.pending = false;
          cache.set(key, next);
          return raw;
        })
        .catch((error) => {
          if (entry === next) cache.delete(key);
          else entry.pending = false;
          throw error;
        });
      if (!entry) {
        entry = next;
        cache.set(key, next);
      } else {
        entry.pending = true;
        next.html.catch(() => {});
      }
    }
    return entry.html;
  }
  let refreshedAt = Date.now(),
    pendingStock,
    refreshing = false;
  async function freshStock(url) {
    if (
      training ||
      refreshing ||
      document.hidden ||
      routes.indexOf(url.pathname) > 2 ||
      Date.now() - refreshedAt < 50000
    )
      return;
    refreshing = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    try {
      const res = await fetch("/site-data.js?format=stock", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.ok) {
        const stock = await res.json();
        if (stock.catalogAvailable) {
          pendingStock = stock;
          refreshedAt = Date.now();
        }
      }
    } catch {
      /* Keep the last catalogue when the network is unavailable. */
    } finally {
      refreshing = false;
      clearTimeout(timer);
    }
  }
  if (!training) {
    setInterval(() => freshStock(new URL(location.href)), 55000);
    document.addEventListener("visibilitychange", () => freshStock(new URL(location.href)));
  }
  async function visit(url, back = false) {
    const id = ++version;
    const old = document.querySelector("main");
    const direction = routes.indexOf(url.pathname) < routes.indexOf(current.pathname) ? -1 : 1;
    const previousScroll = window.scrollY;
    old.setAttribute("aria-busy", "true");
    try {
      const raw = await read(url);
      if (id !== version) return;
      const doc = new DOMParser().parseFromString(raw, "text/html");
      const main = doc.querySelector("main");
      if (
        !main ||
        !doc.body.dataset.page ||
        doc.documentElement.hasAttribute("data-training") !== training
      )
        throw Error("Invalid page");
      if (!back) {
        history.replaceState({ ...history.state, scroll: previousScroll }, "");
        history.pushState({}, "", url);
      }
      document.dispatchEvent(new Event("store-leave"));
      scope.abort();
      const stock = pendingStock;
      pendingStock = undefined;
      if (stock?.catalogAvailable) {
        DDD.products = stock.showSamples
          ? stock.products.concat(DDD.products.filter((p) => p.sample))
          : stock.products;
        DDD.categories = stock.categories;
        DDD.catalogAvailable = true;
        const byId = new Map(DDD.products.map((p) => [p.id, p]));
        DDD.product = (id) => byId.get(id);
        Shop = createStore();
        renderCartBadge();
        renderCart();
      }
      document.body.style.overflow = "";
      const media = doc.querySelector('link[href*="/store.css"]').media;
      if (css.media !== media) css.media = media;
      document.body.dataset.page = doc.body.dataset.page;
      document.title = doc.title;
      const meta = 'meta[name="description"]';
      document.querySelector(meta).content = doc.querySelector(meta).content;
      old.replaceWith(main);
      mount();
      void freshStock(url);
      main.tabIndex = -1;
      main.focus({ preventScroll: true });
      const target = document.getElementById(url.hash.slice(1));
      if (target) target.scrollIntoView();
      else window.scrollTo({ top: back ? history.state?.scroll || 0 : 0, behavior: "instant" });
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        main.animate(
          [
            { opacity: 0.76, transform: "translate3d(" + direction * 13 + "px,0,0)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 245, easing: "cubic-bezier(.18,.78,.21,1)" },
        );
      if (url.searchParams.get("order") === "open") openCart();
    } catch (err) {
      if (id === version) location.assign(url.href);
    }
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (
      !a ||
      e.defaultPrevented ||
      e.button !== 0 ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.altKey ||
      a.target ||
      a.hasAttribute("download")
    )
      return;
    const url = new URL(a.href);
    if (!eligible(url) || a.getAttribute("href").startsWith("#")) return;
    e.preventDefault();
    if (url.href !== location.href) visit(url);
    else {
      version++;
      document.querySelector("main").removeAttribute("aria-busy");
      scrollTo({ top: 0 });
    }
  });
  document.addEventListener("submit", (e) => {
    if (e.defaultPrevented || e.target.id !== "quickSearch") return;
    e.preventDefault();
    visit(new URL(shopURL("/products", Object.fromEntries(new FormData(e.target))), location.href));
  });
  window.addEventListener("popstate", () => {
    const url = new URL(location.href);
    if (
      url.pathname === current.pathname &&
      url.search === current.search &&
      url.hash !== current.hash
    ) {
      current = url;
      return;
    }
    if (url.href === current.href && !url.search) return;
    if (eligible(url)) visit(url, true);
    else location.reload();
  });
  function warm(e) {
    const a = e.target.closest(".glass-strip a[href]");
    if (!a || navigator.connection?.saveData) return;
    const url = new URL(a.href);
    if (eligible(url) && url.pathname !== location.pathname) {
      void freshStock(url);
      read(url).catch(() => {});
    }
  }
  document.addEventListener("pointerover", warm, { passive: true });
  document.addEventListener("focusin", warm);
});
