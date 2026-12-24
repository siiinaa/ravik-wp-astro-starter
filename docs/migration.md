# Migration guide

This guide moves a live WordPress site to the hybrid pattern in this starter: stable pages built once, fresh pages rendered on request, and transactional routes left native. It is written for a developer doing the migration. It makes no performance claims and no zero-risk claims; every step below is something you can check.

## 1. Preflight: inventory before you touch anything

- Fetch `robots.txt`, then the sitemap index (`/sitemap_index.xml` or `/wp-sitemap.xml`), and follow every child sitemap. Store the full URL list with the file it came from, and count URLs per type: posts, pages, category archives, tag archives, author archives, feeds.
- Probe status codes, not just the sitemap. Check the home page, one post, one archive, the feed, and one nonexistent path. A sitemap entry is a claim, not a route.
- Capture the rollback state first: the current routing rules, the currently healthy build, and the settings of whatever serves WordPress today. Keep WordPress answering on its own host for the whole migration.
- Write the route contract. For every route family record: pattern, allowed methods, current owner, target owner, render mode, freshness target, outage behaviour, expected status and canonical, the test that proves it, and the rollback. `examples/routes.json` is a worked example of this contract.

Do not start the build until this inventory exists. A rebuild that only covers the pages you remembered will 404 the archives you forgot.

## 2. Build in parallel, on a separate preview

- Build the candidate against a copy or a read-only view of the content. Never publish directly over the live site.
- Keep the origin explicit. The adapter accepts only a bare HTTPS origin or loopback HTTP, and in `wordpress` mode a missing origin is an error, not a fallback to sample data.
- Serve the candidate through the private preview launcher (`app.js`). It stays locked without a password, answers anonymous requests with `401`, and sends `noindex` plus `no-store`, so a preview cannot be indexed or cached by a shared proxy.
- Keep sitemap file names and the `Sitemap:` line in `robots.txt` unchanged. Renaming them while a search console still has the old ones registered drops coverage for no reason.

## 3. Parity checks

Run these against the candidate preview before any traffic moves:

1. **URL set.** Compare the inventoried URL list against the routes the candidate actually serves. Missing must be zero and added must be zero for the migrated families. Include archives and pagination, not only posts and pages.
2. **Canonical.** Every served page must carry exactly one canonical link, pointing at the production origin. A canonical aimed at a URL that redirects splits signals between two addresses.
3. **Status and headers.** Home and news pages answer `200`, a genuinely missing path answers a real `404` (not a soft-200 home page), the news page answers `503` with `Retry-After` when the origin is down, and preview responses carry the private headers.
4. **Robots.** Preview responses and the preview `robots.txt` must keep crawlers out. Production responses must not accidentally inherit the preview `noindex`.
5. **Revision.** Verify the running preview reports the revision you built. `scripts/verify.mjs` does this together with the canonical, header, asset, 404 and anonymous-denial checks. A wrong revision must fail the check; test that it does.
6. **Catalog.** If the site sells anything, run the offline catalog comparison (`scripts/catalog.mjs`) between the source snapshot and the candidate snapshot. Currency, minor units, price text and stock must match exactly. Slugs are decoded and NFC-normalised, so an encoding difference is not a mismatch, but a price or stock difference is.
7. **Assets.** Every image, font and media path the built pages reference must resolve somewhere real. A green URL audit says nothing about assets; probe them separately.
8. **SEO surface.** Every indexable page has one canonical, a real social image or a deliberate fallback (never a missing plugin SVG), and appears in the generated sitemap. Empty or low-product archives may be `noindex` through a live-count filter instead of stored meta, so the state reverses without a manual edit. Trust seals load the issuing service's live code; a local copy is display-only.
9. **Delivery and images.** Compress text at the gateway and verify `Content-Encoding` and `Vary`; record cache headers for a sample. Align `sizes` with rendered widths, serve `WebP` variants for the hero and large banners where useful, and compare image bytes in a real mobile and desktop browser. Keep bytes and load time as separate claims.
10. **Agent files.** If the origin served a root `llms.txt` (some SEO plugins generate one) or a manifest under `/.well-known/`, check it on the public hostname, not on the origin: after the split the front door answers those paths, so an origin-only file becomes a `404` (and the edge may serve a cached `404` for it). Own the files in the Astro project: a curated `public/llms.txt` (UTF-8 without BOM, first line one `# H1`, short summary and the main links) and, when the site has no MCP/A2A/skills to announce, a valid empty manifest (`specVersion` plus `entries: []`) at `public/.well-known/ard.json`. A clean `404` can still fail external fetchers if the CDN replaces upstream `4xx` bodies with a large error page or treats `/.well-known/*` as dynamic.

## 4. Move traffic by route group

- Move one low-risk group first when your routing layer allows it. Static pages are usually the safest first group.
- After each group, re-check deep URLs (including percent-encoded non-Latin slugs), query-string preservation, redirects, error responses, page metadata, and the WordPress paths you did not move.
- Keep native route families (`/wp-json/**`, `/checkout/**`) on their original systems. Moving a page render is not permission to move a transaction.
- If a gate fails, stop expanding. Apply the rollback for that group, then re-check the affected paths before trying again.

## 5. Acceptance

A migration is done when all of these are true:

- The URL set, canonical, status, header and robots checks pass on the served candidate, not only in the build tree.
- The revision being served matches the revision that was verified.
- The catalog comparison is empty, or every difference is an approved, recorded decision.
- Native routes still answer from their original systems.
- A rollback rehearsal has been performed: you have actually returned one route group to the previous build or the original origin and confirmed it answers.

## 6. Rollback

1. Return the affected route group to the previous approved build, or to the original WordPress/native origin.
2. Re-run the status, canonical and header checks on the rolled-back paths.
3. For transactional routes, reconcile pending payments and sessions before declaring the rollback complete. A rolled-back checkout that loses a pending payment is not a rollback.
4. Keep WordPress available until every route and data flow that depends on it has moved and stayed moved. Removing the content origin early removes your rollback.

## Hybrid storefront findings (from production use)

These came from running the hybrid pattern for a real WooCommerce storefront. They are generic constraints, not vendor-specific setup steps.

- **Payment callback routes must be in the gateway map.** Pass `/wc-api/**` (and any configured callback path) to WordPress/WooCommerce. If the Node gateway only forwards `/wp-json/**`, checkout and order-received can both look healthy while the bank callback receives `405`; orders then stay pending. Probe the callback route with a harmless request and check status and ownership, but never invoke a real payment callback. Verify the gateway's exact callback URL from its settings before routing traffic.
- **Keep `order-received` in WooCommerce, and make savings truthful.** A minimal child-theme override of `checkout/thankyou.php` can present only the status, order number, discount, paid amount and actions while still firing `woocommerce_thankyou` hooks inside a clipped wrapper. `WC_Order::get_total_discount()` contains order/coupon discounts only; catalog sale-price savings baked into line subtotal are absent. Snapshot each line's regular unit price at checkout (`woocommerce_checkout_create_order_line_item`, e.g. `_vl_regular_unit` when regular > current price), then show `get_total_discount() + Σ max(0, regular_unit × qty − line subtotal)`. Line subtotal is before coupons, so the parts do not double count. Never use the product's current regular price at render time: later catalog changes would rewrite old order history. For orders placed before the snapshot existed, back up the empty meta and backfill only with explicit owner approval; do not invent a historical baseline.
- **Install promotion is one native-aware dialog, not a banner chained to a guide.** iOS Safari cannot trigger a native install prompt: show one short manual guide (Share → Add to Home Screen → Add) in the same dialog. Android Chrome opens the browser prompt only from a captured `beforeinstallprompt`; show nothing there if the event has not fired. One dialog, opened after a visible dwell (Veleshk uses 8 seconds), only on allowed paths, once per session, with a 14-day snooze after any close, and suppressed when already standalone or inside an in-app browser, avoids stacking two windows. Keep the manifest icon complete; if a white-card dialog needs an unframed tile, derive a separate transparent asset from the source artwork instead of CSS-cropping the manifest icon at runtime.
- **Value-ranked sale shelves need rotation and diversity, not a permanent pin.** Score sale items on real discount percent, absolute saving, WooCommerce `featured` (as a bounded weight only), and source freshness; rotate deterministically each local calendar day only inside the near-score band, never at random per request. Enforce a brand/category diversity window and deduplicate across every section of the homepage, while `/special-offers/` remains the complete sale list. A permanent editorial pin becomes a stale item nobody notices is still first; time-bound boosts need an explicit expiry.
- **SEO and agent files move to the front door with the pages.** A root `llms.txt`, `robots.txt` edits or a `/.well-known/` manifest that live only in the WordPress docroot stop being served once Astro owns `/`; the public hostname answers `404` or a cached `404` from the edge, even though the origin still returns `200`. A plugin-generated `llms.txt` is rarely worth reusing — it can start with a BOM (which breaks the first-line H1) and list tickets, slides, templates or other custom post types. Write a curated static file in Astro `public/`, purge the edge cache, and verify through the public hostname, not `--resolve` to the origin. Lighthouse's experimental Agentic Browsing audits flag a fetch timeout on `llms.txt` and an unloadable ARD manifest; they do not change ranking, but a slow dynamic `404` page behind the CDN turns a harmless "not applicable" into a reported error.
- **Storefront checks after these changes:** product totals and order status unchanged; an order without any discount has no discount block; sale-savings snapshot exists on a new line item; a simulated install event opens exactly one dialog and a close suppresses it for 14 days; sale ordering has zero adjacent duplicate brand violations and zero repeated products across homepage sections. Record which checks are local simulations, which are live read-only, and which (real device install, real gateway callback) still require a physical device or payment that was not run.

## Field lessons from the Ravik migration (Static Astro 7 & RTL)

These came from redesigning and migrating a live Persian RTL agency site (Ravik) to static Astro 7. They are general guardrails for preserving SEO, performance, and UI precision:

- **Homepage internal-link parity during redesigns:** Trimming a homepage journal section (e.g. `.slice(0, 3)`) can silently drop internal links to top Search Console articles. When design space is tight, use a two-tier layout: 3 visual gallery cards plus a compact hairline-divided text list for the next 7 posts (zero extra images, zero extra JS, real `<a href>` links in raw HTML).
- **Zero-JS FAQ accordions without disabling Astro 7's native Markdown engine (Sätteri):** Adding custom Remark/Rehype plugins disables Sätteri. Transform the rendered HTML at build time via `await Astro.slots.render('default')` into native `<details name="article-faq">` elements instead. This preserves heading `id`s for TOC navigation, inline answer links, `FAQPage` JSON-LD parity, inline `<p><strong>...؟</strong> answer</p>` formats, and progressive smooth transitions (`@supports (interpolate-size: allow-keywords)`) with 0 KB client JS.
- **RTL logical-property centering traps:** Pairing `inset-inline-start: 50%` with `transform: translate(-50%, -50%)` pushes centered elements (such as accordion `+` icons or floating mobile pills) off-center in `dir="rtl"`. Use physical `left: 50%; right: auto; transform: translate(-50%, -50%)` for absolute horizontal centering. For multi-range business hours, split on `|` into separate lines with `white-space: nowrap` so time ranges never wrap mid-value.
- **Reducing mobile vertical scroll without hiding SEO content:** Instead of hiding content with `display: none`, keep the full DOM live for Mobile-First indexing using `82vw` CSS Scroll Snap rails (with next-card peek), 2-column mobile footer link grids, and compact 2-column quick-contact bars. In Ravik, this cut mobile scroll height from `8086px` to `7621px` even after restoring 7 additional journal links.
- **Keyed data mapping and optical logo normalization:** Never map client metadata to logos by fixed array index (`logos[0]..logos[12]`); inserting or reordering one logo silently swaps brands. Match via a `Map` keyed by `link` or `slug` instead. For transparent client logos, run `sharp().trim()` first and normalize onto a unified canvas (e.g. `320×160`) with aspect-ratio-aware bounding boxes (wide wordmark / medium horizontal / square or vertical emblem) so all marks carry equal visual weight.
- **Server-side form hardening in Cloudflare Workers:** Never enforce service allowlists (`ALLOWED_SERVICES`) or consent checkboxes (`payload.consent === true`) only in the browser. Validate both in the Worker (returning `422`), and remember to redeploy the Worker whenever `forms.json` changes.
- **Separate pre-switch fixes from post-switch SEO edits:** Fix low-risk accuracy defects before cutover (broken Markdown, contradictory payment/timeline terms, misplaced breadcrumbs, and recording owner-approved deltas in `approved-deltas.json`), while deferring legacy tag edits, footer link reshuffles, and legacy ranking-page `seo_title` rewrites until 2–4 weeks after cutover so parity gates and migration rankings remain stable.

## What this starter does not prove

The tests in this repository prove the local behaviours: fixture rendering, request-time refresh against a loopback origin, failure policy, preview locking, bundle isolation, catalog comparison and preview verification. They do not prove a fresh install from the network on a clean machine, deployment on a specific host, connection to a real WordPress site, a completed purchase, or rendering on a physical phone. Each of those is a separate proof in a real project, and the migration record should say which ones were actually run.
