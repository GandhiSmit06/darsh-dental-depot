import { renderSitePage, type SitePage } from "@darsh/backend/site-content/pages";
import { bootScript } from "./theme";
import { templates } from "./templates.generated";

export { templates };

/** Render edited pages. A training request never changes the inventory of the public shop. */
export function sitePageHandler(page: SitePage) {
  return async function GET(request: Request) {
    let html = await renderSitePage(templates, page);
    const canPreview =
      ["home", "products", "brands"].includes(page) && process.env.DARSH_TRIAL_CATALOGUE !== "off";
    const training = canPreview && new URL(request.url).searchParams.get("trial") === "1";
    if (training) {
      html = html
        .replace('<html lang="en">', '<html lang="en" data-training>')
        .replace(
          '<script src="/site-data.js"></script>',
          '<script src="/site-data.js"></script><script src="/site/assets/js/trial-products.js?v=1"></script>',
        );
    }
    if (!canPreview) html = html.replace('<div id="catalogMode"></div>', "");
    return new Response(html.replace("<head>", `<head><script>${bootScript}</script>`), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        ...(training
          ? { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" }
          : {}),
      },
    });
  };
}
