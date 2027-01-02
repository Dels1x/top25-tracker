/** Picks the Genius page for one of our songs out of Genius's search results. */

export interface GeniusHit {
  id: number;
  title: string;
  url: string;
  /** Every credited artist as one string, e.g. "Armand Hammer & The Alchemist (Ft. Earl Sweatshirt)". */
  artist_names: string;
}

import { normalizeTitle } from "../src/lib/normalizeTitle.ts";

/** Our name -> the other names Genius files the same artist's songs under. */
const GENIUS_ARTISTS: Record<string, string[]> = {
  "Mos Def": ["Yasiin Bey"],
  "R.A.P. Ferreira": ["milo", "Scallops Hotel"],
  "MF DOOM": ["King Geedorah", "Viktor Vaughn"],
  "Black Kray": ["Sickboyrari"],
  "Goth Money": ["Sickboyrari", "Goth Money Records"],
  "Injury Reserve": ["By Storm"],
};

/** Our title -> Genius's, where one of them has it misspelled, censored or worded differently. */
const GENIUS_TITLES: Record<string, string> = {
  Rigamortus: "Rigamortis",
  "ARE YOU HAPPY?": "ARE U HAPPY?",
  "black samuarai.": "black samurai.",
  "Show Me The Good Life": "Good Life",
  "Legendary Excellence": "LEGENDARYEXELLENCE",
  "Dark Angels The Introduction": "Dark Angel (The Introduction)",
  "One Way or Every N***a With a Budget": "One Way or Every Nigga With a Budget",
  "F*ck Your Ethnicity": "Fuck Your Ethnicity",
  "Third Eye Sh*t": "Third Eye Shit",
  "I'M DAT N****": "I'M DAT NIGGA",
  "Nigggas Thought It Was Autotune LOL ($$$)": "Niggas Thought It Was Autotune LOL ($$$)",
  "Supervillain Theme (Instrumental)": "Supervillain Theme",
  "Sickfit (Instrumental)": "Sickfit",
  "Do Not Fire! (Instrumental)": "Do Not Fire!",
  "Airplanes, Pt. II (feat. Eminem & Hayley Williams of Paramore)": "Airplanes, Part II",
  "Winter Lane (Nujabes Remix)": "Winter Lane (Remix)",
  "It's Your World - Part 1 & 2": "It's Your World, Pt. 1 & 2",
  "Luv(sic.) pt3 (feat. Shing02)": "Luv(sic.) Part 3",
  "The Heart Pt3": "The Heart Part 3",
  "ꞌCosmicꞌ.m4a": "Cosmic",
  "Black and Brown": "Black & Brown",
  "The Dream Shatterer - Capital Punishment Mix": "The Dream Shatterer",
  "Big Pretty Bridges (3 Days Off In Alburquerque)": "Big Pretty Bridges (3 Days off in Albuquerque)",
};

/** Lowercase letters and digits only, accents removed: "JAŸ-Z" -> "jayz". */
function simplify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * Drops what Genius keeps out of titles: "(feat. X)", "[with X]", "ft. X",
 * "prod. X", release tags like "- 2005 Remaster", and file name leftovers.
 */
export function plainTitle(title: string): string {
  const plain = normalizeTitle(GENIUS_TITLES[title] ?? title)
    .replace(/\s*(?:\.(?:m4a|mp3)|\(mp3[^)]*\))$/i, "")
    .replace(/\s+-\s+(?:OFFLINE|Remastered|Bonus Track|Spotify Singles|(?:Explicit|Xplicit) Album Version)$/i, "")
    .replace(/[\s$[(]+prod\b.*$/i, "")
    .replace(/^\d+\.\s*/, "")
    .replace(/\s*[([]\s*(?:feat|ft|featuring|with|prod)\b[^)\]]*[)\]]/gi, "")
    .replace(/\s+(?:feat|ft|featuring|prod)\b\.?\s.*$/i, "")
    .trim();
  return plain || title;
}

/** Words that mean a different recording or page when only one of two titles has them. */
const VERSION_WORDS =
  /\b(?:remix|live|instrumental|acapella|mixed|demo|acoustic|freestyle|mix|cover|translation|traducción|перевод|snippet|reprise|interlude|intro|outro|pt|part)\b/gi;

function versionWords(title: string): string {
  return [...new Set((title.toLowerCase().match(VERSION_WORDS) ?? []).map((w) => (w === "part" ? "pt" : w)))]
    .sort()
    .join();
}

/** What to search for, most likely first, until one search has a match. */
export function searchQueries(title: string, artists: string[]): string[] {
  const names = [artists[0], ...(GENIUS_ARTISTS[artists[0]] ?? []), ...artists.slice(1, 3)];
  return names.map((name) => `${plainTitle(title)} ${name}`);
}

/**
 * The matching hit, or null when none is certain. The title has to be the same
 * once features and punctuation are ignored (or the same apart from extra
 * words that don't mark another version), and one of our artists has to be
 * credited on the page.
 */
export function findMatch(title: string, artists: string[], hits: GeniusHit[]): GeniusHit | null {
  const wanted = simplify(plainTitle(title));
  const names = artists
    .flatMap((artist) => [artist, ...(GENIUS_ARTISTS[artist] ?? [])])
    .map(simplify)
    .filter(Boolean);
  const byArtist = hits.filter((hit) => {
    const credited = hit.artist_names
      .split(/,|&|\(Ft\.|\(feat\.|\(|\)| x /i)
      .map(simplify)
      .filter(Boolean);
    const whole = simplify(hit.artist_names.replace(/\(Ft\..*$/i, ""));
    return names.some((name) => credited.includes(name) || whole === name);
  });
  const exact = byArtist.find((hit) => simplify(plainTitle(hit.title)) === wanted);
  if (exact) return exact;
  // Genius adds translations to foreign titles: "ОЙДА (OIDA)".
  const translated = byArtist.find(
    (hit) =>
      /^[^a-z]+\([^)]*\)$/i.test(hit.title) && simplify(hit.title.replace(/\([^)]*\)$/, "")) === wanted
  );
  if (translated) return translated;
  return (
    byArtist.find((hit) => {
      const found = simplify(plainTitle(hit.title));
      const [short, long] = found.length < wanted.length ? [found, wanted] : [wanted, found];
      return (
        short.length >= 5 &&
        long.startsWith(short) &&
        versionWords(plainTitle(hit.title)) === versionWords(plainTitle(title))
      );
    }) ?? null
  );
}
