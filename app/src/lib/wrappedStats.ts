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
import { directGenresForSong, genresForSong } from "./songGenres";
import { UNKNOWN_ALBUM } from "./albumBuckets";
import { releaseMonth, releaseYear, UNKNOWN_ERA } from "./releaseEra";
import { WRAPPED_YEAR } from "./wrappedRoute";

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

/** YEAR_OPTIONS with each row's `total` as placement points instead of a song count. */
const YEAR_POINTS_OPTIONS: StatsOptions = { ...YEAR_OPTIONS, weightByRank: true };

/** Placement points worth as much as one extra song in a ranking (a #1 pick is 100). */
const POINTS_PER_SONG_GAP = 200;

/**
 * Ranking score: song count decides, placement points break ties, and only a
 * very large points lead makes up for having fewer songs.
 */
function rankingScore(row: { count: number; total: number }): number {
  return row.count + row.total / POINTS_PER_SONG_GAP;
}

function byRankingScore(a: { count: number; total: number }, b: { count: number; total: number }): number {
  return rankingScore(b) - rankingScore(a);
}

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
  /** Placement points behind the ranking (a #1 pick is 100). */
  points: number;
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

export interface TimedSong extends SongRef {
  durationMs: number;
}

/** Small one-off stats for the "odds and ends" slide; each is null when there's nothing notable. */
export interface Oddities {
  /** The most spots one artist took in a single month. */
  takeover: { artist: string; month: string; count: number; coverId: string | null } | null;
  longest: TimedSong | null;
  shortest: TimedSong | null;
  /** The word that shows up in the most song titles. */
  titleWord: { word: string; songs: SongRef[] } | null;
}

/** An artist from a genre the person barely picked before this year. */
export interface OffTasteEntry {
  artist: string;
  /** The song's genre that was rarest in the person's earlier picks. */
  genre: string;
  songs: SongRef[];
  coverId: string | null;
}

export interface DiverseMonth {
  month: string;
  artists: number;
  /** Songs by the month's most-picked artist. */
  topArtistCount: number;
}

export interface MonthLength {
  month: string;
  durationMs: number;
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
  /** Spotify IDs of the top artist's songs this year, best placement first. */
  topArtistSongs: string[];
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
  diverseMonth: DiverseMonth | null;
  longestMonth: MonthLength | null;
  shortestMonth: MonthLength | null;
  longestStreak: { name: string; length: number; start: string; end: string; coverId: string | null } | null;
  oneMonthWonder: { name: string; month: string; count: number; coverId: string | null } | null;
  sharedWithFriends: Array<{ person: string; count: number; examples: SongRef[] }>;
  sharedWithEveryone: { count: number; examples: SongRef[] };
  calledFirst: CalledFirstEntry[];
  putOnBy: CalledFirstEntry[];
  overlap: Array<{ person: string; percent: number; sharedArtists: string[] }>;
  oddities: Oddities;
  offTaste: OffTasteEntry[];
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

/** A takeover or title word needs at least this many songs to be worth a mention. */
const ODDITY_MIN_COUNT = 3;

/** Words too common to be anyone's "word of the year". */
const TITLE_STOPWORDS = new Set(
  "the and for with you your from this that are was not but all can its it's i'm don't feat prod".split(" ")
);

function titleWords(title: string): Set<string> {
  const base = title.replace(/\(.*?\)|\[.*?\]| - .*$/g, "").toLowerCase();
  const words = base.match(/[a-z0-9']+/g) ?? [];
  return new Set(words.map((w) => w.replace(/^'+|'+$/g, "")).filter((w) => w.length >= 3 && !TITLE_STOPWORDS.has(w)));
}

/** The month whose most-picked artist has the fewest songs, then the one with the most artists. */
function findDiverseMonth(monthTracks: YearTrack[]): DiverseMonth | null {
  const countsByMonth = new Map<string, Map<string, number>>();
  for (const t of monthTracks) {
    const counts = countsByMonth.get(t.month) ?? new Map<string, number>();
    countsByMonth.set(t.month, counts);
    for (const a of t.scoringArtists) counts.set(a, (counts.get(a) ?? 0) + 1);
  }
  const months = Array.from(countsByMonth, ([month, counts]) => ({
    month,
    artists: counts.size,
    topArtistCount: Math.max(0, ...counts.values()),
  }));
  months.sort((a, b) => a.topArtistCount - b.topArtistCount || b.artists - a.artists || a.month.localeCompare(b.month));
  return months[0] ?? null;
}

/** Total length of each month's list, longest first. */
function monthLengths(monthTracks: YearTrack[]): MonthLength[] {
  const lengths = new Map<string, number>();
  for (const t of monthTracks) lengths.set(t.month, (lengths.get(t.month) ?? 0) + (t.durationMs ?? 0));
  return Array.from(lengths, ([month, durationMs]) => ({ month, durationMs })).sort(
    (a, b) => b.durationMs - a.durationMs
  );
}

function buildOddities(tracks: YearTrack[]): Oddities {
  let takeover: Oddities["takeover"] = null;
  const perMonthArtist = new Map<string, number>();
  for (const t of tracks) {
    for (const artist of t.scoringArtists) {
      const key = `${t.month}\u0000${artist}`;
      const count = (perMonthArtist.get(key) ?? 0) + 1;
      perMonthArtist.set(key, count);
      if (count >= ODDITY_MIN_COUNT && (!takeover || count > takeover.count)) {
        takeover = { artist, month: t.month, count, coverId: null };
      }
    }
  }
  if (takeover) {
    const { artist, month } = takeover;
    takeover.coverId = coverFor(tracks, (t) => t.month === month && t.scoringArtists.includes(artist));
  }

  const timed = tracks.filter((t) => (t.durationMs ?? 0) > 0).sort((a, b) => b.durationMs! - a.durationMs!);
  const timedRef = (t: YearTrack | undefined): TimedSong | null =>
    t ? { ...songRef(t, t.month), durationMs: t.durationMs! } : null;

  const wordCounts = new Map<string, number>();
  for (const t of tracks) for (const w of titleWords(t.title)) wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
  const [word, count] = [...wordCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? ["", 0];

  return {
    takeover,
    longest: timedRef(timed[0]),
    shortest: timed.length > 1 ? timedRef(timed[timed.length - 1]) : null,
    titleWord:
      count >= ODDITY_MIN_COUNT
        ? {
            word,
            songs: tracks
              .filter((t) => titleWords(t.title).has(word))
              .sort((a, b) => a.month.localeCompare(b.month) || a.rank - b.rank)
              .map((t) => songRef(t, t.month)),
          }
        : null,
  };
}

/** A genre counts as "not your thing" below this share of your picks before the year. */
const OFF_TASTE_MAX_SHARE = 0.05;
const OFF_TASTE_ARTISTS = 3;
/** Artists always on the off-taste slide, whatever their songs' genres: person -> artists as credited. */
const OFF_TASTE_PICKS: Record<string, string[]> = {
  delsix: ["Kero Kero Bonito", "Jane Remover", "100 gecs"],
};

/**
 * Year songs whose every genre was under OFF_TASTE_MAX_SHARE of the person's
 * earlier picks, grouped by lead artist as credited, plus the hand-picked
 * OFF_TASTE_PICKS. Artists whose genre was
 * never picked before come first, then the rarest. Measured against earlier years only, so a
 * genre that took over this year still counts if it was new.
 */
function buildOffTaste(tracks: YearTrack[], priorTracks: Track[], picks: string[]): OffTasteEntry[] {
  if (priorTracks.length === 0) return [];
  const priorCount = new Map<string, number>();
  for (const t of priorTracks) {
    for (const g of genresForSong(t)) priorCount.set(g, (priorCount.get(g) ?? 0) + 1);
  }
  const limit = priorTracks.length * OFF_TASTE_MAX_SHARE;

  const byArtist = new Map<string, { genre: string; genreCount: number; usual: number; tracks: YearTrack[] }>();
  const familiarSongs = new Map<string, number>();
  for (const t of tracks) {
    const genres = genresForSong(t).filter((g) => g !== UNTAGGED_GENRE);
    if (genres.length === 0 || picks.includes(t.creditedArtists[0])) continue;
    const usual = Math.max(...genres.map((g) => priorCount.get(g) ?? 0));
    if (usual >= limit) {
      const artist = t.creditedArtists[0];
      familiarSongs.set(artist, (familiarSongs.get(artist) ?? 0) + 1);
      continue;
    }
    // Stable sort: equally rare genres keep their listed order.
    const [genre] = directGenresForSong(t)
      .filter((g) => g !== UNTAGGED_GENRE)
      .sort((a, b) => (priorCount.get(a) ?? 0) - (priorCount.get(b) ?? 0));
    const artist = t.creditedArtists[0];
    const entry = byArtist.get(artist);
    const genreCount = priorCount.get(genre) ?? 0;
    if (!entry) byArtist.set(artist, { genre, genreCount, usual, tracks: [t] });
    else {
      entry.tracks.push(t);
      entry.usual = Math.min(entry.usual, usual);
    }
  }
  const entryFor = (artist: string, genre: string, artistTracks: YearTrack[]): OffTasteEntry => {
    const songs = [...artistTracks].sort((a, b) => a.rank - b.rank || a.month.localeCompare(b.month));
    return {
      artist,
      genre,
      songs: songs.map((t) => songRef(t, t.month)),
      coverId: coverFor(artistTracks, () => true),
    };
  };
  const picked = picks.flatMap((artist) => {
    const own = tracks.filter((t) => t.creditedArtists[0] === artist);
    return own.length > 0 ? [entryFor(artist, directGenresForSong(own[0])[0], own)] : [];
  });
  const found = [...byArtist]
    // Most of the artist's year songs have to be off-taste, not just a few.
    .filter(([artist, e]) => e.tracks.length > (familiarSongs.get(artist) ?? 0))
    .sort(
      ([, a], [, b]) =>
        a.genreCount - b.genreCount || a.usual - b.usual || b.tracks.length - a.tracks.length
    )
    .slice(0, Math.max(0, OFF_TASTE_ARTISTS - picked.length))
    .map(([artist, e]) => entryFor(artist, e.genre, e.tracks));
  return [...found, ...picked];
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
  const artistRows = artistTotals(dataset, person, YEAR_POINTS_OPTIONS).sort(byRankingScore);
  const lastYearRank = new Map(
    artistTotals(dataset, person, { ...YEAR_POINTS_OPTIONS, startMonth: PREV_START, endMonth: PREV_END })
      .sort(byRankingScore)
      .map((a, i) => [a.artist, i + 1])
  );
  const topArtists: TopArtistEntry[] = artistRows.slice(0, LIST_SIZE).map((a) => ({
    name: a.artist,
    count: a.count,
    points: a.total,
    coverId: coverFor(tracks, (t) => t.scoringArtists.includes(a.artist)),
    lastYearRank: lastYearRank.get(a.artist) ?? null,
  }));
  const topArtistName = topArtists[0]?.name;
  const topArtistSongs = tracks
    .filter((t) => t.spotifyId && topArtistName && t.scoringArtists.includes(topArtistName))
    .sort((a, b) => a.rank - b.rank || a.month.localeCompare(b.month))
    .map((t) => t.spotifyId!);
  const topArtistFriendCounts = topArtistName
    ? friends.map((f) => ({
        person: f,
        count: artistTotals(dataset, f, YEAR_OPTIONS).find((a) => a.artist === topArtistName)?.count ?? 0,
      }))
    : [];

  // Discovery of the Year: this year's ranking score / (priorCount + 1), so a couple of old
  // picks barely dent the score while an established favorite drops out.
  const priorCounts = new Map(
    artistTotals(dataset, person, { ...SCORING, endMonth: PREV_END }).map((a) => [a.artist, a.count])
  );
  const discoveries: DiscoveryEntry[] = artistRows
    .filter((a) => a.count >= DISCOVERY_MIN_SONGS)
    .map((a) => {
      const priorCount = priorCounts.get(a.artist) ?? 0;
      return { artist: a.artist, count: a.count, points: a.total, priorCount, score: rankingScore(a) / (priorCount + 1) };
    })
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, LIST_SIZE)
    .map((d) => ({
      name: d.artist,
      count: d.count,
      points: d.points,
      priorCount: d.priorCount,
      coverId: coverFor(tracks, (t) => t.scoringArtists.includes(d.artist)),
    }));

  const albumRows = albumTotals(dataset, person, YEAR_POINTS_OPTIONS).sort(byRankingScore);
  const topAlbums: RankedEntry[] = albumRows
    .filter((a) => a.album !== UNKNOWN_ALBUM)
    .slice(0, LIST_SIZE)
    .map((a) => ({
      name: a.album,
      count: a.count,
      points: a.total,
      coverId: coverFor(tracks, (t) => t.album === a.album),
    }));

  const genreRows = genreTotals(dataset, person, YEAR_POINTS_OPTIONS)
    .filter((g) => g.genre !== UNTAGGED_GENRE)
    .sort(byRankingScore);
  const toEntry = (g: { genre: string; count: number; total: number }): RankedEntry => ({
    name: g.genre,
    count: g.count,
    points: g.total,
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

  // Repeats count here: these describe each month's list exactly as it was made.
  const monthTracks: YearTrack[] = allTracks(dataset, person, { ...YEAR_OPTIONS, includeDuplicates: true });
  const lengths = monthLengths(monthTracks);

  const monthsByArtist = new Map<string, Set<string>>();
  for (const t of tracks) {
    for (const a of t.scoringArtists) {
      if (!monthsByArtist.has(a)) monthsByArtist.set(a, new Set());
      monthsByArtist.get(a)!.add(t.month);
    }
  }
  const yearCount = new Map(artistRows.map((a) => [a.artist, a.count]));
  const yearScore = new Map(artistRows.map((a) => [a.artist, rankingScore(a)]));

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
        (length === longestStreak.length && (yearScore.get(name) ?? 0) > (yearScore.get(longestStreak.name) ?? 0));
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
    const better =
      !oneMonthWonder ||
      count > oneMonthWonder.count ||
      (count === oneMonthWonder.count && (yearScore.get(name) ?? 0) > (yearScore.get(oneMonthWonder.name) ?? 0));
    if (count > 1 && better) {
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
  const byYearScore = (a: CalledFirstEntry, b: CalledFirstEntry) =>
    (yearScore.get(b.artist) ?? 0) - (yearScore.get(a.artist) ?? 0);
  calledFirst.sort(byYearScore);
  putOnBy.sort(byYearScore);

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
    topArtistSongs,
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
    diverseMonth: findDiverseMonth(monthTracks),
    longestMonth: lengths[0] ?? null,
    shortestMonth: lengths.length > 1 ? lengths[lengths.length - 1] : null,
    longestStreak,
    oneMonthWonder,
    sharedWithFriends,
    sharedWithEveryone,
    calledFirst,
    putOnBy,
    overlap,
    oddities: buildOddities(tracks),
    offTaste: buildOffTaste(tracks, allTracks(dataset, person, { ...SCORING, endMonth: PREV_END }), OFF_TASTE_PICKS[person] ?? []),
  };
}
