const base = new URL("./", location.href).href;
async function load() {
  // Start downloading the independent weights and catalogue while JS initializes.
  async function asset(path, format) {
    const response = await fetch(path);
    if (!response.ok) throw Error("Missing search asset " + path);
    return response[format]();
  }
  const files = Promise.all([
    asset("features.json", "json"),
    asset("features.bin", "arrayBuffer"),
    asset("index.bin", "arrayBuffer"),
  ]);
  importScripts("match.js", "tf.js", "wasm.js");
  tf.wasm.setWasmPaths(base);
  tf.wasm.setThreadsCount(1);
  const [[config, weightData, bytes], wasm] = await Promise.all([files, tf.setBackend("wasm")]);
  if (!wasm) await tf.setBackend("cpu");
  const model = await tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology: config.modelTopology,
      weightSpecs: config.weightsManifest[0].weights,
      weightData,
    }),
  );
  const offset = 4 + new DataView(bytes).getUint32(0, true);
  const keys = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, offset - 4)));
  const index = new Map(
    keys.map((k, i) => [k, descriptor(new Uint8Array(bytes, offset + 512 * i, 512))]),
  );
  return { model, index };
}
let loading;
function encode(model, image, zoom = 1, angle = 0) {
  const canvas = new OffscreenCanvas(160, 160),
    ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 160, 160);
  const scale = (160 * zoom) / Math.max(image.width, image.height);
  ctx.translate(80, 80);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, -image.width / 2, -image.height / 2);
  const pixels = ctx.getImageData(0, 0, 160, 160);
  return tf.tidy(() => {
    const x = tf.browser.fromPixels(pixels);
    const y = tf.image.resizeBilinear(x, [224, 224]).div(127.5).sub(1).expandDims();
    return descriptor(model.predict(y).dataSync());
  });
}
async function resolveItems(items, model, index) {
  const candidates = [];
  let missing = 0;
  for (const { id, img } of items) {
    if (!img || img.includes("/brand/logo-mark-")) {
      missing++;
      continue;
    }
    const key = photoKey(id, img);
    if (!index.has(key)) {
      // New stock photos can be encoded locally between index builds.
      let bitmap;
      try {
        const url = new URL(img, location.origin);
        if (url.protocol !== "https:" && url.origin !== location.origin && url.protocol !== "data:")
          throw Error();
        const res = await fetch(url, {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(5500),
        });
        if (!res.ok) throw Error();
        bitmap = await createImageBitmap(await res.blob());
        index.set(key, encode(model, bitmap));
      } catch {
        missing++;
        continue;
      } finally {
        bitmap?.close();
      }
    }
    candidates.push({ id, vector: index.get(key) });
  }
  return { candidates, missing };
}
self.onmessage = async ({ data }) => {
  let photo;
  try {
    if (!loading) postMessage({ progress: "Loading photo search for the first time…" });
    loading ??= load();
    const { model, index } = await loading;
    if (!data.file) return;
    postMessage({ progress: "Matching your photo…" });
    try {
      photo = await createImageBitmap(data.file);
    } catch {
      postMessage({ error: "This photo could not be opened. Try a JPEG, PNG or WebP file." });
      return;
    }
    const { candidates, missing } = await resolveItems(data.items, model, index);
    const queries = [encode(model, photo)];
    let matches = rankPhotos(queries, candidates);
    if (!matches.length || matches[0].score < 0.96) {
      for (const [zoom, angle] of [
        [1.18, 0.21],
        [1.18, -0.21],
        [1.35, 0],
        [1.85, 0],
        [1, Math.PI / 2],
        [1, -Math.PI / 2],
        [1, Math.PI],
      ])
        queries.push(encode(model, photo, zoom, angle));
      matches = rankPhotos(queries, candidates);
    }
    postMessage({ matches, missing });
  } catch (err) {
    console.error(err);
    postMessage({ error: "Photo search couldn’t load. Check your connection and try again." });
  } finally {
    photo?.close();
  }
};
