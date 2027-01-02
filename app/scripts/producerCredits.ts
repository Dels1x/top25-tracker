/** Reads top25/producers.json (see fetchProducers.ts) for the data build. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Track } from "../src/data/types.ts";
import { trackKey } from "../src/lib/stats.ts";
import { canonicalArtists } from "./artistAttribution.ts";

export interface ProducerEntry {
  artists: string[];
  title: string;
  /** The matched Genius page, or null when no search result was a sure match. */
  genius: { id: number; title: string; artists: string; url: string } | null;
  /** As Genius spells them. */
  producers: string[];
  /** Where the producers come from, when not from Genius. */
  source?: string;
  /** Search results to check by hand, for unmatched songs. */
  candidates?: string[];
}

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PRODUCERS_PATH = join(__dirname, "..", "..", "top25", "producers.json");

export function readProducerEntries(): Record<string, ProducerEntry> {
  if (!existsSync(PRODUCERS_PATH)) return {};
  return JSON.parse(readFileSync(PRODUCERS_PATH, "utf-8")) as Record<string, ProducerEntry>;
}

/** The song's key in producers.json. */
export function producerEntryKey(track: Pick<Track, "title" | "creditedArtists" | "isrc">): string {
  return trackKey(track).replaceAll("\u0000", " | ");
}

/**
 * Genius name -> the name used here, for producers Genius spells differently
 * in more than capitals, accents and punctuation (those match by themselves).
 */
const GENIUS_NAMES: Record<string, string> = {
  // Names the artist only uses for production.
  "Metal Fingers": "MF DOOM",
  randomblackdude: "Earl Sweatshirt",
  "dj blackpower": "MIKE",
  milo: "R.A.P. Ferreira",
  "Scallops Hotel": "R.A.P. Ferreira",
  "scallops hotel": "R.A.P. Ferreira",
  "Yasiin Bey": "Mos Def",
};

/** "JAY-Z" and "JAŸ-Z" -> "jayz"; the name itself when nothing is left of it. */
function looseName(name: string): string {
  const loose = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
  return loose || name;
}

/**
 * Looks up a track's producers, each under the same name as their artist
 * credits. `artistNames` are all the names used as artists.
 */
export function producerLookup(artistNames: Iterable<string>): (track: Track) => string[] {
  const entries = readProducerEntries();
  const known = new Map<string, string>();
  for (const name of artistNames) known.set(looseName(name), name);
  return (track) => {
    const names = entries[producerEntryKey(track)]?.producers ?? [];
    const canonical = canonicalArtists(
      // "MUDDY (Producer)", "yuni (USA)": Genius tells namesakes apart this way.
      names.map((name) => GENIUS_NAMES[name] ?? name.replace(/\s*\([^)]*\)$/, ""))
    );
    // Names nobody is credited under keep the first spelling seen.
    return [
      ...new Set(
        canonical.map((name) => {
          const loose = looseName(name);
          if (!known.has(loose)) known.set(loose, name);
          return known.get(loose)!;
        })
      ),
    ];
  };
}
