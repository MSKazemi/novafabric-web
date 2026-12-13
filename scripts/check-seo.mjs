#!/usr/bin/env node
/**
 * Fails the build when the export breaks a search-indexing invariant.
 *
 * check-links.mjs proves every internal link resolves. This proves that what
 * those links reach tells crawlers one consistent story, checked on what actually
 * shipped (out/), not on the source:
 *
 *   sitemap.xml   every URL is a real page: exported, not a redirect stub, not
 *                 noindex, self-canonical, og:url equal to the canonical, one
 *                 <title>, one meta description, one <h1>, parseable JSON-LD.
 *   pages         every other indexable page is listed (nothing indexable is
 *                 left out of the sitemap).
 *   stubs         a retired URL (components/RedirectStub.tsx) is an instant meta
 *                 refresh whose canonical and og:url name its target. The target
 *                 is a listed page, never another stub (no chains). The stub is
 *                 not listed and carries no noindex (see RedirectStub.tsx).
 *   robots.txt    no group for *, Googlebot or bingbot disallows the site, and
 *                 it points at the sitemap.
 *   descriptions  at most 160 characters on a sitemap page (search engines cut
 *                 longer ones mid-sentence; seven pages did until 2026-10-09).
 *   markdown      every /docs/ page links exactly one Markdown twin
 *                 (rel=alternate type=text/markdown) that was exported, names the
 *                 page as its canonical, and has no relative link left in it (a
 *                 twin is read out of context, where a relative link is dead).
 *   llms          llms.txt and llms-full.txt exist and name every /docs/ page.
 *   claims        no rendered page and no llms.txt says what the product's claim
 *                 matrix marks unsafe: see CLAIMS below. Docs pages are rendered from the
 *                 product repository, so marketing-only wording is checked outside
 *                 /docs/ only.
 *
 * Every rule here exists because its failure is silent: a wrong canonical or a
 * stray noindex renders perfectly and shows up weeks later as a Search Console
 * "Excluded" row. The 2026-10-08 audit found stubs inheriting the home page's
 * og:url, which is how this file started.
 *
 * `node scripts/check-seo.mjs [dir]` checks out/ by default.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = process.argv[2] ? resolve(process.argv[2]) : join(ROOT, "out");
const BASE = "https://novafabric.ai";

/** Longest meta description a sitemap page may carry. */
const MAX_DESCRIPTION = 160;

/**
 * Wording the claim matrix marks "not safe", as rendered text. Each entry names the
 * matrix row it enforces. `marketing: true` = checked outside /docs/ only, where the
 * product docs use the word technically (e.g. the separate multi-tenant `nova
 * server` API) rather than as a claim.
 */
const CLAIMS = [
  { re: /\b(?:4|four|3|three)\s+(?:replay\s+modes|ways\s+to\s+replay)\b/i, row: "Replay: two replay modes and three capsule checks" },
  // Marketing only: the product's docs/concepts.md still says "five replay modes".
  { re: /\b(?:5|five)\s+(?:(?:replay\s+)?modes|ways\s+to\s+replay)\b/i, row: "Replay: two replay modes and three capsule checks", marketing: true },
  { re: /\b(?:8|eight|13|thirteen)\s+(?:framework\s+)?(?:adapters|drop-in\s+wrappers)\b/i, row: "Adapters: 11, experimental" },
  { re: /proof\s+that\s+no\s+secrets|secret-redacted\s+capsules?/i, row: "Secret scanning: secret-scanned, not proof of absence" },
  // The four below mirror BANNED in the product's tests/docs/test_public_claims_match_the_code.py
  // (2026-10-09). A leading double quote exempts a quotation ("write X, not Y").
  { re: /(?<!")\bsecret-redacted\b/i, row: "Secret scanning: secret-scanned, not secret-redacted", marketing: true },
  { re: /(?<!not\s)(?:proof|proves?|attests?)\s+(?:that\s+)?no\s+secrets?\s+(?:leaked|appear|remain)/i, row: "Secret scanning: secret-scanned, not proof of absence", marketing: true },
  { re: /(?<!")\bsigned,?\s+(?:replayable,?\s+|verifiable,?\s+)*(?:Run\s+)?Capsules?\b|\bevery\s+run\s+is\s+signed\b/i, row: "Sealing: opt-in; a capsule is sealable, not signed by default", marketing: true },
  { re: /flight\s+simulator|re-fl(?:y|ies)\s+the\s+route/i, row: "Replay: no flight-simulator metaphor", marketing: true },
  // Found live on /docs/for-researchers/ 2026-10-09; reworded in the product docs (H5 of the product-docs handoff).
  { re: /\bredaction\s+proof\s+intact\b/i, row: "Secret scanning: secret-scanned, never a proof" },
  { re: /\bre-?executes?\s+deterministically\b/i, row: "Replay: mocked replay re-runs against recorded responses; not deterministic re-execution" },
  { re: /\btamper-proof\b/i, row: "Evidence Bundle: tamper-evident, not tamper-proof" },
  { re: /\bcatch(?:es)?\s+regressions\b/i, row: "CI gate: fails on any change" },
  // arXiv v1 RQ1. The retained records do not support it: a page may quote the figure
  // only next to the words that withdraw it.
  { re: /\bno live[- ]model calls?\b[^.]{0,40}?\b10\s*(?:of|\/)\s*10\b/i, row: "replay: RQ1 result withdrawn", unless: /\bwithdrawn\b|\bdo(?:es)? not support\b/i },
  { re: /\bfive-layer\b/i, row: "Architecture: six domains (five planes is the ingestion path only)" },
  { re: /\bmulti-tenant\b/i, row: "Deployment: not multi-tenant", marketing: true },
  { re: /\bcommunity\s+examples?\b/i, row: "Capsule gallery: no third-party capsules yet", marketing: true },
];

/**
 * First occurrence of a banned claim that no `unless` wording nearby excuses. Every
 * occurrence is looked at: an excused quotation must not hide a later bare assertion.
 */
const firstHit = (claim, text) =>
  [...text.matchAll(new RegExp(claim.re, `${claim.re.flags}g`))].find(
    (m) => !claim.unless?.test(text.slice(Math.max(0, m.index - 250), m.index + m[0].length + 250)),
  );

/** Visible text of a page: scripts, styles and tags removed, entities decoded. */
const visibleText = (html) =>
  decode(
    html
      .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ");

/** Framework error pages: served with a real 404 status, never meant for the index. */
const ERROR_PAGES = new Set(["/404/", "/_not-found/"]);

if (!existsSync(join(OUT, "sitemap.xml"))) {
  console.error(`No export with a sitemap found at ${OUT}. Run "npm run build" first.`);
  process.exit(1);
}

function walk(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walk(full));
    else if (entry.name === "index.html") found.push(full);
  }
  return found;
}

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");

/** Reads the head-level SEO tags of one exported page. */
function inspect(file) {
  const html = readFileSync(file, "utf8");
  const head = html.split("</head>")[0];
  const all = (re) => [...head.matchAll(re)].map((m) => decode(m[1]));
  const metaContent = (attr, name) =>
    all(new RegExp(`<meta[^>]*\\b${attr}="${name}"[^>]*\\bcontent="([^"]*)"`, "g")).concat(
      all(new RegExp(`<meta[^>]*\\bcontent="([^"]*)"[^>]*\\b${attr}="${name}"`, "g")),
    );
  const jsonLd = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  return {
    text: visibleText(html.split("</head>").slice(1).join("</head>")),
    titles: all(/<title>([\s\S]*?)<\/title>/g),
    descriptions: metaContent("name", "description"),
    robots: metaContent("name", "robots").join(","),
    canonicals: all(/<link[^>]*\brel="canonical"[^>]*\bhref="([^"]*)"/g),
    markdownTwins: [...head.matchAll(/<link\b[^>]*>/g)]
      .map((m) => m[0])
      .filter((tag) => /\brel="alternate"/.test(tag) && /\btype="text\/markdown"/.test(tag))
      .map((tag) => decode(/\bhref="([^"]*)"/.exec(tag)?.[1] ?? "")),
    ogUrls: metaContent("property", "og:url"),
    refresh: metaContent("http-equiv", "refresh")[0],
    h1: (html.match(/<h1[\s>]/g) || []).length,
    badJsonLd: jsonLd.filter((blob) => {
      try { JSON.parse(blob); return false; } catch { return true; }
    }).length,
  };
}

const problems = [];
const fail = (url, why) => problems.push({ url, why });

const sitemap = new Set([...readFileSync(join(OUT, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
const pages = new Map(
  walk(OUT).map((file) => {
    const rel = file.slice(OUT.length).replace(/index\.html$/, "").replace(/\\/g, "/");
    return [rel || "/", inspect(file)];
  }),
);
const isStub = (path) => Boolean(pages.get(path)?.refresh);
const noindex = (page) => /\bnoindex\b/i.test(page.robots);

// sitemap.xml → real, consistent pages
for (const url of sitemap) {
  if (!url.startsWith(`${BASE}/`)) { fail(url, "sitemap URL is not on the canonical host"); continue; }
  const path = url.slice(BASE.length);
  const page = pages.get(path);
  if (!page) { fail(url, "listed in sitemap.xml but not exported"); continue; }
  if (page.refresh) fail(url, "listed in sitemap.xml but is a redirect stub");
  if (noindex(page)) fail(url, "listed in sitemap.xml but noindex");
  if (page.canonicals.length !== 1 || page.canonicals[0] !== url) fail(url, `canonical is ${JSON.stringify(page.canonicals)}, expected self`);
  if (page.ogUrls.length !== 1 || page.ogUrls[0] !== url) fail(url, `og:url is ${JSON.stringify(page.ogUrls)}, expected the canonical`);
  if (page.titles.length !== 1 || !page.titles[0].trim()) fail(url, `${page.titles.length} <title> elements`);
  if (page.descriptions.length !== 1 || !page.descriptions[0].trim()) fail(url, `${page.descriptions.length} meta descriptions`);
  if (page.h1 !== 1) fail(url, `${page.h1} <h1> elements`);
  if (page.badJsonLd) fail(url, `${page.badJsonLd} JSON-LD block(s) do not parse`);
  if (page.descriptions[0] && page.descriptions[0].length > MAX_DESCRIPTION) {
    fail(url, `meta description is ${page.descriptions[0].length} characters (max ${MAX_DESCRIPTION})`);
  }
  for (const claim of CLAIMS) {
    if (claim.marketing && path.startsWith("/docs/")) continue;
    const hit = firstHit(claim, page.text);
    if (hit) fail(url, `says "${hit[0]}" — claim matrix row "${claim.row}"`);
  }
}

// /docs/ pages → their Markdown twins
const docsUrls = [...sitemap].filter((url) => url.startsWith(`${BASE}/docs/`) && url !== `${BASE}/docs/`);
for (const url of docsUrls) {
  const page = pages.get(url.slice(BASE.length));
  if (!page) continue; // reported above
  if (page.markdownTwins.length !== 1) { fail(url, `${page.markdownTwins.length} text/markdown alternates, expected 1`); continue; }
  const twin = page.markdownTwins[0];
  if (!twin.startsWith(`${BASE}/`) || !twin.endsWith(".md")) { fail(url, `Markdown twin ${twin} is not an absolute .md URL on ${BASE}`); continue; }
  const twinFile = join(OUT, twin.slice(BASE.length));
  if (!existsSync(twinFile)) { fail(url, `Markdown twin ${twin} was not exported`); continue; }
  const markdown = readFileSync(twinFile, "utf8");
  const canonical = /^canonical:\s*(\S+)$/m.exec(markdown.split(/\n---\n/)[0])?.[1];
  if (canonical !== url) fail(twin, `front matter canonical is ${canonical}, expected ${url}`);
  // Fenced code is quoted verbatim, so only prose links count. Line-based, the way
  // lib/docs.ts splits it: a fence opens and closes on a line starting ``` or ~~~.
  let fence = null;
  const prose = markdown
    .split("\n")
    .filter((line) => {
      const marker = /^\s*(```|~~~)/.exec(line)?.[1];
      if (marker) fence = fence === null ? marker : fence === marker ? null : fence;
      return fence === null && !marker;
    })
    .join("\n");
  for (const m of prose.matchAll(/\]\(\s*<?([^)\s>]+)/g)) {
    if (!/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(m[1])) fail(twin, `relative link "${m[1]}" (dead outside the site)`);
  }
}

// llms.txt / llms-full.txt are written for answer engines: they name every docs
// page, and they get the same claim check as the pages (llms-full.txt is the docs
// text, so it is held to the docs rules, not the marketing-only ones).
for (const [name, required, marketing] of [["llms.txt", true, true], ["llms-full.txt", true, false]]) {
  const file = join(OUT, name);
  if (!existsSync(file)) { if (required) fail(`/${name}`, "missing"); continue; }
  const text = readFileSync(file, "utf8");
  for (const claim of CLAIMS) {
    if (claim.marketing && !marketing) continue;
    const hit = firstHit(claim, text);
    if (hit) fail(`/${name}`, `says "${hit[0]}" — claim matrix row "${claim.row}"`);
  }
  const named = new Set([...text.matchAll(/https:\/\/novafabric\.ai\/docs\/[^\s)#"]*\//g)].map((m) => m[0]));
  const missing = docsUrls.filter((url) => !named.has(url));
  if (missing.length) fail(`/${name}`, `does not name ${missing.length} docs page(s), e.g. ${missing.slice(0, 3).join(", ")}`);
}

// every other exported page: either listed, a stub, an error page, or explicitly noindex
for (const [path, page] of pages) {
  const url = `${BASE}${path}`;
  if (sitemap.has(url) || ERROR_PAGES.has(path)) continue;
  if (!page.refresh) {
    if (!noindex(page)) fail(url, "indexable page missing from sitemap.xml");
    continue;
  }
  // redirect stub
  const m = /^0;\s*url=(\/[^\s]*)$/i.exec(page.refresh);
  if (!m) { fail(url, `meta refresh "${page.refresh}" is not an instant redirect to a site path`); continue; }
  const target = `${BASE}${m[1].split("#")[0]}`;
  const targetPath = target.slice(BASE.length);
  if (!sitemap.has(target)) fail(url, `redirect target ${target} is not a listed page`);
  if (isStub(targetPath)) fail(url, `redirect target ${target} is itself a stub (chain)`);
  if (noindex(page)) fail(url, "redirect stub is noindex; rel=canonical + instant refresh only (RedirectStub.tsx)");
  if (page.canonicals.length !== 1 || page.canonicals[0] !== target) fail(url, `stub canonical is ${JSON.stringify(page.canonicals)}, expected ${target}`);
  if (page.ogUrls.length !== 1 || page.ogUrls[0] !== target) fail(url, `stub og:url is ${JSON.stringify(page.ogUrls)}, expected ${target}`);
}

// robots.txt
const robotsFile = join(OUT, "robots.txt");
if (!existsSync(robotsFile)) {
  fail("/robots.txt", "missing");
} else {
  const robots = readFileSync(robotsFile, "utf8");
  if (!robots.includes(`Sitemap: ${BASE}/sitemap.xml`)) fail("/robots.txt", "no Sitemap line for the sitemap");
  // Split into groups: consecutive User-agent lines, then their rules.
  let agents = [], inRules = false;
  for (const raw of robots.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const [key, ...rest] = line.split(":");
    const value = rest.join(":").trim();
    if (/^user-agent$/i.test(key)) {
      if (inRules) { agents = []; inRules = false; }
      agents.push(value.toLowerCase());
    } else {
      inRules = true;
      if (/^disallow$/i.test(key) && value === "/" && agents.some((a) => ["*", "googlebot", "bingbot"].includes(a))) {
        fail("/robots.txt", `"Disallow: /" for ${agents.join(", ")}`);
      }
    }
  }
}

const stubs = [...pages.values()].filter((p) => p.refresh).length;
console.log(`checked ${sitemap.size} sitemap URLs, ${pages.size} exported pages (${stubs} redirect stubs), robots.txt`);
if (problems.length) {
  console.error(`\n${problems.length} SEO invariant violation(s):\n`);
  for (const p of problems) console.error(`  ${p.url}\n    -> ${p.why}`);
  process.exit(1);
}
console.log("no SEO invariant violations");
