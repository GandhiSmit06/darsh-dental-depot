// Only the small launcher runs on page load. Photo bytes never leave this browser.
(() => {
  const phone = () =>
    navigator.userAgentData?.mobile === true ||
    /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent);
  const supports = () => window.Worker && window.OffscreenCanvas && window.createImageBitmap;
  let active;
  document.addEventListener("store-leave", () => active?.close());
  window.addEventListener("pagehide", () => active?.close());
  document.addEventListener("click", (e) => {
    const button = e.target.closest("[data-photo-search]");
    if (!button || active) return;
    e.preventDefault();
    open();
  });
  function open() {
    const dialog = document.createElement("dialog");
    active = dialog;
    dialog.className = "photo-panel";
    dialog.setAttribute("aria-labelledby", "photo-title");
    dialog.innerHTML = `<div class="photo-inner">
   <button type="button" class="photo-close" aria-label="Close photo search">×</button>
   <div class="photo-heading"><span>Visual search</span><h2 id="photo-title">Search by photo</h2>
   <p>Show one product with the label facing you. A clear, close photo works best.</p></div>
   <div class="photo-drop"><div class="photo-art" aria-hidden="true"><i></i></div>
    <p>JPEG, PNG or WebP · Up to 10 MB</p>
    <div class="photo-actions">
    <label><input type="file" accept="image/jpeg,image/png,image/webp"><span>Upload photo</span></label>
    ${phone() ? '<label><input type="file" capture="environment" accept="image/*"><span>Take photo</span></label>' : ""}
    </div>
   </div>
   <div class="photo-status" role="status" aria-live="polite"></div><div class="photo-results"></div>
   <small>Your photo stays on this device.</small></div>`;
    document.body.append(dialog);
    const get = (selector) => dialog.querySelector(selector),
      status = get(".photo-status"),
      art = get(".photo-art"),
      drop = get(".photo-drop"),
      results = get(".photo-results");
    let worker, request, url, timer, preview;
    const trial = document.documentElement.hasAttribute("data-training");
    function stop(keepWorker = false) {
      clearTimeout(timer);
      request?.abort();
      if (keepWorker) return;
      worker?.terminate();
      worker = null;
    }
    function finish(message, keepWorker = false) {
      stop(keepWorker);
      drop.classList.remove("scanning");
      status.textContent = message;
    }
    dialog.onclose = () => {
      stop();
      if (url) URL.revokeObjectURL(url);
      dialog.remove();
      active = null;
    };
    get(".photo-close").onclick = () => dialog.close();
    dialog.onclick = (e) => {
      if (e.target === dialog || e.target.closest("a")) dialog.close();
    };
    dialog.showModal();
    function result(item) {
      const practice = trial || item.sample;
      const link = document.createElement("a");
      const id = encodeURIComponent(item.id);
      link.href = practice
        ? "/products?" + (trial ? "trial=1&" : "") + "item=" + id
        : "/products/" + id;
      link.innerHTML =
        '<img alt="" referrerpolicy="no-referrer"><div><small></small><strong></strong><span></span></div><b aria-hidden="true">↗</b>';
      link.querySelector("img").src = item.img;
      link.querySelector("strong").textContent = item.name;
      link.querySelector("small").textContent = (practice ? "Training · " : "") + item.brand;
      link.querySelector("span").textContent =
        "₹" +
        Number(item.price).toLocaleString("en-IN") +
        " · " +
        (item.available > 0
          ? item.available + (practice ? " in practice stock" : " in stock")
          : "Out of stock");
      results.append(link);
    }
    async function search(file) {
      if (!file) return;
      stop(!drop.classList.contains("scanning"));
      results.replaceChildren();
      if (url) URL.revokeObjectURL(url);
      preview?.replaceWith(art);
      preview = null;
      if (!supports())
        return finish("Photo search needs a newer browser. You can still search by name or SKU.");
      if (
        !file.size ||
        file.size > 10 * 1024 * 1024 ||
        !/^image\/(jpeg|png|webp)$/i.test(file.type)
      )
        return finish("Choose a JPEG, PNG or WebP photo up to 10 MB.");
      url = URL.createObjectURL(file);
      // Keep the artwork mounted until a valid local image is ready.
      const image = new Image();
      image.alt = "Photo to search";
      preview = image;
      image.onload = () => {
        if (dialog.open && preview === image) art.replaceWith(image);
      };
      image.onerror = () => {
        if (dialog.open && preview === image) finish("Could not read this photo. Choose another image.");
      };
      image.src = url;
      drop.classList.add("scanning");
      status.textContent = "Checking stock…";
      const controller = (request = new AbortController());
      timer = setTimeout(
        () => finish("Search took too long. Check your connection or try another photo."),
        95000,
      );
      try {
        worker ??= new Worker("/photo/worker.js");
        worker.onerror = () =>
          finish("Photo search couldn't start. Refresh the page and try again.");
        const stock = trial
          ? Promise.resolve(DDD.products)
          : fetch("/site-data.js?format=photo", {
              cache: "no-store",
              signal: controller.signal,
            }).then((response) => {
              if (!response.ok) throw Error();
              return response.json();
            });
        const items = await stock;
        if (controller.signal.aborted) return;
        if (!items.length) return finish("No products are available. Try another search later.");
        status.textContent = "Checking product photos…";
        worker.onmessage = ({ data }) => {
          if (data.progress) {
            status.textContent = data.progress;
            return;
          }
          if (controller.signal.aborted) return;
          if (data.error) return finish(data.error);
          const found = data.matches.map((m) => items.find((p) => p.id === m.id)).filter(Boolean);
          const message = !found.length
            ? data.missing
              ? "No close match. Some catalogue photos couldn’t be checked."
              : "No close match in the catalogue. Try another photo or search by name."
            : trial
              ? "Possible matches in the practice catalogue"
              : found.every((p) => p.sample)
                ? "Training match only. This item isn’t available to buy."
                : found.every((p) => p.sample || p.available <= 0)
                  ? "This item is out of stock. Try another product."
                  : "Possible matches · Check the name and variant";
          finish(message, true);
          found.forEach(result);
        };
        worker.postMessage({ file, items: items.map(({ id, img }) => ({ id, img })) });
      } catch {
        if (!controller.signal.aborted) finish("Couldn’t check current stock. Please try again.");
      }
    }
    dialog.querySelectorAll("input").forEach(
      (input) =>
        (input.onchange = () => {
          search(input.files[0]);
          input.value = "";
        }),
    );
    drop.ondragover = (e) => {
      e.preventDefault();
      drop.classList.add("over");
    };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = (e) => {
      e.preventDefault();
      drop.classList.remove("over");
      search(e.dataTransfer.files[0]);
    };
  }
})();
