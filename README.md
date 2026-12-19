# Ravik Hybrid WordPress Starter

A public, runnable starter by [Ravik](https://ravik.ir/) for redesigning a WordPress site without giving up the WordPress admin, its content model, or WooCommerce checkout.

The same URL can be rendered in different ways. Stable pages such as the home page are built once and served statically. A page that must stay fresh, such as a news list, is rendered on request from the WordPress REST API. Transactional routes such as checkout stay native on WooCommerce. This repository contains the smallest complete example of that pattern, with tests that prove each behaviour.

## What this starter does

- Builds the home page at build time and serves it as a static page.
- Reads published post summaries at request time from an explicit WordPress origin. A missing or invalid origin fails closed instead of silently showing example content.
- Keeps `/wp-json/**` and `/checkout/**` native by design. The route example in `examples/routes.json` records the owner, render mode, freshness, outage behaviour and rollback for every route family.
- Compares two offline catalog snapshots for currency, minor units, price text and stock, so a redesign cannot quietly change what a product costs.
- Ships a private preview launcher that is locked until a password is configured, answers anonymous requests with `401`, and marks every preview response `noindex` and `no-store`.
- Verifies a running preview against an expected revision and canonical origin before anything is promoted.

## Quick start

Requires Node 22.23.4 or newer. The pinned version is in `.nvmrc`.

```bash
npm ci
npm run build
npm test
```

With the default fixture data, start the private preview locally:

```bash
PREVIEW_PASSWORD=choose-a-long-random-password npm start
```

Open the printed loopback URL and authenticate with user `preview`. Without a password of at least 16 characters the preview answers `503 Preview locked`. That is intentional: a preview that anyone can open is not a preview.

To read real post summaries instead of the fixture, point the adapter at a WordPress origin. Only a bare HTTPS origin, or loopback HTTP for local testing, is accepted.

```bash
CMS_MODE=wordpress WP_ORIGIN=https://your-wordpress-origin npm start
```

The adapter requests published posts only, strips the returned HTML down to text, and refreshes on the next read. If the origin is down, the news page answers `503` with `Retry-After: 30` instead of serving stale or sample content.

## Showcase demo

```bash
npm run build
npm run showcase
```

This writes `artifacts/showcase/index.html`: one self-contained file with the fonts embedded, suitable for a portfolio page or a static host. It needs no server.

## Private preview bundle

```bash
npm run build
npm run bundle
```

This writes `artifacts/preview.zip`: a portable Node bundle with a revision fingerprint, checked so that no local build path ships inside it. Unzip it anywhere, run `npm start` with a preview password, and verify it with:

```bash
PREVIEW_ORIGIN=http://127.0.0.1:PORT PREVIEW_PASSWORD=... EXPECTED_REVISION=<revision> CANONICAL_ORIGIN=https://ravik.ir npm exec -- node scripts/verify.mjs
```

## Catalog comparison

```bash
node scripts/catalog.mjs examples/catalog.json examples/candidate.json
```

Exit code `1` means the two snapshots differ. Slugs are compared after percent-decoding and Unicode NFC normalisation, so an encoded and a decoded form of the same Persian slug count as one identity.

## Environment variables

See `.env.example`. The short version:

- `CANONICAL_ORIGIN` — bare HTTPS origin used for canonical links. Defaults to `https://ravik.ir`.
- `CMS_MODE` — `fixture` or `wordpress`.
- `WP_ORIGIN` — WordPress origin for request-time summaries. Required in `wordpress` mode.
- `PREVIEW_PASSWORD` — at least 16 characters; without it the preview stays locked.
- `HOST` and `PORT` — preview bind address. Defaults to loopback.

## Documentation

- [Architecture](docs/architecture.md) — how each route family is rendered, and why.
- [Migration](docs/migration.md) — preflight, parity checks, gradual route transfer and rollback.
- [Hybrid project skill](skills/software-development/wp-astro-hybrid-kit/SKILL.md) — when to use this starter, deployment, delivery and performance rules.
- Persian versions: [معماری](docs/architecture.fa.md) · [مهاجرت](docs/migration.fa.md)

## What is deliberately not included

This is a starter, not a finished storefront. It has no checkout implementation, no real customer data, no deployment credentials, and no hosting-specific configuration. Transactional routes stay on their original system by design; see the route example for the contract a real project must keep.

## License

MIT. The Vazirmatn font used in the demo is licensed under the SIL Open Font License 1.1; see `public/font-license.txt`.

Built by Ravik — https://ravik.ir/
