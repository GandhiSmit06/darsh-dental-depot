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
      (f) => `
      <div class="faq-item">
        <button class="faq-q">${escapeCardText(f.q)}<span class="f-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span></button>
        <div class="faq-a"><p>${escapeCardText(f.a)}</p></div>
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
          el.textContent =
            (Number.isInteger(end) ? Math.round(end * eased) : (end * eased).toFixed(1)) + suffix;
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
        o.querySelector(".faq-a").style.maxHeight = null;
      });
      if (!open) {
        item.classList.add("open");
        a.style.maxHeight = a.scrollHeight + "px";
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
    if (!entry || Date.now() - entry.time > 30000) {
      const html = fetch(key)
        .then((res) => {
          if (!res.ok || res.redirected) throw Error("Unavailable");
          return res.text();
        })
        .catch((error) => {
          cache.delete(key);
          throw error;
        });
      entry = { time: Date.now(), html };
      cache.set(key, entry);
    }
    return entry.html;
  }
  let refreshedAt = Date.now();
  async function freshStock(url) {
    if (training || routes.indexOf(url.pathname) > 2 || Date.now() - refreshedAt < 60000) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    try {
      const res = await fetch("/site-data.js?format=json", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.ok) return await res.json();
    } catch {
      /* Keep the last catalogue when the network is unavailable. */
    } finally {
      clearTimeout(timer);
    }
  }
  async function visit(url, back = false) {
    const id = ++version;
    const old = document.querySelector("main");
    const direction = routes.indexOf(url.pathname) < routes.indexOf(current.pathname) ? -1 : 1;
    old.setAttribute("aria-busy", "true");
    try {
      const [raw, stock] = await Promise.all([read(url), freshStock(url)]);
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
        history.replaceState({ ...history.state, scroll: scrollY }, "");
        history.pushState({}, "", url);
      }
      document.dispatchEvent(new Event("store-leave"));
      scope.abort();
      if (stock?.catalogAvailable) {
        refreshedAt = Date.now();
        DDD.products = stock.products;
        DDD.categories = stock.categories;
        DDD.catalogAvailable = true;
        const byId = new Map(stock.products.map((p) => [p.id, p]));
        DDD.product = (id) => byId.get(id);
        Shop = createStore();
        renderCartBadge();
        renderCart();
      }
      document.body.style.overflow = "";
      css.media = doc.querySelector('link[href*="/store.css"]').media;
      document.body.dataset.page = doc.body.dataset.page;
      document.title = doc.title;
      const meta = 'meta[name="description"]';
      document.querySelector(meta).content = doc.querySelector(meta).content;
      old.replaceWith(main);
      mount();
      main.tabIndex = -1;
      main.focus({ preventScroll: true });
      const target = document.getElementById(url.hash.slice(1));
      if (target) target.scrollIntoView();
      else window.scrollTo({ top: back ? history.state?.scroll || 0 : 0, behavior: "instant" });
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        main.animate(
          [
            { opacity: 0.65, transform: "translateX(" + direction * 10 + "px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 220, easing: "ease-out" },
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
    if (eligible(url) && url.pathname !== location.pathname) read(url).catch(() => {});
  }
  document.addEventListener("pointerover", warm, { passive: true });
  document.addEventListener("focusin", warm);
});
