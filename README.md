# Darsh Dental Depot

The website, doctor portal, shop dashboard and installed web app share one Next.js application. The server code runs through its API routes.

## Where to start

| I want to work on… | Open this |
| --- | --- |
| Homepage, products, brands, about, location or contact | [Page templates](Frontend/src/site) and [storefront styles](Frontend/public/site/assets/css) |
| Doctor, shop owner or admin dashboard | [Doctor](Frontend/src/views/dashboards/DoctorDashboard.tsx) · [Shop](Frontend/src/views/dashboards/ShopDashboard.tsx) · [Admin](Frontend/src/views/dashboards/AdminDashboard.tsx) |
| Sign-in, registration or password reset | [Account pages](Frontend/src/views/account) |
| Product details, wishlist and cart | [Product page](Frontend/src/views/products/ProductDetailPage.tsx) · [Wishlist and cart buttons](Frontend/src/components/site/ProductActions.tsx) · [Cart animation](Frontend/public/site/assets/js/cart-motion.js) |
| Orders, billing or payments | [Billing screens](Frontend/src/components/billing) · [Payment options](Frontend/src/components/dashboard/PaymentPicker.tsx) · [Server payments](Backend/src/payments) |
| Product imports and search | [Import screen](Frontend/src/components/dashboard/ImportProducts.tsx) · [Catalogue and lookup code](Backend/src/products) |
| Stock, barcode scanning or delivery | [Inventory](Frontend/src/components/inventory) · [Delivery screens](Frontend/src/components/delivery) · [Tracking logic](Frontend/src/lib/delivery) |
| Conversations with the shop owner | [Chat, voice notes and calls](Frontend/src/components/messages) |
| Darsh AI | [Chat window](Frontend/src/components/chatbot) · [Search and voice](Frontend/src/lib/darsh-ai) · [Server answers](Backend/src/chat) |
| Opening animation or Get App | [Splash animation](Frontend/scripts/splash-animation.mjs) · [Install page](Frontend/src/app/install) · [App startup](Frontend/public/mobile/launch.js) |
| Database tables and access rules | [Numbered Supabase migrations](Backend/supabase) |
| Android or iPhone builds | [Mobile guide](mobile/README.md) · [Android](mobile/android) · [iOS](mobile/ios) |

## Folder map

- **[Frontend](Frontend)** contains the screens and website. Inside [src](Frontend/src), [app](Frontend/src/app) maps URLs to pages and API routes, [views](Frontend/src/views) holds full screens, [components](Frontend/src/components) holds parts of screens, and [lib](Frontend/src/lib) holds shared logic. The [public](Frontend/public) folder contains files that browsers request by URL.
- **[Backend](Backend)** contains [server logic](Backend/src), including [site content](Backend/src/site-content), [login emails](Backend/src/email) and [security](Backend/src/security). Database scripts live in [supabase](Backend/supabase). Numbered files run in sequence. Files ending in `.test.sql` are checks.
- **[mobile](mobile)** contains the native wrappers, [device checks](mobile/qa) and [optional services](mobile/services). For the installed web app, start in Frontend.
- **[docs](docs)** contains [feature guides](docs/guides), [design and product plans](docs/planning), [deployment and security](docs/operations) and [release history](docs/history).

For local work, run commands from the folder containing this README and [package.json](package.json). npm manages `node_modules`. Builds create `.next`, `.open-next` and files ending in `.generated.ts`. Edit the source files linked above.

## Website content (editable from the dashboard)

Admins and shop owners can edit the public website under **Dashboard → Website Content**:

- **Page text and images:** every heading, paragraph, label, statistic and image on the
  Home, Products, Brands, About, Location and Contact pages, plus each page's SEO title
  and description. Images can be uploaded (stored in Supabase Storage).
- **Contact details:** phone, WhatsApp number, hours, address, map search.
- **Lists:** product categories, brands, testimonials and FAQs.
- **Products:** the public catalog shows live products from the `products` table, managed
  in the Products section of the shop dashboard.

Saving publishes immediately. Any field can be restored to its original value.

How it works: editable elements in `Frontend/src/site/*.html` carry a `data-cms="<key>"` attribute.
The page routes apply saved values from `site_content` before sending the HTML. To make a
new element editable, add a unique `data-cms` key to it (and `data-cms-type="image"` for
images); it appears in the editor automatically.

## Render deployment

Deploy the `main` branch as one Node web service. Leave **Root Directory** empty.
Next.js compiles the shared `Backend` package together with the storefront and API routes.

- Build command `npm ci --include=dev && npm run build`
- Start command `npm start` (uses Render's `PORT`, default 3000 locally)

The build and start scripts set `NODE_ENV=production` even if the service inherits a
development setting. Use `npm run dev` for local development.
Configure Supabase environment variables on the service before building.
Keep privileged keys server-side. Cloudflare uses the separate `build:worker` command.

## Scripts

| Command (repo root) | Description |
| --- | --- |
| `npm run dev` | Development server on port 8080 |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint (Next.js + Prettier rules) |
| `npm test` | Backend payment/order logic tests |
| `npm run typecheck` | Type-check the backend package |
