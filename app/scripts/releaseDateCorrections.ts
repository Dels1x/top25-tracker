/**
 * Hand-maintained corrections for a track's `Release Date` when Spotify's own
 * catalog has it wrong - same class of problem as SPOTIFY_MISSPELLINGS in
 * artistAttribution.ts (bad metadata on Spotify's end, not a judgment call),
 * applied at build time so it's baked into data.json and every consumer
 * (Leaderboard/Timeline/Replay's Years/Decades mode, Replay's card meta
 * line, etc.) sees the corrected date with no runtime awareness needed.
 *
 * Keyed by artist + ALBUM title (both exactly as they appear in the CSV's
 * `Artist Name(s)`/`Album Name` columns) rather than per-track - a release
 * date is a property of the ALBUM, so one entry corrects every track Spotify
 * credits to that artist/album combo at once, matching how the mistake
 * actually originates (Spotify has the wrong date for the whole release, not
 * one song on it). Only add an entry here once a real case is confirmed
 * wrong - this is a narrow, explicit exception table like
 * SPOTIFY_MISSPELLINGS/ARTIST_ALIASES/GROUP_MEMBERS/
 * DISTINCT_RECORDING_ISRCS, not a general reconciliation against some other
 * source of truth.
 *
 * Current cases:
 * - Bark Psychosis's "Codename: Dustsucker" - Spotify's catalog lists
 *   2005-04-19 (its later/wider reissue date), but the album actually
 *   released 2004-09-01.
 * - Natural Snow Buildings' "The Winter Ray" - Spotify's catalog lists
 *   2024-06-04 (a streaming-upload date, decades off), but the album
 *   actually released around December 2004. The exact day isn't known, so
 *   this uses month-only precision ("YYYY-MM", no day) - the same lower-
 *   precision format Spotify's own catalog already uses for some
 *   less-precisely-known releases (see formatReleaseDate in releaseEra.ts,
 *   which already handles this). Keyed on "NSB Archive" (the raw credited
 *   spelling in the CSV, matching this function's own doc comment below
 *   about keying pre-attribution-resolution) rather than the canonical
 *   "Natural Snow Buildings" SPOTIFY_MISSPELLINGS resolves it to.
 * - Black Kray's "GOTH LUV" - the two `spotify:local:...` tracks on hryash's
 *   Nov 2026 list for this album (no streaming match, so Spotify's catalog
 *   has no release date for them at all - `row["Release Date"]` is empty)
 *   are corrected to the album's true 2014-01-16 release date. Keyed on
 *   "BLACK KRAY AKA SICKBOYRARI" (the raw local-file credited spelling in
 *   the CSV, matching this function's own doc comment about keying
 *   pre-attribution-resolution - same convention as the "NSB Archive" case
 *   above), not the canonical "Black Kray" SPOTIFY_MISSPELLINGS resolves it
 *   to.
 * - al.divino's "Monumentality"/"Facemelt"/"KING MIDAS" - every track from
 *   these three albums on Kazimir UH2O's Nov 2026 list is a
 *   `spotify:local:...` row with no streaming match, so (same as "GOTH LUV"
 *   above) there's no release date to even be wrong about. Corrected to each
 *   album's true release date (Monumentality: 2018-04-12, Facemelt:
 *   2020-07-18, KING MIDAS: 2019-06-19). Keyed on the raw credited spelling
 *   each album's rows actually use - "Al.Divino" for Monumentality/Facemelt,
 *   "al.divino" for KING MIDAS (both resolve to the same canonical
 *   "al.divino" via SPOTIFY_MISSPELLINGS, but correction lookup itself runs
 *   before that resolution, same pre-attribution-resolution convention as
 *   every other entry here).
 */
const RELEASE_DATE_CORRECTIONS: Record<string, string> = {
  "Bark Psychosis\u0000Codename: Dustsucker": "2004-09-01",
  "NSB Archive\u0000The Winter Ray": "2004-12",
  "BLACK KRAY AKA SICKBOYRARI\u0000GOTH LUV": "2014-01-16",
  "Al.Divino\u0000Monumentality": "2018-04-12",
  "Al.Divino\u0000Facemelt": "2020-07-18",
  "al.divino\u0000KING MIDAS": "2019-06-19",
  // Add more here as "artist\u0000album" -> "YYYY-MM-DD" (or "YYYY-MM" when
  // only the month is known), e.g.:
  // "Some Artist\u0000Some Album": "1999-01-01",
};

function correctionKey(artist: string, album: string): string {
  return `${artist}\u0000${album}`;
}

/**
 * Returns the corrected release date for this artist/album, or `fallback`
 * (Spotify's own value) unchanged if no correction applies. `artist` should
 * be the track's own primary/first credited artist as written in the CSV -
 * matching SPOTIFY_MISSPELLINGS's convention of keying on the exact credited
 * spelling, not a resolved/canonical one, since this runs before
 * attribution resolution in buildData.ts.
 */
export function correctedReleaseDate(
  artist: string,
  album: string,
  fallback: string | null
): string | null {
  return RELEASE_DATE_CORRECTIONS[correctionKey(artist, album)] ?? fallback;
}
