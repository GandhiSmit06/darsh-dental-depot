import { getContentOverrides } from "@darsh/backend/site-content/content";
import { getSiteData, serializeSiteData } from "@darsh/backend/site-content/site-data";
import { homePreview } from "./home-preview";
import { renderSitePage, SITE_PAGES, type SitePage } from "@darsh/backend/site-content/pages";
import { bootScript } from "./theme";
import { templates } from "./templates.generated";

export { templates };

/** Render edited pages. A training request never changes the inventory of the public shop. */
export function sitePageHandler(page: SitePage) {
  return async function GET(request: Request) {
    const training = new URL(request.url).searchParams.get("trial") === "1" && previewEnabled(page);
    const saved = getContentOverrides();
    const home = page === "home" && !training;
    const pending = Promise.all([
      saved.then((v) => renderSitePage(templates, page, v)),
      home ? getSiteData(saved) : null,
      home ? saved.then(navigationPages) : null,
    ]);
    // Send the opening frame before waiting on CMS and inventory. Keep all data live.
    const start =
      '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">';
    const boot = "<script>" + bootScript + "</script>";
    async function render() {
      const [html, data, pages] = await pending;
      let body = prepare(html, page, training);
      let preload = '<link rel="preload" as="script" href="/site-data.js?format=boot">';
      if (data) {
        // One request for the first screen, stock and navigation. Escape HTML script delimiters in CMS values.
        const script = (
          serializeSiteData(data) +
          "\nDDD.pages=" +
          JSON.stringify(pages) +
          ";"
        ).replaceAll("<", "\\u003c");
        preload = Array.from(
          body.matchAll(/<script src="(\/site\/assets\/js\/[a-z]+\.js\?v=\w+)"/g),
          (m) => '<link rel="preload" as="script" href="' + m[1] + '">',
        ).join("");
        body = homePreview(body, data).replace(
          '<script src="/site-data.js?format=boot"></script>',
          () => "<script>" + script + "</script>",
        );
      }
      return body.replace(
        "<head>",
        `<head><link rel="apple-touch-icon" href="/mobile/apple.png"><meta name="apple-mobile-web-app-capable" content="yes">${preload}${home ? "" : boot}<link rel="stylesheet" href="/site/assets/css/pointer.css?v=prism2"><script defer src="/site/assets/js/pointer.js?v=prism2"></script>`,
      );
    }
    if (home) {
      const encoder = new TextEncoder();
      return new Response(
        new ReadableStream<Uint8Array>({
          async start(controller) {
            controller.enqueue(encoder.encode(start + boot));
            const content = await render();
            const rest = content
              .slice(content.indexOf("<head>") + 6)
              .replace('<meta charset="UTF-8">', "")
              .replace(/<meta name="viewport"[^>]*>/, "");
            controller.enqueue(encoder.encode(rest));
            controller.close();
          },
        }),
        { headers: { "content-type": "text/html; charset=utf-8" } },
      );
    }
    return new Response(await render(), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        ...(training
          ? { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" }
          : {}),
      },
    });
  };
}
function previewEnabled(page: SitePage) {
  return (
    ["home", "products", "brands"].includes(page) && process.env.DARSH_TRIAL_CATALOGUE !== "off"
  );
}

// Share one CMS snapshot across routes. No photos or iframes load until a route mounts.
export async function navigationPages(overrides: Record<string, string>) {
  const entries = await Promise.all(
    (Object.keys(SITE_PAGES) as SitePage[]).map(async (page) => {
      const html = await renderSitePage(templates, page, overrides);
      return [SITE_PAGES[page].path, prepare(html, page, false)] as const;
    }),
  );
  return Object.fromEntries(entries);
}
function prepare(html: string, page: SitePage, training: boolean) {
  const canPreview = previewEnabled(page);
  if (training) {
    html = html
      .replace('<html lang="en">', '<html lang="en" data-training>')
      .replace(
        '<script src="/site-data.js"></script>',
        '<script src="/site-data.js"></script><script src="/site/assets/js/trial-products.js?v=1"></script>',
      );
  }
  if (!canPreview) html = html.replace('<div id="catalogMode"></div>', "");
  return html.replace("/site-data.js", "/site-data.js?format=boot");
}
