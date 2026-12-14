import { renderSitePage, type SitePage } from "@darsh/backend/site-content/pages";
import { bootScript } from "./theme";
import { templates } from "./templates.generated";

export { templates };

/** GET handler that serves a marketing page with dashboard edits applied. */
export function sitePageHandler(page: SitePage) {
  return async function GET() {
    const html = await renderSitePage(templates, page);
    return new Response(html.replace("<head>", `<head><script>${bootScript}</script>`), {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  };
}
