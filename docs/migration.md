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

## What this starter does not prove

The tests in this repository prove the local behaviours: fixture rendering, request-time refresh against a loopback origin, failure policy, preview locking, bundle isolation, catalog comparison and preview verification. They do not prove a fresh install from the network on a clean machine, deployment on a specific host, connection to a real WordPress site, a completed purchase, or rendering on a physical phone. Each of those is a separate proof in a real project, and the migration record should say which ones were actually run.
