function mountCatalog(signal) {
  const { $, text, to, norm, match, count, shot, makers, brandCounts, categories } = Shop;
  const params = new URLSearchParams(location.search);
  const detail = $("trialDetail");
  const hero = document.querySelector(".page-hero");
  const title = hero.querySelector("h1");
  const grid = $("productGrid"),
    empty = $("emptyState"),
    result = $("resultCount");
  const products = DDD.products;
  if (params.has("item") && (training || params.get("item").startsWith("trial-"))) {
    const p = DDD.product(params.get("item"));
    hero.hidden = true;
    document.querySelector(".results-section").hidden = true;
    detail.hidden = false;
    const back = `<a href="${to({})}">All products</a>`;
    if (!p || (!training && !p.sample)) {
      detail.innerHTML = "<h1>Practice item unavailable</h1>" + back;
      return;
    }
    const more = categories
      .get(p.cat)
      .items.filter((item) => item !== p && (training || item.sample))
      .slice(0, 6);
    document.title = p.name + " · Practice catalogue";
    const brandLink = to({ brand: p.brand }),
      categoryLink = to({ cat: p.cat });
    detail.innerHTML = `<div class="catalog-crumbs">${back} / <a href="${categoryLink}">${text(DDD.catName(p.cat))}</a></div>
      <article class="practice-product">
        ${shot(p, p.name, false)}
        <div>
          <a class="eyebrow" href="${brandLink}">${text(p.brand)} ↗</a>
          <h1>${text(p.name)}</h1>
          <span>${text(p.sku)} · ${p.available ? p.available + " in practice stock" : "Out of stock"}</span>
          <h2>${DDD.money(p.price)} <small>Sample price</small></h2>
          <p>${text(p.description || DDD.catName(p.cat) + " · " + p.name)}</p>
          ${p.sample ? `<a class="btn" href="/products?trial=1&amp;item=${text(p.id)}">Try in practice cart ↗</a>` : `<button class="btn" data-add="${p.id}" ${p.available ? "" : "disabled"}>${p.available ? "Add to practice cart" : "Sold out"}</button>`}
          <p>For browsing practice only. This listing cannot be purchased.</p>
          <a class="link-arrow" href="${brandLink}">More from ${text(p.brand)} ↗</a>
        </div>
      </article>
      <div class="shelf-head"><h2>Similar products</h2><a href="${categoryLink}">View all ↗</a></div>
      <div class="prod-grid">${more.map(productCard).join("")}</div>`;
    return;
  }
  const input = $("searchInput"),
    sort = $("sortSelect"),
    price = $("priceRange"),
    stock = $("stockOnly");
  const originalTitle = title.innerHTML;
  const priceLimit = products.reduce((n, p) => Math.max(n, p.price), 50);
  price.max = Math.ceil(priceLimit / 50) * 50;
  price.value =
    params.has("max") && Number.isFinite(Number(params.get("max")))
      ? Number(params.get("max"))
      : price.max;
  input.value = params.get("q") || "";
  stock.checked = params.get("stock") === "1";
  if (training)
    sort.querySelectorAll('[value="discount"],[value="rating"]').forEach((n) => n.remove());
  if ([...sort.options].some((o) => o.value === params.get("sort")))
    sort.value = params.get("sort");
  const slug = (c) =>
    c
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const cats = new Set(params.getAll("cat").filter(Boolean).map(slug));
  const brands = new Set(
    params
      .getAll("brand")
      .filter(Boolean)
      .map((name) => makers.find((b) => b.toLowerCase() === name.toLowerCase()) || name),
  );
  const facet = (attr, value, label, n) =>
    `<label class="f-check"><input type="checkbox" value="${text(value)}" data-${attr}><span>${text(label)}</span><span class="cnt">${n}</span></label>`;
  $("catFilters").innerHTML = [...categories.values()]
    .map((c) => facet("fcat", c.id, c.name, c.items.length))
    .join("");
  $("brandFilters").innerHTML = makers
    .map((b) => facet("fbrand", b, b, brandCounts.get(b)))
    .join("");
  const findBrand = $("findBrand");
  findBrand.hidden = makers.length < 7;
  findBrand.addEventListener("input", () => {
    for (const label of $("brandFilters").children)
      label.hidden = !norm(label.firstElementChild.value).includes(norm(findBrand.value));
  });
  const pageSize = 24;
  let page = Math.max(1, parseInt(params.get("page"), 10) || 1);
  const highlight = params.get("highlight");
  let highlighted = false;
  function changePage(next) {
    page = next;
    render();
    document.querySelector(".catalog-top").scrollIntoView({ block: "start" });
    result.focus({ preventScroll: true });
  }
  result.tabIndex = -1;
  function syncURL() {
    const url = new URL(shopURL("/products"), location.origin);
    cats.forEach((c) => url.searchParams.append("cat", c));
    brands.forEach((b) => url.searchParams.append("brand", b));
    if (input.value.trim()) url.searchParams.set("q", input.value.trim());
    if (stock.checked) url.searchParams.set("stock", "1");
    if (price.value !== price.max) url.searchParams.set("max", price.value);
    if (sort.value !== "featured") url.searchParams.set("sort", sort.value);
    if (page > 1) url.searchParams.set("page", page);
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  }
  let lastVisible = [];
  function render() {
    const q = match(input.value);
    const ceiling = Number(price.value),
      inStock = stock.checked;
    const list = products.filter(
      (p) =>
        (!cats.size || cats.has(p.cat)) &&
        (!brands.size || brands.has(p.brand)) &&
        p.price <= ceiling &&
        (!inStock || p.stock !== "out") &&
        q(p),
    );
    switch (sort.value) {
      case "price-asc":
        list.sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        list.sort((a, b) => b.price - a.price);
        break;
      case "discount":
        list.sort((a, b) => DDD.off(b) - DDD.off(a));
        break;
      case "rating":
        list.sort((a, b) => b.rating - a.rating);
        break;
      default:
        list.sort((a, b) => Number(b.featured) - Number(a.featured) || b.rating - a.rating);
    }
    const pages = Math.ceil(list.length / pageSize);
    if (!highlighted && highlight) {
      const i = list.findIndex((p) => p.id === highlight);
      if (i >= 0) page = Math.floor(i / pageSize) + 1;
    }
    page = Math.min(page, pages || 1);
    const start = (page - 1) * pageSize;
    const visible = list.slice(start, start + pageSize);
    if (visible.length !== lastVisible.length || visible.some((p, i) => p !== lastVisible[i])) {
      grid.innerHTML = visible.map(productCard).join("");
      lastVisible = visible;
    }
    if (!highlighted && highlight) {
      highlighted = true;
      const card = grid.children[visible.findIndex((p) => p.id === highlight)];
      if (card) {
        card.classList.add("highlight");
        requestAnimationFrame(() => card.scrollIntoView({ block: "center" }));
      }
    }
    empty.style.display = list.length ? "none" : "";
    if (!products.length) {
      empty.querySelector("h3").textContent = DDD.catalogAvailable
        ? "No products listed yet."
        : "The catalogue is temporarily unavailable.";
      empty.querySelector("p").textContent = "Please try again later.";
    }
    const pieces = [];
    if (brands.size === 1) pieces.push([...brands][0]);
    if (cats.size === 1) pieces.push(DDD.catName([...cats][0]));
    if (pieces.length) title.textContent = pieces.join(" · ");
    else title.innerHTML = originalTitle;
    result.textContent =
      (list.length ? start + 1 + "–" + (start + visible.length) + " of " : "") + count(list.length);
    $("filterApply").textContent = "Show " + count(list.length);
    $("priceOut").textContent = DDD.money(price.value);
    document.querySelectorAll("[data-fcat]").forEach((n) => (n.checked = cats.has(n.value)));
    document.querySelectorAll("[data-fbrand]").forEach((n) => (n.checked = brands.has(n.value)));
    const tags = $("activeFilters");
    tags.replaceChildren();
    const tag = (label, clear) => {
      const btn = document.createElement("button");
      btn.textContent = label + " ×";
      btn.setAttribute("aria-label", "Remove " + label);
      btn.onclick = () => {
        clear();
        update();
      };
      tags.append(btn);
    };
    cats.forEach((c) => tag(DDD.catName(c), () => cats.delete(c)));
    brands.forEach((b) => tag(b, () => brands.delete(b)));
    if (stock.checked) tag("In stock", () => (stock.checked = false));
    if (price.value !== price.max)
      tag("Up to " + DDD.money(price.value), () => (price.value = price.max));
    if (input.value.trim()) tag(input.value.trim(), () => (input.value = ""));
    const nav = $("pageNumbers");
    nav.replaceChildren();
    if (pages > 1) {
      function button(n, label) {
        const btn = document.createElement("button");
        btn.textContent = label;
        btn.disabled = n < 1 || n > pages;
        if (n === page) btn.setAttribute("aria-current", "page");
        btn.onclick = () => changePage(n);
        nav.append(btn);
      }
      button(page - 1, "‹");
      nav.lastElementChild.ariaLabel = "Previous page";
      const numbers = [...new Set([1, page - 1, page, page + 1, pages])]
        .filter((n) => n >= 1 && n <= pages)
        .sort((a, b) => a - b);
      numbers.forEach((n, i) => {
        if (i && n - numbers[i - 1] > 1) nav.append("…");
        button(n, String(n));
      });
      button(page + 1, "›");
      nav.lastElementChild.ariaLabel = "Next page";
    }
    syncURL();
  }
  let timer;
  signal.addEventListener("abort", () => clearTimeout(timer));
  function update() {
    clearTimeout(timer);
    page = 1;
    render();
  }
  function delay() {
    clearTimeout(timer);
    timer = setTimeout(update, 150);
  }
  document.querySelectorAll("[data-fcat],[data-fbrand]").forEach((node) =>
    node.addEventListener("change", () => {
      const options = node.hasAttribute("data-fcat") ? cats : brands;
      if (node.checked) options.add(node.value);
      else options.delete(node.value);
      update();
    }),
  );
  price.addEventListener("input", () => {
    $("priceOut").textContent = DDD.money(price.value);
    delay();
  });
  input.addEventListener("input", delay);
  input.addEventListener("search", update);
  sort.addEventListener("change", update);
  stock.addEventListener("change", update);
  $("clearFilters").addEventListener("click", () => {
    brands.clear();
    cats.clear();
    price.value = price.max;
    input.value = findBrand.value = "";
    findBrand.dispatchEvent(new Event("input"));
    stock.checked = false;
    sort.value = "featured";
    update();
  });
  // Mobile filters
  const mf = document.getElementById("mobileFilters");
  const body = document.getElementById("mobileFilterBody");
  const sidebar = document.querySelector(".filters");
  const trigger = document.getElementById("filterOpen");
  const close = document.getElementById("filterClose");
  function closeFilters() {
    if (!mf.classList.contains("open")) return;
    sidebar.append(...body.children);
    mf.classList.remove("open");
    trigger.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    trigger.focus();
  }
  trigger.addEventListener("click", () => {
    body.append(...sidebar.children);
    mf.classList.add("open");
    trigger.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
    close.focus();
  });
  close.addEventListener("click", closeFilters);
  document.getElementById("filterApply").addEventListener("click", closeFilters);
  mf.addEventListener("click", (e) => {
    if (e.target === mf) closeFilters();
  });
  mf.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeFilters();
    if (e.key === "Tab" && e.shiftKey && document.activeElement === close) {
      e.preventDefault();
      $("filterApply").focus();
    } else if (e.key === "Tab" && !e.shiftKey && document.activeElement === $("filterApply")) {
      e.preventDefault();
      close.focus();
    }
  });
  matchMedia("(max-width:1020px)").addEventListener(
    "change",
    (e) => {
      if (!e.matches) closeFilters();
    },
    { signal },
  );
  render();
}
