# Rowwise website

This repository hosts the static website for **Rowwise 1.0.8**, the stable desktop database client for macOS, Windows, and Linux. [Downloads](https://rowwise.dev/#download) · [1.0.8 release notes](https://rowwise.dev/changelog/#v1.0.8)

## Stable release

- **macOS** has a signed and notarized universal DMG for Apple silicon and Intel.
- **Windows** has an unsigned x64 NSIS installer.
- **Linux** has an x86-64 AppImage tested on Ubuntu 24.04.

Rowwise is a paid product with a 14-day free trial and perpetual one-time licenses. The launch offer runs through 31 December 2026, with Personal at $49 for two devices and Pro at $69 for five devices. Launch purchases include lifetime updates. See the [pricing page](https://rowwise.dev/#pricing) for current terms.

## Local development

The site runs without a build step or framework.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173. `index.html`, `styles.css` and `script.js` contain the landing page. The logo is synchronized with the desktop app’s Branding v2 selected-row mark; colors follow its graphite/acid palette, with a darker accent for readable text in light mode. Geist is used for UI and Geist Mono for the wordmark and code.

Product previews are clearly labelled illustrative sample data, not screenshots or a live database. Their tab controls support arrow keys, Home and End. Themes follow the device until a choice is saved. Source search and categories combine; all sources remain available without JavaScript. MCP command copying has a manual-selection fallback.

## Connector qualification

The source catalog lists 19 database connectors plus local files. libSQL/Turso, Elasticsearch, OpenSearch, Redshift, Databricks, and Trino have read-only Preview workflows. DynamoDB read-only is qualified on macOS and remains Preview on Windows and Linux. Neon and Supabase connect through PostgreSQL. Preview labels apply to individual connectors.

The local MCP server starts off and defaults to read-only when enabled. MCP returns query data to the connected client, which may send it to its provider.

## Checkout configuration

The public origin in `billing-config.js` points to production NAYMA Billing. Pricing buttons use the download links until the public plans endpoint reports `checkoutEnabled: true`. Once open, the website sends the selected plan alias to Billing and follows the verified production Polar URL. Keep provider credentials server-side. Refresh the script URL content hashes after edits. Run `node --test tests/*.test.mjs` to verify closed and unavailable checkout fallback, plan selection, and redirect validation.

## Verification

Run `node --test tests/*.test.mjs` to check checkout, links, and SEO metadata. When updating the release, verify that the homepage version, download picker, changelog, RSS feed, and `llms.txt` agree.
