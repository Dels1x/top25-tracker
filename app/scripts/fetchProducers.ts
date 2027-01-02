/**
 * Collects the producers of every hip-hop song from the Genius API into
 * top25/producers.json. Run by hand when new lists are added; the site build
 * only reads the file and never contacts Genius.
 *
 * Needs GENIUS_TOKEN (a Genius client access token) in app/.env.local. Songs
 * already in the file are skipped, so it can be stopped and run again.
 *
 * Run with: npm run fetch:producers [-- --limit 20] [-- --retry-unmatched]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Dataset, Track } from "../src/data/types.ts";
import { genresForSong } from "../src/lib/songGenres.ts";
import { findMatch, searchQueries, type GeniusHit } from "./geniusMatch.ts";
import {
  PRODUCERS_PATH,
  producerEntryKey,
  readProducerEntries,
  type ProducerEntry,
} from "./producerCredits.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, "..", "src", "data", "data.json");
const ENV_PATH = join(__dirname, "..", ".env.local");
const DELAY_MS = 400;
const MAX_TRIES = 5;
const SAVE_EVERY = 10;

if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);
const token = process.env.GENIUS_TOKEN;
if (!token) throw new Error("GENIUS_TOKEN is missing - add it to app/.env.local.");

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function genius<T>(path: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    await sleep(DELAY_MS);
    const res = await fetch(`https://api.genius.com${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => null);
    if (res?.ok) return ((await res.json()) as { response: T }).response;
    if (res?.status === 401) throw new Error("Genius rejected GENIUS_TOKEN (401).");
    const canRetry = !res || res.status === 429 || res.status >= 500;
    if (!canRetry || attempt === MAX_TRIES) {
      throw new Error(`Genius request failed: ${path} (${res?.status ?? "no connection"})`);
    }
    const retryAfter = Number(res?.headers.get("retry-after"));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : attempt * 10_000);
  }
}

async function lookUp(track: Track): Promise<ProducerEntry> {
  const { title, creditedArtists: artists } = track;
  const seen: GeniusHit[] = [];
  let match: GeniusHit | null = null;
  for (const query of searchQueries(title, artists)) {
    const { hits } = await genius<{ hits: Array<{ type: string; result: GeniusHit }> }>(
      `/search?q=${encodeURIComponent(query)}`
    );
    const results = hits.filter((h) => h.type === "song").map((h) => h.result);
    match = findMatch(title, artists, results);
    if (match) break;
    seen.push(...results);
  }
  if (!match) {
    const candidates = seen.slice(0, 5).map((r) => `${r.artist_names} - ${r.title} ${r.url}`);
    return { artists, title, genius: null, producers: [], candidates };
  }
  const { song } = await genius<{ song: { producer_artists?: Array<{ name: string }> } }>(
    `/songs/${match.id}`
  );
  return {
    artists,
    title,
    genius: { id: match.id, title: match.title, artists: match.artist_names, url: match.url },
    producers: (song.producer_artists ?? []).map((p) => p.name),
  };
}

const args = process.argv.slice(2);
const limit = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : Infinity;
const retryUnmatched = args.includes("--retry-unmatched");

const dataset = JSON.parse(readFileSync(DATA_PATH, "utf-8")) as Dataset;
const entries = readProducerEntries();
const save = () => writeFileSync(PRODUCERS_PATH, `${JSON.stringify(entries, null, 1)}\n`);

const todo = new Map<string, Track>();
for (const track of dataset.lists.flatMap((list) => list.tracks)) {
  const key = producerEntryKey(track);
  const known = entries[key];
  if (known && (known.genius || known.source || !retryUnmatched)) continue;
  if (genresForSong(track).includes("Hip-Hop")) todo.set(key, track);
}

const batch = [...todo].slice(0, limit);
console.log(`${todo.size} songs to look up, doing ${batch.length}`);
let done = 0;
try {
  for (const [key, track] of batch) {
    entries[key] = await lookUp(track);
    if (++done % SAVE_EVERY === 0) {
      save();
      console.log(`${done}/${batch.length}`);
    }
  }
} finally {
  if (done > 0) save();
}

const all = Object.values(entries);
console.log(
  `Wrote ${PRODUCERS_PATH}: ${all.length} songs, ${all.filter((e) => !e.genius && !e.source).length} unmatched, ` +
    `${all.filter((e) => e.genius && e.producers.length === 0).length} matched without producers`
);
