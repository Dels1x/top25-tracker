/**
 * Emits a small set of static JSON files under public/api/ so the site's
 * data is reachable by anything that can't execute the client-rendered React
 * app (crawlers, LLMs fetching a URL directly) - this is a plain static SPA
 * (see CLAUDE.md: "no backend/API"), so these are just more build output
 * served as-is by whatever static host serves dist/, not a server endpoint.
 *
 * Deliberately a SMALL, fixed set rather than a mirror of every stats.ts
 * function - data.json alone already contains everything needed to re-derive
 * any aggregate (it's the same full Dataset the frontend imports), so this
 * only adds a per-person leaderboard as a pre-computed convenience, plus an
 * index.json manifest and a human-readable index.html docs page (built from
 * the same ENDPOINTS array below, so they can't drift apart) for discovery.
 * Extend ENDPOINTS if a specific additional aggregate turns out to matter,
 * rather than front-loading every possible endpoint.
 *
 * None of these take query parameters - they're pre-generated static files,
 * not a request-time compute layer, so there's no "start/end/person/genre
 * filter" support here (a static file can't react to a query string). That
 * would need an actual serverless/edge function to evaluate per request,
 * which is a real architecture change for this otherwise fully static
 * project - deliberately out of scope until there's a concrete deploy target
 * to build that for.
 *
 * Run with: npm run build:api (wired into predev/prebuild alongside
 * build:data, since this reads data.json and must stay in sync with it).
 */
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Dataset } from "../src/data/types.ts";
import { artistTotals, type StatsOptions } from "../src/lib/stats.ts";
import { unmatchedSongGenres } from "../src/lib/songGenres.ts";

/**
 * Matches App.tsx's own default checkbox state (includeDuplicates: false,
 * showLinkedArtists: true, showBandMembers/showProducers/showDuos: false) - i.e. what a
 * fresh visitor's Leaderboard tab shows before touching any toggle - so this
 * endpoint reflects what a human actually sees by default, not stats.ts's
 * own bare "every option omitted" defaults (which differ: allTracks treats
 * an omitted includeDuplicates as "include duplicates", not "dedupe").
 */
const DEFAULT_OPTIONS: StatsOptions = {
  includeDuplicates: false,
  showLinkedArtists: true,
  showBandMembers: false,
  showProducers: false,
  showDuos: false,
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, "..", "src", "data", "data.json");
const API_ROOT = join(__dirname, "..", "public", "api");

if (!existsSync(DATA_PATH)) {
  throw new Error(`${DATA_PATH} not found - run "npm run build:data" first.`);
}

const dataset = JSON.parse(readFileSync(DATA_PATH, "utf-8")) as Dataset;

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}

// /api/data.json - the full dataset, unchanged, at a stable public URL.
writeJson(join(API_ROOT, "data.json"), dataset);

// /api/leaderboard/<person>.json - artistTotals under the site's own default
// options for each person, so a consumer doesn't have to re-derive
// scoringArtists/group-expansion/alias-resolution/dedup itself just to
// answer "who is delsix's top artist." Filename is the raw person name
// (e.g. "Kazimir UH2O.json", space and all) - matches the name exactly as
// it appears everywhere else in the app/dataset.people, and a static host
// serves a space-containing filename correctly at the %20-encoded URL a
// browser/fetch produces automatically.
for (const person of dataset.people) {
  const totals = artistTotals(dataset, person, DEFAULT_OPTIONS);
  writeJson(join(API_ROOT, "leaderboard", `${person}.json`), {
    person,
    generatedAt: dataset.generatedAt,
    artists: totals,
  });
}

/**
 * Single source of truth for what endpoints exist, each one's parameters,
 * and its response shape - used to build BOTH /api/index.json (for a
 * machine) and /api/index.html (for a person or an LLM reading it as a
 * page) from the same data, so the two descriptions can't drift apart from
 * each other. There are currently no query parameters at all: every
 * endpoint here is a plain pre-generated static file (see this file's own
 * doc comment) - `parameters: []` is deliberate, not an oversight, and
 * should stay that way until a real per-request compute layer exists to
 * back actual filtering (a static file can't react to a query string).
 */
interface EndpointDoc {
  path: string;
  description: string;
  parameters: Array<{ name: string; description: string }>;
  responseShape: string;
}

const ENDPOINTS: EndpointDoc[] = [
  {
    path: "/api/data.json",
    description:
      "The full dataset: every person's monthly top-25 lists and tracks, as consumed by the site itself.",
    parameters: [],
    responseShape:
      "{ people: string[], generatedAt: string, groupNames: string[], lists: Array<{ person, month, year, monthNum, tracks: Track[] }> }. " +
      "Each Track has rank, title, creditedArtists, scoringArtists, album, releaseDate, durationMs, spotifyId, isrc, genres.",
  },
  {
    path: "/api/leaderboard/<person>.json",
    description:
      "Per-person all-time artist totals (songs per artist), matching the site's own default view " +
      "(repeat songs deduped to their best-ever placement, linked projects merged into their artist, no genre/rank " +
      "filter, no weighting). One file per name in data.json's `people`, named exactly as it appears " +
      'there (e.g. "/api/leaderboard/Kazimir UH2O.json").',
    parameters: [],
    responseShape:
      "{ person: string, generatedAt: string, artists: Array<{ artist: string, total: number, count: number }> }, " +
      "sorted by total descending.",
  },
];

// /api/index.json - a manifest describing what's available, so a consumer
// landing here first doesn't have to guess URLs.
writeJson(join(API_ROOT, "index.json"), {
  generatedAt: dataset.generatedAt,
  people: dataset.people,
  endpoints: ENDPOINTS,
});

// /api/index.html - the same manifest as a readable page, for a person or an
// LLM that follows a link rather than fetching JSON directly.
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

const endpointsHtml = ENDPOINTS.map(
  (e) => `
    <section>
      <h2><code>${escapeHtml(e.path)}</code></h2>
      <p>${escapeHtml(e.description)}</p>
      <p><strong>Parameters:</strong> ${e.parameters.length === 0 ? "none - static file, not computed per-request" : e.parameters.map((p) => `<code>${escapeHtml(p.name)}</code> - ${escapeHtml(p.description)}`).join("; ")}</p>
      <p><strong>Response shape:</strong> <code>${escapeHtml(e.responseShape)}</code></p>
    </section>`
).join("\n");

writeFileSync(
  join(API_ROOT, "index.html"),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>top25tracker API</title>
<meta name="robots" content="noindex" />
<style>
  body { font-family: system-ui, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 16px; line-height: 1.5; }
  code { background: #eee; padding: 1px 5px; border-radius: 4px; }
  section { margin-bottom: 28px; }
  h2 code { font-size: 1.05em; }
</style>
</head>
<body>
<h1>top25tracker API</h1>
<p>Plain static JSON files alongside this static site - no server, no query parameters, generated at
build time from <code>src/data/data.json</code>. See <a href="/api/index.json">/api/index.json</a>
for this same list as machine-readable JSON.</p>
<p><strong>People tracked:</strong> ${dataset.people.map(escapeHtml).join(", ")}</p>
${endpointsHtml}
</body>
</html>
`
);

console.log(`Wrote ${API_ROOT}/`);
console.log(`  data.json`);
console.log(`  leaderboard/<person>.json for: ${dataset.people.join(", ")}`);
console.log(`  index.json`);
console.log(`  index.html`);

for (const song of unmatchedSongGenres(dataset.lists.flatMap((l) => l.tracks))) {
  console.warn(`Song genres: no song matches "${song}" (src/lib/songGenres.ts)`);
}
