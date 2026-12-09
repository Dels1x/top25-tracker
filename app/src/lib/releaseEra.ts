/**
 * Release-year/decade bucketing for a Track - the "Years"/"Decades" modes
 * alongside Leaderboard/Timeline's existing Artists/Genres modes. Unlike
 * genre classification (artistGenres.ts), this needs no hand-maintained
 * lookup table at all - every Track already carries its own `releaseDate`
 * straight from Spotify's catalog (buildData.ts), so the bucket is derived
 * directly from data already on hand, not a judgment call.
 *
 * A track counts toward exactly one year and one decade - unlike genres,
 * where a track can legitimately belong to several buckets via multiple
 * artists/subgenres, a song only has one release date.
 */

export const UNKNOWN_ERA = "Unknown";

/**
 * Pulls the 4-digit release year out of a track's raw `releaseDate`, or null
 * if unknown. Handles two real cases beyond a clean "YYYY-MM-DD"/"YYYY-MM"/
 * "YYYY" string: a missing releaseDate (47 of 3118 tracks in the real
 * dataset), and the literal sentinel "0000" Spotify's own catalog uses for
 * at least one track ("Imported Goods" by Action Bronson) when it has no
 * real release-date metadata - both are "unknown", not year 0.
 */
export function releaseYear(releaseDate: string | null): number | null {
  if (!releaseDate) return null;
  const year = Number(releaseDate.split("-")[0]);
  if (!year) return null; // NaN, or the "0000" sentinel
  return year;
}

/** "1994" -> "1990s". */
export function releaseDecade(year: number): string {
  return `${Math.floor(year / 10) * 10}s`;
}

/**
 * "1994" -> "1990-1994", "1997" -> "1995-1999" - the decade split into its
 * two halves, per the project owner's own spec. Labeled as an explicit
 * "YYYY-YYYY" range rather than something like "1990s (early)" so the bucket
 * boundary is unambiguous at a glance, same reasoning durationBuckets.ts's
 * "6-8 min" (not "6-7 min") label gives for making a non-uniform boundary
 * explicit in the label itself.
 */
export function releaseHalfDecade(year: number): string {
  const decadeStart = Math.floor(year / 10) * 10;
  const halfStart = year - decadeStart < 5 ? decadeStart : decadeStart + 5;
  return `${halfStart}-${halfStart + 4}`;
}

/**
 * The year/decade bucket label(s) a track counts toward - a 1-element array
 * (or empty for UNTAGGED, mirroring genreBucketsForTrack's "no recognized
 * artist" case) so callers can reuse the same "flatMap over bucket list"
 * shape genre totals already use, even though a track only ever has one
 * release year.
 */
export function yearBucketForTrack(releaseDate: string | null): string {
  const year = releaseYear(releaseDate);
  return year === null ? UNKNOWN_ERA : String(year);
}

export function decadeBucketForTrack(releaseDate: string | null): string {
  const year = releaseYear(releaseDate);
  return year === null ? UNKNOWN_ERA : releaseDecade(year);
}

export function halfDecadeBucketForTrack(releaseDate: string | null): string {
  const year = releaseYear(releaseDate);
  return year === null ? UNKNOWN_ERA : releaseHalfDecade(year);
}

/**
 * Release month (1-12) from a raw releaseDate, or null when the date is
 * missing or only has year precision ("YYYY").
 */
export function releaseMonth(releaseDate: string | null): number | null {
  if (!releaseDate || releaseYear(releaseDate) === null) return null;
  const month = Number(releaseDate.split("-")[1]);
  return month >= 1 && month <= 12 ? month : null;
}

/**
 * Formats a track's raw Spotify releaseDate for display - handles the three
 * precisions Spotify's API actually returns (full "YYYY-MM-DD", "YYYY-MM",
 * or just "YYYY" for an older/less-precisely-catalogued release) rather than
 * assuming full precision always parses cleanly - a bare "YYYY" passed to
 * `new Date()` would otherwise get misread as UTC midnight and can print the
 * wrong year in a timezone behind UTC. null (no release date in the source
 * row) renders nothing rather than "Invalid Date".
 */
export function formatReleaseDate(releaseDate: string | null): string | null {
  if (!releaseDate) return null;
  const parts = releaseDate.split("-");
  if (parts.length === 1) return parts[0]; // year-only precision
  const [year, month, day] = parts.map(Number);
  const date = new Date(year, month - 1, day || 1);
  return parts.length === 2
    ? date.toLocaleDateString(undefined, { month: "short", year: "numeric" })
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
