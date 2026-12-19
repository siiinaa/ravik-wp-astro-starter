# Architecture

This starter renders one public URL in three different ways, chosen per route family rather than per site. The route example in `examples/routes.json` is the contract: for each family it records the owner, the render mode, which methods are allowed, how fresh the content must be, what happens during an outage, and how to roll back.

```mermaid
flowchart TD
  V[Visitor] --> R{Route family}
  R -->|"/"| S[Static page<br/>built once]
  R -->|"/news/"| D[Request-time page<br/>reads WordPress REST]
  R -->|"/wp-json/**"| W[WordPress native]
  R -->|"/checkout/**"| C[WooCommerce native]
  D -->|origin valid| P[Published summaries]
  D -->|origin down or invalid| E[503 with Retry-After]
  S --> V
  P --> V
  W --> V
  C --> V
```

## Static home

The home page at `/` is prerendered (`export const prerender = true`). It is built once, at build time, and then served without touching the database. After a redesign is published, the home page keeps answering from the last approved build even while the content origin is unavailable. Editorial changes to a static page take effect on the next approved rebuild.

## Request-time news

The news list at `/news/` is server-rendered on each request (`prerender = false`). It reads through one adapter, `src/lib/source.mjs`, which has exactly two modes:

- `fixture` returns one local sample post. This is the default and the mode the tests run in.
- `wordpress` reads published post summaries from an explicit origin. The origin must be a bare HTTPS origin, or loopback HTTP for local testing. Credentials, paths, query strings and fragments are rejected. The request asks for published posts only, newest first, at most six, with just the fields the page needs. HTML in titles and excerpts is reduced to text, and duplicate or malformed rows fail the whole read.

Freshness is therefore per request, subject to whatever caching sits in front of the origin. There is no fallback to sample content in `wordpress` mode: a missing or invalid origin is an error, never a silent substitution.

If the read fails, the page answers `503` with `Retry-After: 30`. That is a deliberate, visible failure. A stale or invented news list would be worse, because it looks correct while being wrong.

## Native routes stay native

`/wp-json/**` keeps being served by WordPress itself, and `/checkout/**` keeps being served by WooCommerce. The starter never reimplements cart, checkout, payment, stock, shipping or orders. Those are transactional systems with their own sessions and callbacks; a front-end rebuild is not a reason to move them.

A real project keeps the same reservation and records it in its own copy of the route example before any traffic moves.

## Delivery gateway, edge cache and images

A production hybrid can put one reverse proxy or Node gateway in front of Astro and WordPress. It routes by explicit path family, forwards only the headers and cookies that each path needs, rewrites the `Set-Cookie` domain and `Location`, and serves `/__media/` only from a strict media allowlist; it is never an open proxy. Redirect `www` to the canonical apex with `301` before routing.

Compress text responses at the gateway with `br`, falling back to `gzip`, and send `Vary: Accept-Encoding`; request the upstream with `Accept-Encoding: identity` so text is not compressed twice. Do not compress images. After changing gateway or edge settings, check the actual bytes, content type and cache headers. An edge optimization toggle that depends on cache has no effect while a response is not cacheable (for example, `NFC` with `cache-control: max-age=0`); measure a sample and revert a no-op setting.

For images, align `srcset` and `sizes` with the rendered element width, generate `WebP` variants for the hero and large banners, and keep text overlays as HTML. Measure transfer size in a real browser at mobile and desktop sizes before and after. Bytes are not a load-time measurement; a load-time claim needs a timing tool such as Lighthouse or WebPageTest.

## Offline catalog comparison

`scripts/catalog.mjs` compares two catalog snapshots offline. It reports missing, extra and changed products, and for changed products it names the exact fields that differ: currency code, minor units, price text and stock flag.

Slugs are percent-decoded and Unicode NFC-normalised before comparison, so the encoded and decoded forms of the same Persian slug are one identity, and a duplicate slug inside one snapshot is an error rather than a silent overwrite. Price must be a decimal string and stock must be a boolean, which catches unit mistakes (for example a price written in major units where minor units were expected) at comparison time instead of on a live page.

This check is offline by design. It proves that two snapshots agree; it does not fetch production data and must never be pointed at a live store as a write path.

## Private preview by default

`app.js` is the preview launcher. It is locked until `PREVIEW_PASSWORD` is set to at least 16 characters. While locked, every request answers `503 Preview locked` and the Astro handler is never imported.

Once unlocked, the launcher still protects every response:

- Anonymous requests answer `401` with a `WWW-Authenticate` challenge. The expected credential digest is compared in constant time.
- Only `GET` and `HEAD` are accepted; anything else answers `405`.
- Every preview response carries `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store`.
- The `Authorization` header is removed before the request reaches Astro.
- Each response carries `X-Preview-Revision`. In a packaged bundle this is a fingerprint of the bundle contents, so a reviewer can prove which build they are looking at.

The packaged bundle (`scripts/bundle.py`) rewrites the one absolute server-directory entry to a module-relative URL and refuses to ship if a local build path appears in any member. Build output is not byte-reproducible — Astro embeds a random session key — which is why the revision is a content fingerprint rather than an expectation of identical archive hashes.

## Verification

`scripts/verify.mjs` checks a running preview end to end: the expected revision, one canonical link per page pointing at the configured canonical origin, exactly one `h1` per page, an RTL document, the private headers, a real `404`, and anonymous `401` on pages and assets. It accepts only a bare HTTPS origin or loopback HTTP. A wrong revision or a wrong canonical fails the check.

## Rollback

Rollback is defined per route family in `examples/routes.json`, not improvised during an incident:

- Static pages roll back to the previous approved build.
- Request-time pages roll back to the previous image.
- Native WordPress routes are left unchanged on their original system.
- Transactional routes keep their native implementation and reconcile any pending payments before traffic moves back.

The original WordPress site stays available throughout a migration. It is the rollback, not a legacy to be removed on day one.
