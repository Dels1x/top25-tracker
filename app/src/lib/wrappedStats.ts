/**
 * Computation layer for the hidden Wrapped recap (see App.tsx for the route).
 * Built on the same stats.ts aggregations as every other view, scoped to one
 * calendar year via StatsOptions.startMonth/endMonth. Cross-person stats
 * (shared songs, who called it first, taste overlap) compare against the
 * other people in the dataset.
 *
 * Scoring options are fixed rather than taken from the main site's toggles:
 * linked artists ON (Mount Eerie and The Microphones count as "Phil Elverum"),
 * band members OFF (Deftones doesn't add a "Chino Moreno" row), producers
 * OFF, duos OFF, repeats counted once.
 */
import type { Dataset, Track } from "../data/types";
import {
  allTracks,
  albumTotals,
  artistTotals,
  eraTotals,
  genreTotals,
  trackKey,
  type StatsOptions,
} from "./stats";
import { MAIN_GENRES, UNTAGGED_GENRE } from "./artistGenres";
import { UNKNOWN_ALBUM } from "./albumBuckets";
import { releaseMonth, releaseYear, UNKNOWN_ERA } from "./releaseEra";

export const WRAPPED_YEAR = 2026;
const YEAR_START = `${WRAPPED_YEAR}-01`;
const YEAR_END = `${WRAPPED_YEAR}-12`;
const PREV_START = `${WRAPPED_YEAR - 1}-01`;
const PREV_END = `${WRAPPED_YEAR - 1}-12`;

const SCORING: StatsOptions = {
  includeDuplicates: false,
  showLinkedArtists: true,
  showBandMembers: false,
  showProducers: false,
  showDuos: false,
};
const YEAR_OPTIONS: StatsOptions = { ...SCORING, startMonth: YEAR_START, endMonth: YEAR_END };

/** Minimum songs this year for an artist to qualify as a Discovery of the Year. */
const DISCOVERY_MIN_SONGS = 5;
const LIST_SIZE = 10;
const EXAMPLE_SONGS = 6;

type YearTrack = Track & { month: string; person: string; points: number; firstMonth?: string };

export interface SongRef {
  title: string;
  artists: string;
  spotifyId: string | null;
  rank: number;
  month: string;
}

export interface RankedEntry {
  name: string;
  count: number;
  /** A representative track for cover art. */
  coverId: string | null;
}

export interface TopArtistEntry extends RankedEntry {
  /** Position in last year's leaderboard, or null if they weren't on it. */
  lastYearRank: number | null;
}

export interface DiscoveryEntry extends RankedEntry {
  priorCount: number;
}

export interface MonthCount {
  month: string;
  count: number;
}

export interface CalledFirstEntry {
  artist: string;
  yourMonth: string;
  others: Array<{ person: string; month: string }>;
}

export interface WrappedData {
  person: string;
  friends: string[];
  totalSongs: number;
  monthsActive: number;
  uniqueArtists: number;
  uniqueAlbums: number;
  totalListeningMs: number;
  firstPick: SongRef | null;
  lastPick: SongRef | null;
  topArtists: TopArtistEntry[];
  topArtistFriendCounts: Array<{ person: string; count: number }>;
  discoveries: DiscoveryEntry[];
  topAlbums: RankedEntry[];
  topGenres: RankedEntry[];
  topSubgenres: RankedEntry[];
  decades: Array<{ name: string; count: number }>;
  topReleaseYear: { year: string; count: number } | null;
  freshShare: number;
  oldestSong: (SongRef & { year: number }) | null;
  releaseMonthFavorites: Array<{ month: number; song: SongRef | null }>;
  hallOfFame: SongRef[];
  discoveryMonth: MonthCount | null;
  loyalMonth: MonthCount | null;
  longestStreak: { name: string; length: number; start: string; end: string; coverId: string | null } | null;
  oneMonthWonder: { name: string; month: string; count: number; coverId: string | null } | null;
  sharedWithFriends: Array<{ person: string; count: number; examples: SongRef[] }>;
  sharedWithEveryone: { count: number; examples: SongRef[] };
  calledFirst: CalledFirstEntry[];
  putOnBy: CalledFirstEntry[];
  overlap: Array<{ person: string; percent: number; sharedArtists: string[] }>;
}

export function monthLabel(month: string, style: "long" | "short" = "long"): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-US", { month: style, year: "numeric" });
}

export function monthName(month: number): string {
  return new Date(2000, month - 1, 1).toLocaleString("en-US", { month: "long" });
}

export function songRef(track: { title: string; creditedArtists: string[]; spotifyId: string | null; rank: number }, month: string): SongRef {
  return {
    title: track.title,
    artists: track.creditedArtists.join(", "),
    spotifyId: track.spotifyId,
    rank: track.rank,
    month,
  };
}

/** Best-ranked track with a Spotify ID among `tracks` matching `match`. */
function coverFor(tracks: YearTrack[], match: (t: YearTrack) => boolean): string | null {
  let best: YearTrack | null = null;
  for (const t of tracks) {
    if (!t.spotifyId || !match(t)) continue;
    if (!best || t.rank < best.rank) best = t;
  }
  return best?.spotifyId ?? null;
}

function monthIndex(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return y * 12 + (m - 1);
}

function firstMonthByArtist(dataset: Dataset, person: string): Map<string, string> {
  const first = new Map<string, string>();
  for (const track of allTracks(dataset, person, SCORING)) {
    const month = track.firstMonth ?? track.month;
    for (const artist of track.scoringArtists) {
      const existing = first.get(artist);
      if (!existing || month < existing) first.set(artist, month);
    }
  }
  return first;
}

function songKeysByPerson(dataset: Dataset, person: string): Set<string> {
  const keys = new Set<string>();
  for (const list of dataset.lists) {
    if (list.person !== person) continue;
    for (const track of list.tracks) keys.add(trackKey(track));
  }
  return keys;
}

function dataStart(dataset: Dataset, person: string): string {
  let start = "9999-99";
  for (const list of dataset.lists) {
    if (list.person === person && list.month < start) start = list.month;
  }
  return start;
}

export function buildWrappedData(dataset: Dataset, person: string): WrappedData {
  const friends = dataset.people.filter((p) => p !== person);
  const tracks: YearTrack[] = allTracks(dataset, person, YEAR_OPTIONS);
  const byMonth = [...tracks].sort((a, b) => a.month.localeCompare(b.month) || a.rank - b.rank);
  const lastMonth = byMonth[byMonth.length - 1]?.month;
  const lastPickTrack = byMonth.find((t) => t.month === lastMonth);
  const yearMonths = Array.from(new Set(tracks.map((t) => t.month))).sort();

  // Top artists, with last year's position for the movement badge.
  const artistRows = artistTotals(dataset, person, YEAR_OPTIONS);
  const lastYearRank = new Map(
    artistTotals(dataset, person, { ...SCORING, startMonth: PREV_START, endMonth: PREV_END }).map(
      (a, i) => [a.artist, i + 1]
    )
  );
  const topArtists: TopArtistEntry[] = artistRows.slice(0, LIST_SIZE).map((a) => ({
    name: a.artist,
    count: a.count,
    coverId: coverFor(tracks, (t) => t.scoringArtists.includes(a.artist)),
    lastYearRank: lastYearRank.get(a.artist) ?? null,
  }));
  const topArtistName = topArtists[0]?.name;
  const topArtistFriendCounts = topArtistName
    ? friends.map((f) => ({
        person: f,
        count: artistTotals(dataset, f, YEAR_OPTIONS).find((a) => a.artist === topArtistName)?.count ?? 0,
      }))
    : [];

  // Discovery of the Year: yearCount / (priorCount + 1), so a couple of old
  // picks barely dent the score while an established favorite drops out.
  const priorCounts = new Map(
    artistTotals(dataset, person, { ...SCORING, endMonth: PREV_END }).map((a) => [a.artist, a.count])
  );
  const discoveries: DiscoveryEntry[] = artistRows
    .filter((a) => a.count >= DISCOVERY_MIN_SONGS)
    .map((a) => {
      const priorCount = priorCounts.get(a.artist) ?? 0;
      return { artist: a.artist, count: a.count, priorCount, score: a.count / (priorCount + 1) };
    })
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, LIST_SIZE)
    .map((d) => ({
      name: d.artist,
      count: d.count,
      priorCount: d.priorCount,
      coverId: coverFor(tracks, (t) => t.scoringArtists.includes(d.artist)),
    }));

  const albumRows = albumTotals(dataset, person, YEAR_OPTIONS);
  const topAlbums: RankedEntry[] = albumRows
    .filter((a) => a.album !== UNKNOWN_ALBUM)
    .slice(0, LIST_SIZE)
    .map((a) => ({
      name: a.album,
      count: a.count,
      coverId: coverFor(tracks, (t) => t.album === a.album),
    }));

  const genreRows = genreTotals(dataset, person, YEAR_OPTIONS).filter((g) => g.genre !== UNTAGGED_GENRE);
  const toEntry = (g: { genre: string; count: number }): RankedEntry => ({
    name: g.genre,
    count: g.count,
    coverId: null,
  });
  const topGenres = genreRows.filter((g) => MAIN_GENRES.has(g.genre)).slice(0, 5).map(toEntry);
  const topSubgenres = genreRows.filter((g) => !MAIN_GENRES.has(g.genre)).slice(0, LIST_SIZE).map(toEntry);

  // Every decade between the oldest and newest pick, including empty ones,
  // so the chart reads as a continuous timeline.
  const decadeCounts = new Map(
    eraTotals(dataset, "decade", person, YEAR_OPTIONS)
      .filter((e) => e.era !== UNKNOWN_ERA)
      .map((e) => [parseInt(e.era, 10), e.count])
  );
  const decadeStarts = Array.from(decadeCounts.keys());
  const decades: Array<{ name: string; count: number }> = [];
  for (let d = Math.min(...decadeStarts); d <= Math.max(...decadeStarts); d += 10) {
    decades.push({ name: `${d}s`, count: decadeCounts.get(d) ?? 0 });
  }
  const yearRow = eraTotals(dataset, "year", person, YEAR_OPTIONS).find((e) => e.era !== UNKNOWN_ERA);
  const freshCount = tracks.filter((t) => releaseYear(t.releaseDate) === WRAPPED_YEAR).length;
  let oldestSong: WrappedData["oldestSong"] = null;
  for (const t of tracks) {
    const year = releaseYear(t.releaseDate);
    if (year !== null && (!oldestSong || year < oldestSong.year)) {
      oldestSong = { ...songRef(t, t.month), year };
    }
  }

  // Favorite song per release month: best-ranked pick among this year's
  // releases, wherever in the year it was picked.
  const releaseMonthFavorites = Array.from({ length: 12 }, (_, i) => {
    let best: YearTrack | null = null;
    for (const t of tracks) {
      if (releaseYear(t.releaseDate) !== WRAPPED_YEAR || releaseMonth(t.releaseDate) !== i + 1) continue;
      if (!best || t.rank < best.rank) best = t;
    }
    return { month: i + 1, song: best ? songRef(best, best.month) : null };
  });

  const hallOfFame: SongRef[] = [];
  for (const list of dataset.lists) {
    if (list.person !== person || list.month < YEAR_START || list.month > YEAR_END) continue;
    const top = list.tracks.find((t) => t.rank === 1);
    if (top) hallOfFame.push(songRef(top, list.month));
  }
  hallOfFame.sort((a, b) => a.month.localeCompare(b.month));

  // New-to-you artists per month, against this person's whole history.
  const myFirst = firstMonthByArtist(dataset, person);
  const newPerMonth = new Map(yearMonths.map((m) => [m, 0]));
  for (const month of myFirst.values()) {
    if (newPerMonth.has(month)) newPerMonth.set(month, newPerMonth.get(month)! + 1);
  }
  let discoveryMonth: MonthCount | null = null;
  let loyalMonth: MonthCount | null = null;
  for (const [month, count] of newPerMonth) {
    if (!discoveryMonth || count > discoveryMonth.count) discoveryMonth = { month, count };
    if (!loyalMonth || count < loyalMonth.count) loyalMonth = { month, count };
  }

  const monthsByArtist = new Map<string, Set<string>>();
  for (const t of tracks) {
    for (const a of t.scoringArtists) {
      if (!monthsByArtist.has(a)) monthsByArtist.set(a, new Set());
      monthsByArtist.get(a)!.add(t.month);
    }
  }
  const yearCount = new Map(artistRows.map((a) => [a.artist, a.count]));

  let longestStreak: WrappedData["longestStreak"] = null;
  for (const [name, months] of monthsByArtist) {
    const sorted = Array.from(months).sort();
    let runStart = 0;
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && monthIndex(sorted[i]) !== monthIndex(sorted[i - 1]) + 1) runStart = i;
      const length = i - runStart + 1;
      const better =
        !longestStreak ||
        length > longestStreak.length ||
        (length === longestStreak.length && (yearCount.get(name) ?? 0) > (yearCount.get(longestStreak.name) ?? 0));
      if (better) {
        longestStreak = { name, length, start: sorted[runStart], end: sorted[i], coverId: null };
      }
    }
  }
  if (longestStreak) {
    const streakName = longestStreak.name;
    longestStreak.coverId = coverFor(tracks, (t) => t.scoringArtists.includes(streakName));
  }

  let oneMonthWonder: WrappedData["oneMonthWonder"] = null;
  for (const [name, months] of monthsByArtist) {
    if (months.size !== 1) continue;
    const count = yearCount.get(name) ?? 0;
    if (count > 1 && (!oneMonthWonder || count > oneMonthWonder.count)) {
      const month = Array.from(months)[0];
      oneMonthWonder = {
        name,
        month,
        count,
        coverId: coverFor(tracks, (t) => t.scoringArtists.includes(name)),
      };
    }
  }

  // Shared songs: this person's picks from this year that a friend also
  // picked at any point in their history.
  const friendKeys = new Map(friends.map((f) => [f, songKeysByPerson(dataset, f)]));
  const bestFirst = [...tracks].sort((a, b) => a.rank - b.rank || a.month.localeCompare(b.month));
  const sharedWithFriends = friends.map((f) => {
    const matches = bestFirst.filter((t) => friendKeys.get(f)!.has(trackKey(t)));
    return {
      person: f,
      count: matches.length,
      examples: matches.slice(0, EXAMPLE_SONGS).map((t) => songRef(t, t.month)),
    };
  });
  const everyoneMatches = bestFirst.filter((t) => friends.every((f) => friendKeys.get(f)!.has(trackKey(t))));
  const sharedWithEveryone = {
    count: everyoneMatches.length,
    examples: everyoneMatches.slice(0, LIST_SIZE).map((t) => songRef(t, t.month)),
  };

  // Who called it first. A month only counts as "before" someone else if
  // that person's lists already existed then - otherwise people whose data
  // starts later would lose every comparison by default.
  const myStart = dataStart(dataset, person);
  const friendFirst = new Map(friends.map((f) => [f, firstMonthByArtist(dataset, f)]));
  const friendStart = new Map(friends.map((f) => [f, dataStart(dataset, f)]));
  const calledFirst: CalledFirstEntry[] = [];
  const putOnBy: CalledFirstEntry[] = [];
  for (const artist of monthsByArtist.keys()) {
    const mine = myFirst.get(artist);
    if (!mine) continue;
    const others = friends
      .map((f) => ({ person: f, month: friendFirst.get(f)!.get(artist) }))
      .filter((o): o is { person: string; month: string } => o.month !== undefined);
    if (others.length === 0) continue;
    const beatAll = others.every((o) => mine < o.month && mine >= friendStart.get(o.person)!);
    const beaten = others.filter((o) => o.month < mine && o.month >= myStart);
    const entry = { artist, yourMonth: mine, others };
    if (beatAll) calledFirst.push(entry);
    else if (beaten.length > 0) putOnBy.push({ ...entry, others: beaten });
  }
  const byYearCount = (a: CalledFirstEntry, b: CalledFirstEntry) =>
    (yearCount.get(b.artist) ?? 0) - (yearCount.get(a.artist) ?? 0);
  calledFirst.sort(byYearCount);
  putOnBy.sort(byYearCount);

  // Taste overlap: shared artists / combined artists, this year only.
  const myArtists = new Set(monthsByArtist.keys());
  const overlap = friends.map((f) => {
    const theirs = new Map(artistTotals(dataset, f, YEAR_OPTIONS).map((a) => [a.artist, a.count]));
    const shared = Array.from(myArtists).filter((a) => theirs.has(a));
    const union = new Set([...myArtists, ...theirs.keys()]);
    return {
      person: f,
      percent: union.size > 0 ? (shared.length / union.size) * 100 : 0,
      sharedArtists: shared
        .sort((a, b) => (yearCount.get(b) ?? 0) + (theirs.get(b) ?? 0) - ((yearCount.get(a) ?? 0) + (theirs.get(a) ?? 0)))
        .slice(0, 5),
    };
  });

  return {
    person,
    friends,
    totalSongs: tracks.length,
    monthsActive: yearMonths.length,
    uniqueArtists: artistRows.length,
    uniqueAlbums: albumRows.filter((a) => a.album !== UNKNOWN_ALBUM).length,
    totalListeningMs: tracks.reduce((sum, t) => sum + (t.durationMs ?? 0), 0),
    firstPick: byMonth[0] ? songRef(byMonth[0], byMonth[0].month) : null,
    lastPick: lastPickTrack ? songRef(lastPickTrack, lastPickTrack.month) : null,
    topArtists,
    topArtistFriendCounts,
    discoveries,
    topAlbums,
    topGenres,
    topSubgenres,
    decades,
    topReleaseYear: yearRow ? { year: yearRow.era, count: yearRow.count } : null,
    freshShare: tracks.length > 0 ? freshCount / tracks.length : 0,
    oldestSong,
    releaseMonthFavorites,
    hallOfFame,
    discoveryMonth,
    loyalMonth,
    longestStreak,
    oneMonthWonder,
    sharedWithFriends,
    sharedWithEveryone,
    calledFirst,
    putOnBy,
    overlap,
  };
}
