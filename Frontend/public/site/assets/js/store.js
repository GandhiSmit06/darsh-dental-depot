// The catalogue, brand directory and home page all use the same exact facets.
function createStore() {
  const $ = (id) => document.getElementById(id);
  const text = escapeCardText;
  const to = (params) => text(shopURL("/products", params));
  const norm = (value) =>
    String(value || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const brandCounts = new Map();
  const categories = new Map(DDD.categories.map((c) => [c.id, { ...c, items: [] }]));
  const search = new Map();
  for (const p of DDD.products) {
    brandCounts.set(p.brand, (brandCounts.get(p.brand) || 0) + 1);
    const category = categories.get(p.cat);
    category?.items.push(p);
  }
  const makers = Array.from(brandCounts.keys()).sort((a, b) => a.localeCompare(b, "en"));
  const makerByName = new Map(makers.map((name) => [norm(name), name]));
  function indexed(p) {
    if (!search.has(p))
      search.set(p, norm([p.name, p.brand, categories.get(p.cat)?.name, p.sku].join(" ")));
    return search.get(p);
  }
  const match = (query) => {
    const needle = norm(query);
    const exactBrand = needle && makerByName.get(needle);
    if (exactBrand) return (p) => p.brand === exactBrand;
    if (!needle) return () => true;
    const words = needle.split(" ").filter(Boolean);
    return (p) => {
      const value = indexed(p);
      return words.every((word) => value.includes(word));
    };
  };
  const count = (n) => n.toLocaleString("en-IN") + (n === 1 ? " product" : " products");
  const shot = (p, alt = "", lazy = true) =>
    `<img referrerpolicy="no-referrer" src="${text(p.img)}" alt="${text(alt)}" decoding="async" ${lazy ? 'loading="lazy"' : ""}>`;
  let pageSignal;
  function start(signal) {
    pageSignal = signal;
    if (window.requestIdleCallback && search.size < DDD.products.length) {
      let cursor = 0;
      function prepare(deadline) {
        if (signal.aborted) return;
        while (cursor < DDD.products.length && deadline.timeRemaining() > 2)
          indexed(DDD.products[cursor++]);
        if (cursor < DDD.products.length) window.requestIdleCallback(prepare);
      }
      window.requestIdleCallback(prepare);
    }
    const mode = $("catalogMode");
    if (mode) {
      mode.innerHTML = training
        ? `<span><b>Practice catalogue</b> · Sample prices &amp; stock · No checkout</span><a href="${location.pathname}" data-exit>Exit trial ↗</a>`
        : `<span>${DDD.catalogAvailable ? count(DDD.products.length) + " · " + makers.length + (makers.length === 1 ? " brand" : " brands") : "Stock updates unavailable"}</span><a href="${location.pathname}?trial=1">Try the 2,000-item catalogue ↗</a>`;
    }
    if (mode && !training) {
      const n = DDD.products.filter((p) => p.sample).length;
      if (n)
        mode.firstElementChild.textContent =
          DDD.products.length - n + " shop products · " + count(n) + " for training only";
    }
    if (training) {
      document.title = "Practice · " + document.title;
      const mark = (selector, value) => {
        const node = document.querySelector(selector);
        if (node) node.textContent = value;
      };
      mark(".page-hero .eyebrow", "Training · Illustrative prices");
      mark(".page-hero .lead", "Browse sample products by brand. These are not Darsh stock.");
      mark(".shop-hero .eyebrow", "Practice catalogue · " + count(DDD.products.length));
      mark(".shop-hero h1", "Explore dental supplies by brand or speciality.");
      mark(".switch .track + span", "In stock in this trial");
      mark("#emptyState p", "Try another brand, category or price.");
      mark(".empty-state h3", "No matching practice items");
      {
        document.querySelectorAll('a[href^="/"]').forEach((a) => {
          const url = new URL(a.href);
          if (!a.hasAttribute("data-exit") && ["/", "/products", "/brands"].includes(url.pathname))
            a.href = shopURL(a.getAttribute("href"));
        });
        const attribution = document.createElement("p");
        attribution.className = "training-source container-wide";
        attribution.innerHTML =
          'Product references and linked thumbnails from <a href="https://www.dentalkart.com/" rel="noreferrer" target="_blank">DentalKart</a>. Prices and stock are simulated for practice.';
        document.querySelector("main").append(attribution);
      }
    }
    if ($("brandGrid")) directory();
    if ($("quickSearch")) home();
  }
  function makerCard(brand) {
    const meta = DDD.brands.find((b) => b.name.toLowerCase() === brand.toLowerCase());
    return `<a href="${to({ brand })}" class="maker-tile"><strong>${text(brand)}</strong><span>${count(brandCounts.get(brand))} ↗</span>${meta?.tag && !training && $("brandGrid") ? "<small>" + text(meta.tag) + "</small>" : ""}</a>`;
  }
  function directory() {
    const input = $("brandSearch");
    const render = () => {
      const items = makers.filter((name) => norm(name).includes(norm(input.value)));
      $("brandGrid").innerHTML = items.map(makerCard).join("");
      $("brandStatus").textContent = items.length
        ? ""
        : DDD.catalogAvailable
          ? "No matching brands."
          : "The catalogue is temporarily unavailable.";
    };
    input.addEventListener("input", render);
    render();
  }
  function railButtons(rail) {
    const head = rail.previousElementSibling;
    const controls = document.createElement("div");
    controls.className = "rail-controls";
    controls.innerHTML =
      '<button type="button" aria-label="Scroll left">‹</button><button type="button" aria-label="Scroll right">›</button>';
    head.append(controls);
    const [prev, next] = controls.children;
    function sync() {
      const { scrollLeft, scrollWidth, clientWidth } = rail;
      controls.hidden = scrollWidth <= clientWidth + 1;
      prev.disabled = scrollLeft < 2;
      next.disabled = scrollLeft + clientWidth >= scrollWidth - 2;
    }
    [prev, next].forEach((btn, i) =>
      btn.addEventListener("click", () =>
        rail.scrollBy({
          left: (i ? 1 : -1) * rail.clientWidth * 0.85,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        }),
      ),
    );
    rail.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(rail);
    pageSignal.addEventListener("abort", () => observer.disconnect());
    // ResizeObserver measures once after all rails are mounted.
  }
  function home() {
    document
      .querySelector(".shop-sections")
      .classList.toggle("short-list", makers.length <= 3 && categories.size <= 3);
    const items = DDD.products;
    const available = items.filter((p) => p.stock !== "out");
    const featured = available.length ? available : items;
    const spotlight = $("spotlight");
    let index = 0;
    const picks = available
      .filter((p) => p.featured)
      .concat(available.filter((p) => !p.featured))
      .slice(0, 6);
    let preview = spotlight.hasChildNodes();
    if (!picks.length) spotlight.replaceChildren();
    if (picks.length) {
      spotlight.innerHTML =
        '<a id="focusProduct"></a>' +
        (picks.length > 1
          ? '<div class="pick-nav"><button aria-label="Pause rotation" class="rotation"></button><button aria-label="Previous product">‹</button><span></span><button aria-label="Next product">›</button></div>'
          : "");
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      const draw = () => {
        const p = picks[index];
        const focus = $("focusProduct");
        focus.href = productURL(p);
        if (!motion.matches && !preview)
          focus.animate(
            [
              { opacity: 0.35, transform: "translateY(6px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 320, easing: "ease-out" },
          );
        preview = false;
        focus.innerHTML =
          shot(p, "", false) +
          `<div><small>${training || p.sample ? "Training · " : ""}${text(p.brand)}</small><strong>${text(p.name)}</strong><b>${DDD.money(p.price)} ↗</b></div>`;
        if (picks.length > 1)
          spotlight.querySelector(".pick-nav span").textContent = index + 1 + " / " + picks.length;
      };
      draw();
      if (picks.length > 1) {
        const [toggle, prev, next] = spotlight.querySelectorAll("button");
        const signal = pageSignal;
        let visible = false,
          paused = motion.matches,
          timer;
        function schedule() {
          clearTimeout(timer);
          toggle.textContent = paused ? "▶" : "Ⅱ";
          toggle.setAttribute("aria-label", paused ? "Play rotation" : "Pause rotation");
          if (
            visible &&
            !paused &&
            !document.hidden &&
            !signal.aborted &&
            !spotlight.querySelector("#focusProduct:is(:hover,:focus)")
          )
            timer = setTimeout(() => move(1), 5500);
        }
        function move(step) {
          index = (index + step + picks.length) % picks.length;
          draw();
          schedule();
        }
        toggle.onclick = () => {
          paused = !paused;
          schedule();
        };
        prev.onclick = () => move(-1);
        next.onclick = () => move(1);
        for (const event of ["mouseenter", "mouseleave", "focus", "blur"])
          $("focusProduct").addEventListener(event, () => queueMicrotask(schedule));
        const observer = new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          schedule();
        });
        observer.observe(spotlight);
        motion.addEventListener(
          "change",
          () => {
            paused = motion.matches;
            schedule();
          },
          { signal },
        );
        document.addEventListener("visibilitychange", schedule, { signal });
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          observer.disconnect();
        });
        schedule();
      }
    }
    const rail = $("brandRail");
    rail.innerHTML = makers
      .slice()
      .sort((a, b) => brandCounts.get(b) - brandCounts.get(a))
      .map(makerCard)
      .join("");
    $("homeBrands").hidden = !makers.length;
    railButtons(rail);
    const tiles = Array.from(categories.values()).filter((c) => c.items.length);
    const all = $("allCategories");
    const paintCategories = () => {
      const expanded = all.getAttribute("aria-expanded") === "true";
      all.hidden = tiles.length <= 12;
      all.textContent = expanded ? "Show less ↑" : "View all " + tiles.length + " ↓";
      $("catGrid").innerHTML = tiles
        .slice(0, expanded ? tiles.length : 12)
        .map((c) => {
          const picture = training ? c.items[0] : c.img ? c : c.items[0];
          return `<a class="dept-tile" href="${to({ cat: c.id })}">${shot(picture)}<div><strong>${text(c.name)}</strong><span>${count(c.items.length)}</span></div></a>`;
        })
        .join("");
    };
    all.addEventListener("click", () => {
      all.setAttribute("aria-expanded", String(all.getAttribute("aria-expanded") !== "true"));
      paintCategories();
    });
    $("specialities").hidden = !tiles.length;
    paintCategories();
    $("featuredGrid").innerHTML = featured.slice(0, 6).map(productCard).join("");
    if (!items.length) {
      $("featuredStatus").hidden = false;
      $("featuredStatus").textContent = DDD.catalogAvailable
        ? "No products listed yet."
        : "The catalogue is temporarily unavailable.";
    }
    // Only populate extra shelves when they have their own selection.
    const selected = new Set(featured.slice(0, 6));
    for (const c of tiles) {
      const others = c.items.filter((p) => !selected.has(p) && p.stock !== "out").slice(0, 10);
      if (others.length < 4) continue;
      const shelf = document.createElement("section");
      shelf.innerHTML = `<div class="shelf-head"><h2>${text(c.name)}</h2><a href="${to({ cat: c.id })}">See all ↗</a></div><div class="goods-rail">${others.map(productCard).join("")}</div>`;
      $("shelves").append(shelf);
      railButtons(shelf.lastElementChild);
      if ($("shelves").children.length === 2) break;
    }
    quickSearch();
  }
  function quickSearch() {
    const input = $("query"),
      panel = $("suggestions"),
      form = $("quickSearch");
    let active = -1;
    if (training)
      form.insertAdjacentHTML("beforeend", '<input type="hidden" name="trial" value="1">');
    const hide = () => {
      panel.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    };
    function suggest() {
      hide();
      const q = norm(input.value);
      if (!q) return;
      const options = [];
      function add(link, label, detail, p) {
        options.push(
          `<a href="${text(link)}" role="option" tabindex="-1" id="suggest-${options.length}">${p ? shot(p) : ICONS.search}<strong>${text(label)}</strong><small>${text(detail)}</small></a>`,
        );
      }
      const brand = makers.find((b) => norm(b).startsWith(q));
      if (brand) add(shopURL("/products", { brand }), brand, "Brand");
      const category = Array.from(categories.values()).find((c) => norm(c.name).includes(q));
      if (category) add(shopURL("/products", { cat: category.id }), category.name, "Category");
      const accepts = match(input.value);
      let found = 0;
      for (const p of DDD.products) {
        if (!accepts(p)) continue;
        add(productURL(p), p.name, DDD.money(p.price), p);
        if (++found === 4) break;
      }
      add(shopURL("/products", { q: input.value.trim() }), "Search all products", "↗");
      panel.innerHTML = options.join("");
      panel.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }
    form.addEventListener("submit", (e) => {
      if (active >= 0) {
        e.preventDefault();
        panel.children[active].click();
      }
    });
    input.addEventListener("input", suggest);
    input.addEventListener("focus", suggest);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return hide();
      if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
      if (panel.hidden) suggest();
      if (panel.hidden) return;
      e.preventDefault();
      const n = panel.children.length;
      active = (active + (e.key === "ArrowDown" ? 1 : active === -1 ? 0 : -1) + n) % n;
      [...panel.children].forEach((a, i) => a.setAttribute("aria-selected", String(i === active)));
      input.setAttribute("aria-activedescendant", panel.children[active].id);
      panel.children[active].scrollIntoView({ block: "nearest" });
    });
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (!form.contains(e.target)) hide();
      },
      { signal: pageSignal },
    );
    form.addEventListener("focusout", () =>
      setTimeout(() => {
        if (!form.contains(document.activeElement)) hide();
      }, 0),
    );
  }
  return { start, $, text, to, norm, match, count, shot, makers, brandCounts, categories };
}
let Shop = createStore();
