import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function listHtmlFiles(dir = ROOT, rel = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "tests") {
      continue;
    }
    const full = path.join(dir, entry.name);
    const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...listHtmlFiles(full, nextRel));
    } else if (entry.name.endsWith(".html")) {
      out.push(nextRel);
    }
  }
  return out.sort();
}

function sha256Prefix(relPath) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(path.join(ROOT, relPath)))
    .digest("hex")
    .slice(0, 12);
}

function resolveLocalTarget(url, htmlRelPath) {
  if (!url || /^(https?:|mailto:|tel:|#|data:)/i.test(url)) return null;
  const clean = url.split("#")[0].split("?")[0];
  if (!clean) return null;
  const rel = clean.startsWith("/")
    ? clean.slice(1)
    : path.posix.normalize(path.posix.join(path.posix.dirname(htmlRelPath), clean));
  if (!rel || rel === ".") return path.join(ROOT, "index.html");
  const full = path.join(ROOT, rel);
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
    return path.join(full, "index.html");
  }
  return full;
}

const HTML_FILES = listHtmlFiles();

test("only the homepage declares the Rowwise software application", () => {
  const definitions = [];
  const softwareId = "https://rowwise.dev/#software";

  function inspect(value, rel) {
    if (!value || typeof value !== "object") return;
    if (value["@id"] === softwareId || [value["@type"]].flat().includes("SoftwareApplication")) {
      if (rel === "index.html") definitions.push(value);
      else assert.deepEqual(value, { "@id": softwareId }, `${rel}: incomplete app declaration`);
    }
    for (const child of Object.values(value)) inspect(child, rel);
  }

  for (const rel of HTML_FILES) {
    const html = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const [, block] of html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
      inspect(JSON.parse(block), rel);
    }
  }

  assert.equal(definitions.length, 1);
  const [app] = definitions;
  assert.equal(app["@id"], softwareId);
  assert.equal(app["@type"], "SoftwareApplication");
  assert.ok(app.applicationCategory && app.operatingSystem && app.offers.length);
});

test("the changelog references the homepage software entity and describes a collection of releases", () => {
  const changelog = fs.readFileSync(path.join(ROOT, "changelog/index.html"), "utf8");
  const homepage = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const graph = (html) =>
    JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i)[1])["@graph"];
  const collection = graph(changelog).find((entity) => entity["@type"] === "CollectionPage");
  const software = graph(homepage).find((entity) => entity["@type"] === "SoftwareApplication");
  assert.deepEqual(collection.about, { "@id": software["@id"] });
  assert.ok(graph(changelog).some((entity) => entity["@type"] === "BreadcrumbList"));
});

test("all HTML pages have unique titles, valid JSON-LD, intact heading hierarchy, and valid Twitter meta attributes", () => {
  assert.ok(HTML_FILES.length >= 30, `expected >= 30 HTML pages, found ${HTML_FILES.length}`);

  const seenTitles = new Map();

  for (const rel of HTML_FILES) {
    const html = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const isNoindex = /<meta\s+[^>]*name="robots"[^>]*noindex/i.test(html);

    // Unique <title>
    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
    assert.ok(titleMatch, `${rel}: missing <title>`);
    const title = titleMatch[1].replace(/\s+/g, " ").trim();
    assert.ok(title.length > 0, `${rel}: empty <title>`);
    assert.ok(
      !seenTitles.has(title),
      `${rel}: duplicate <title> "${title}" (also in ${seenTitles.get(title)})`,
    );
    seenTitles.set(title, rel);

    // No invalid property="twitter:*" attributes
    assert.equal(
      /property="twitter:/i.test(html),
      false,
      `${rel}: use name="twitter:*" instead of property="twitter:*"`,
    );

    // Privacy check: noindex pages (purchase.html) must never include GA4
    if (isNoindex) {
      assert.equal(
        /googletagmanager|G-XNSVRXYFXT/i.test(html),
        false,
        `${rel}: noindex page must not load GA4 analytics`,
      );
    }

    // Exactly one <h1> and no skipped heading levels
    const headings = [...html.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
    assert.equal(
      headings.filter((lvl) => lvl === 1).length,
      1,
      `${rel}: expected exactly 1 <h1>`,
    );
    for (let i = 1; i < headings.length; i += 1) {
      assert.ok(
        headings[i] <= headings[i - 1] + 1,
        `${rel}: skipped heading level h${headings[i - 1]} -> h${headings[i]}`,
      );
    }

    // Valid JSON-LD blocks on every indexable page
    const jsonLdMatches = [
      ...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi),
    ];
    if (!isNoindex) {
      assert.ok(jsonLdMatches.length >= 1, `${rel}: missing JSON-LD structured data`);
    }
    for (const [idx, m] of jsonLdMatches.entries()) {
      assert.doesNotThrow(
        () => JSON.parse(m[1]),
        `${rel}: invalid JSON-LD block #${idx}`,
      );
    }
  }
});

test("canonical URLs match sitemap.xml 1:1 with zero duplicates", () => {
  const canonicals = new Map();

  for (const rel of HTML_FILES) {
    const html = fs.readFileSync(path.join(ROOT, rel), "utf8");
    if (/<meta\s+[^>]*name="robots"[^>]*noindex/i.test(html)) continue;
    const m = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/is);
    assert.ok(m, `${rel}: missing <link rel="canonical">`);
    const url = m[1].trim();
    assert.ok(
      !canonicals.has(url),
      `${rel}: duplicate canonical URL ${url} (also in ${canonicals.get(url)})`,
    );
    canonicals.set(url, rel);
  }

  const sitemapXml = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
  const sitemapUrls = [...sitemapXml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(
    (m) => m[1],
  );
  assert.equal(
    sitemapUrls.length,
    new Set(sitemapUrls).size,
    "sitemap.xml contains duplicate <loc> entries",
  );
  assert.deepEqual(
    [...canonicals.keys()].sort(),
    [...sitemapUrls].sort(),
    "canonical URLs and sitemap.xml <loc> entries must match 1:1",
  );
});

test("all local routes, assets, and CSS/JS cache-busting hashes are valid", () => {
  const versionedAssets = [
    "styles.css",
    "script.js",
    "subpage.js",
    "billing-config.js",
    "checkout.js",
    "purchase.js",
  ];
  const expectedHashes = Object.fromEntries(
    versionedAssets.map((file) => [file, sha256Prefix(file)]),
  );

  for (const rel of HTML_FILES) {
    const html = fs.readFileSync(path.join(ROOT, rel), "utf8");

    // Check versioned CSS/JS query hashes
    for (const [asset, expected] of Object.entries(expectedHashes)) {
      const escaped = asset.replace(".", "\\.");
      const re = new RegExp(`(?:href|src)="\\/?${escaped}\\?v=([0-9a-f]+)"`, "g");
      for (const m of html.matchAll(re)) {
        assert.equal(
          m[1],
          expected,
          `${rel}: stale cache-busting hash for ${asset} (got ${m[1]}, expected ${expected})`,
        );
      }
    }

    // Check every local href and src resolves on disk
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const target = resolveLocalTarget(m[1], rel);
      if (target) {
        assert.ok(
          fs.existsSync(target),
          `${rel}: broken local reference "${m[1]}" -> ${path.relative(ROOT, target)}`,
        );
      }
    }
  }
});

test("404.html is noindex and uses only root-relative local links and assets", () => {
  const html = fs.readFileSync(path.join(ROOT, "404.html"), "utf8");
  assert.match(html, /<meta\s+name="robots"\s+content="noindex/i);
  assert.equal(/googletagmanager|G-XNSVRXYFXT/i.test(html), false);

  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = m[1];
    if (/^(https?:|mailto:|tel:|#|data:)/i.test(url)) continue;
    assert.ok(
      url.startsWith("/"),
      `404.html must use root-relative URLs so nested paths resolve cleanly (found "${url}")`,
    );
  }
});

test("feed.xml is valid RSS 2.0 and all internal item links resolve to existing pages", () => {
  const xml = fs.readFileSync(path.join(ROOT, "feed.xml"), "utf8");
  assert.match(xml, /<rss\s+version="2\.0"/);
  assert.match(
    xml,
    /<atom:link\s+href="https:\/\/rowwise\.dev\/feed\.xml"\s+rel="self"\s+type="application\/rss\+xml"\s*\/>/,
  );

  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
  assert.ok(items.length >= 10, `expected >= 10 RSS items, found ${items.length}`);

  for (const [idx, itemMatch] of items.entries()) {
    const body = itemMatch[1];
    for (const tag of ["title", "link", "guid", "pubDate", "description"]) {
      assert.match(body, new RegExp(`<${tag}\\b[^>]*>[^<]+</${tag}>`), `feed.xml item #${idx} missing <${tag}>`);
    }
    const linkMatch = body.match(/<link>([^<]+)<\/link>/);
    const url = linkMatch[1].trim();
    assert.ok(url.startsWith("https://rowwise.dev/"), `unexpected feed link: ${url}`);
    const pathname = url.replace("https://rowwise.dev", "");
    const target = resolveLocalTarget(pathname, "feed.xml");
    assert.ok(
      target && fs.existsSync(target),
      `feed.xml item #${idx} link "${url}" does not resolve on disk`,
    );
  }
});
