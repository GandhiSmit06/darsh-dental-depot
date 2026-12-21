# Darsh Dental Depot mobile preview

[Open the installation guide](https://mobile-darsh-dental-depot.gsmit5605.workers.dev/install) or scan DDD-install.png. This is a preview of the web application, **connected to the real shop**. Use read-only checks. Orders, edits, messages and payments would be real. Do not use the preview for sample transactions. No Play or App Store publishing, production deployment, production database changes or new paid services were performed.

## Where the app files live

| Task | Folder or file |
| --- | --- |
| Change an installed app screen | [Shared website screens](../Frontend/src/views) |
| Edit Get App and installation steps | [Install page](../Frontend/src/app/install/page.tsx) |
| Find the app name, icons and start address | [Web app manifest](../Frontend/public/clinic.webmanifest) |
| Adjust the splash animation | [Animation](../Frontend/scripts/splash-animation.mjs) and [launch test](qa/launch.cjs) |
| Check startup and offline handling | [Startup script](../Frontend/public/mobile/launch.js) and [service worker](../Frontend/src/app/ddd-worker.js/route.ts) |
| Work on a native build | [Android](android) or [iOS](ios) |
| Check screenshots and permissions | [Browser tests](qa) |
| Find optional notification services | [Services](services) |

## Installation

- **Android** — Open the link in Chrome and tap Install, or use the browser menu and Add to Home screen. Alternatively transfer DDD-preview.apk to a test phone and open it from Files. Only allow installation of a verified test build from a trusted source. This debug APK is for testing only. Browser installation avoids sideloading.
- **iPhone or iPad** — Open the link in Safari, tap Share, choose Add to Home Screen, keep Open as Web App enabled if offered and tap Add. Launch DDD. The Home Screen app is the recommended iOS experience. See [WebKit's Home Screen notes](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
- **Desktop** — Use the installation control in Chrome or Edge if offered, or Safari's Add to Dock on Mac. The native browser decides if a prompt is available.
- **Accounts** — Use the existing account. The preview origin, different browsers and iPhone Home Screen installations may each require sign-in. Never copy tokens between origins. OAuth or recovery redirects require the correct callback in the existing provider allowlist. That configuration was left alone.

## One application

Branch `codex/ddd-mobile` began at clean commit `ceea948bdde0a398227abd96c24f89ad1a816636`. The six server-rendered storefront templates and the React dashboards still run on the original Next.js, Cloudflare/OpenNext and backend paths. No separate mobile storefront or business logic. The same backend config and Supabase session client serve account and business data. The preview and production photo catalogue endpoints returned identical responses with 1,002 entries, including training items. Price and stock refresh through existing site requests. Existing transaction checks remain authoritative. This checks public reads and wiring only. No signed-in transactions were performed.

The PWA avoids bundling a stale export or reimplementing server routes. A bundled Capacitor app would require resolving the live HTML handlers, API origins and authentication separately. Android uses a [Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity) and a verified browser. Safari handles the optional iOS companion without a privileged JavaScript bridge. Native browser UI can appear on external origins, failed Android verification or the Safari companion. It is an intentional trade-off for browser-managed sessions, permissions and payment handoffs.

## Updates and safety

- A build generates a stable worker ID. Installed windows check for updates on launch, return to foreground or reconnection. Visibility checks are throttled. New code takes effect on the next normal navigation or reopen when fetched from the deployed host. An open form or conversation is never forcibly reloaded. Reopen after finishing a task for a full refresh.
- The service worker installs on /install or installed launch. Only two public icons and a recovery document go into its versioned cache. It removes older DDD installation caches on activation. It does not cache authenticated pages, intercept POSTs, queue purchases, or replay payments. Existing browser HTTP caching and Supabase session storage remain as before. No new polling in active pages.
- The installed start URL includes ?app=1. Failed app navigations can display the offline page after a successful online setup. Only that page retries a public manifest request with backoff and reloads on recovery. Current stock, private data and transactions require internet. If device storage is evicted, open online first. If a payment was interrupted, check order status before retrying.
- [Cloudflare preview aliases](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/) follow uploads to that alias. Preview installations do not switch to production. After approval, install once from the production origin or use a signed release build. Subsequent web deployments to that origin reach installed clients. Native permissions, shell, signing, icons and application ID changes may require a new native release. Existing installed shortcuts may need a fresh install for updated artwork.

## Regression report

- 264 first-viewport screenshots in Edge on Windows. Four public pages (home, products, login, registration), each in both themes at 320, 360, 375, 390, 412, 430, 768, 1024, 1366, 1440 and 1920 CSS pixels. Three sets of 88 for baseline, branch website and simulated installed mode. Animations frozen for screenshots only.
- No change in page heights, control counts, theme or measured overflow. No page exceptions in the matrix. The existing 320px home document measures 3px wider in both themes. A standalone clip guard prevents horizontal panning in the tested touch emulation. The website layout remains untouched.
- 80/88 baseline vs website and 77/88 website vs standalone reported zero changed percent at three decimal places, counting pixels with summed absolute RGB change above 42. The rest include rotating products and a repeated header strip at the bottom of some resized 1920px captures. Worst original comparison 5.23%. Fresh 1920px website vs standalone captures at a fixed viewport differed by 0 pixels on light home and light products and 9 pixels on dark products at that threshold. See compare.png, the per-run folders and *-diff.json in the delivery directory. This is not a guarantee of pixel identity on every screen.

| Local Next.js production build | Mean first contentful paint | Mean resource count |
| --- | ---: | ---: |
| Baseline | 571.5 ms | 34.25 |
| Website on branch | 577.5 ms | 34.75 |
| Simulated installed mode | 452.5 ms | 36.00 |

Eight page loads per run, four concurrent per theme. Widths were resized after load. Website FCP increased 6 ms in this sample. These are short desktop samples with cache and scheduling variation, insufficient to claim a speedup, sustained 60 FPS, battery performance or no regressions on phones.

- Next.js production build, TypeScript and OpenNext worker bundle passed. OpenNext warned about Windows compatibility. ESLint returned zero errors and 63 warnings. All 47 existing backend tests passed.
- Fresh persistent Edge profile passed browser installability checks. Android and iPhone user-agent detection, landscape install guide, a public Alginate search returning five products, three protected dashboard redirects to login, offline launch and recovery passed. A local worker replacement kept a draft intact, removed the older cache, preserved an unrelated cache and recovered from a missing offline document. Simulated camera, microphone and location worked in Edge. QR decoded to the preview guide. APK signature matched preview asset links. Xcode project and plist parsed. Optional SQL tested against isolated in-memory PostgreSQL fixtures for ownership, isolation, stock and order alert routing.
- No physical phone, Android emulator, Safari device or native iOS build was tested. Before release use a separate staging database and test accounts for doctor, owner and admin. Exercise login, Google, OTP, recovery, profiles, product filters, prices and GST, request handling, cart, checkout and sandbox payments, delivery, Khata, billing, PDF/print, Simple Mode, notifications, list restore, stock edits, chat and calls, voice AI, barcode and photo uploads. Test allow and deny permissions, background/resume, external UPI return, back gestures, cutouts, keyboard and landscape on each platform. Mobile operating systems may suspend background tracking and calls. No real messages, microphone recordings, orders, push deliveries or payments were used to test.

## Reproduce

Install root dependencies with npm ci, then run npm run build:worker from Frontend, which invokes the template generator. Run npm test and npm run lint there. Start the built Next server on 127.0.0.1 port 3617. With Edge installed, from the repository root run the following.

```sh
npm ci --prefix mobile/qa
node mobile/qa/normal.cjs
node mobile/qa/permissions.cjs
node mobile/qa/updates.cjs
node mobile/qa/capture.cjs website
node mobile/qa/capture.cjs standalone
node mobile/qa/compare.cjs
```

Capture the baseline first with the same harness against the original build using the argument baseline, or copy the delivered baseline folder to mobile/qa/screenshots/baseline. The two smoke scripts accept a preview origin as an optional argument. Only the permissions test uses synthetic media. The update script serves an isolated form and changes the version of the actual local worker.

## Build and release

**Android.** From mobile/android with JDK 21, SDK 36, Build Tools 35.0.0 and ANDROID_HOME configured, run `gradlew.bat assembleDebug bundleRelease` on Windows or `sh gradlew assembleDebug bundleRelease` on macOS/Linux. Use the wrapper with the pinned distribution checksum. Output is in app/build/outputs. This build used temporary tools under %TEMP%/ddd-mobile-tools. The optional DDD_TEST_KEY points to the temporary preview.jks there. Never use that debug key for release. A new local debug key requires updating the preview fingerprint and rebuilding the web preview. Android may require uninstalling an older build signed by another key.

- Debug application ID in.darshdentaldepot.app.preview targets the mobile preview. The delivered APK SHA-256 is `08CC11AE718AA04901FA10FA60CE66993408ACD63B7AF16EFF7FA6BA7CEAEC63`.
- Release ID in.darshdentaldepot.app targets the production host. DDD-unsigned.aab is unsigned and cannot be installed as an APK. Increase versionCode for future releases. In Android Studio choose Generate Signed Bundle or APK, select release and sign with a protected upload key. Set ANDROID_SIGNING_SHA256 in the web worker environment to the colon-separated SHA-256 of the **installed app signing certificate** (Play app signing for Play installs). Verify /.well-known/assetlinks.json over HTTPS, app links, splash, Back and external payment return on a real device. Never publish the debug certificate on the production host.
- **iOS.** On a Mac open mobile/ios/Depot.xcodeproj in Xcode. Select target Depot and your signing team, confirm the bundle IDs above are available and run Debug on iOS 16 or newer. Release uses production. Increase the build number in Info.plist, then Product → Archive and validate in Organizer before any distribution. No Apple team, signing certificate or provisioning profile was configured. This is a SafariServices companion with native sharing. Use Safari Home Screen for a standalone viewport. A companion alone may be insufficient for [App Store review](https://developer.apple.com/app-store/review/guidelines/). No IPA was produced on Windows.

## Optional features still off

- The original app stores carts, wishlists and clinic lists on the device. Automatically merging or replacing these would change existing shopping behaviour. The included opt-in transfer uses account-scoped snapshots with a backup before replacement. It checks current catalogue data on restore. It does not merge concurrent edits. Preferences such as theme, Simple Mode, recent views and local read markers stay on the device.
- First review mobile/services/optional.sql on a staging copy. Run `npm ci --prefix mobile/services` and `node mobile/services/check.cjs` for the isolated fixture test. Only after database approval apply the SQL once to the same Supabase project. It adds ddd_saved and ddd_push with row-level security. Verify grants, backup retention, account isolation and timestamp columns before enabling either flag. Set NEXT_PUBLIC_DDD_SYNC=1 at build time to expose doctor Save and Restore in /install. Close other shopping tabs before transfer.
- Badges mirror existing unread counts on supported installed dashboards. For optional push, generate a VAPID pair in a secure environment and set only NEXT_PUBLIC_DDD_VAPID to the public key at build time. Configure server-only DDD_DB_URL (direct TLS session with restricted read access to the event columns and appropriate policy access to manage ddd_push), VAPID_CONTACT, VAPID_PUBLIC and VAPID_PRIVATE. Schedule `node mobile/services/send.mjs` as a single job, for example every minute. This is a polling digest of order, delivery, unread chat, product request, availability, low stock and expiry changes. Validate updates against the actual schema and load before activation. Installed users opt in at /install, subject to browser support. Notifications carry generic text only. Nothing was provisioned or scheduled.
- Rollback of optional features starts by stopping the job and removing the flags, then rebuilding. Retain snapshots under access control until an approved retention decision. Do not drop existing business data.

## Change inventory and rollback

Existing frontend files changed within the branch are clinic.webmanifest for shortcuts and icons, scripts/build-site-templates.mjs plus root .gitignore for the generated build stamp, app/layout.tsx and lib/site/handler.ts for installation metadata, lib/site/theme.ts for installed-only bootstrap, DentalAiChatbot.tsx to exclude the new guide only, DashboardLayout.tsx for badge mirroring and lib/auth-context.tsx for sign-out cleanup. New routes are /install, /ddd-worker.js and /.well-known/assetlinks.json. New public files are under /mobile. No storefront navigation changes, advertising, transaction code changes or backend edits.

Preview version `f8bdb13f-3574-4d64-9091-cb05af51f61e` runs at the mobile alias. Production still served version `f32a21d1-5e20-45e1-892a-fce7e27e0645` at verification. Render was left alone. Future preview builds can use `npx wrangler versions upload --config wrangler.jsonc --preview-alias mobile --keep-vars` from the repository root after the worker build. Do not route production traffic until approval and release checks. To roll back a preview, upload the last known good build to the same alias. For production restore the previously verified version through Cloudflare after confirming no newer deployment would be overwritten. If retiring the app, keep the worker URL available to deliver a cleanup worker that deletes only ddd-install- caches and unregisters itself. Never clear site-wide storage or active sessions.
