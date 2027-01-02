import type { Dataset, Track } from "../data/types";
import { releaseYear } from "./releaseEra";
import { trackKey } from "./stats";

/** One time a person had the song in a monthly top 25. */
export interface ReleasePick {
  person: string;
  /** "YYYY-MM" of the list it was on. */
  month: string;
  rank: number;
}

/** A song that made at least one top 25, placed on the date it came out. */
export interface ReleasedSong {
  key: string;
  /** "YYYY-MM-DD", or "YYYY-MM"/"YYYY" when Spotify doesn't know more. */
  date: string;
  track: Track;
  /** Oldest list first. */
  picks: ReleasePick[];
}

export interface ReleasedAlbum {
  key: string;
  album: string;
  /** The artists on every one of its songs; empty for a compilation. */
  artists: string[];
  /** The earliest date among its songs. */
  date: string;
  /** Best placement first. */
  songs: ReleasedSong[];
  spotifyId: string | null;
}

/**
 * Whether date `a` should be used over `b` for the same song: the earlier one
 * (the single, not the deluxe edition), or the more exact one if they agree
 * as far as the shorter goes ("2013-04-22" over "2013").
 */
function isBetterDate(a: string, b: string): boolean {
  if (a.startsWith(b)) return a.length > b.length;
  if (b.startsWith(a)) return false;
  return a < b;
}

/** Every song anyone picked, once each. `undated` counts those without a release date. */
export function releasedSongs(dataset: Dataset): { songs: ReleasedSong[]; undated: ReleasedSong[] } {
  const byKey = new Map<string, ReleasedSong>();
  for (const list of dataset.lists) {
    for (const track of list.tracks) {
      const key = trackKey(track);
      const date = releaseYear(track.releaseDate) === null ? "" : track.releaseDate!;
      const pick = { person: list.person, month: list.month, rank: track.rank };
      const song = byKey.get(key);
      if (!song) {
        byKey.set(key, { key, date, track, picks: [pick] });
        continue;
      }
      song.picks.push(pick);
      if (date && (!song.date || isBetterDate(date, song.date))) {
        song.date = date;
        song.track = track;
      }
    }
  }
  const all = [...byKey.values()];
  for (const song of all) song.picks.sort((a, b) => a.month.localeCompare(b.month));
  return { songs: all.filter((s) => s.date), undated: all.filter((s) => !s.date) };
}

/** Keeps only the given people's picks, and drops songs none of them had. */
export function songsOfPeople(songs: ReleasedSong[], people: ReadonlySet<string>): ReleasedSong[] {
  return songs.flatMap((song) => {
    const picks = song.picks.filter((p) => people.has(p.person));
    return picks.length > 0 ? [{ ...song, picks }] : [];
  });
}

/** Songs by year ("2016"), month ("2016-05") and day ("2016-05-06"). */
export function indexByPeriod(songs: ReleasedSong[]): Map<string, ReleasedSong[]> {
  const index = new Map<string, ReleasedSong[]>();
  for (const song of songs) {
    for (const length of [4, 7, 10]) {
      if (song.date.length < length) break;
      const period = song.date.slice(0, length);
      const list = index.get(period);
      if (list) list.push(song);
      else index.set(period, [song]);
    }
  }
  return index;
}

function bestRank(song: ReleasedSong): number {
  return Math.min(...song.picks.map((p) => p.rank));
}

/**
 * Whether two songs with the same album name are on the same album, and not on
 * two albums that share a name. Bonus tracks can be dated later than the rest
 * of their album, and a compilation's songs have different main artists.
 */
function isSameRelease(a: ReleasedSong, b: ReleasedSong): boolean {
  return a.date === b.date || a.track.creditedArtists[0] === b.track.creditedArtists[0];
}

/** Albums with the most songs first, then by their best placement. */
export function groupByAlbum(songs: ReleasedSong[]): ReleasedAlbum[] {
  const byName = new Map<string, ReleasedSong[][]>();
  for (const song of songs) {
    // Songs without an album name aren't necessarily related.
    const name = song.track.album.toLowerCase() || song.key;
    const groups = byName.get(name) ?? [];
    const group = groups.find((g) => g.some((s) => isSameRelease(s, song)));
    if (group) group.push(song);
    else groups.push([song]);
    byName.set(name, groups);
  }
  return [...byName.values()]
    .flat()
    .map((group) => {
      const sorted = [...group].sort(
        (a, b) => bestRank(a) - bestRank(b) || a.track.title.localeCompare(b.track.title)
      );
      const first = sorted[0].track;
      const artists = first.creditedArtists.filter((a) =>
        sorted.every((s) => s.track.creditedArtists.includes(a))
      );
      return {
        key: sorted[0].key,
        album: first.album,
        artists,
        date: group.reduce((d, s) => (isBetterDate(s.date, d) ? s.date : d), group[0].date),
        songs: sorted,
        spotifyId: sorted.find((s) => s.track.spotifyId)?.track.spotifyId ?? null,
      };
    })
    .sort(
      (a, b) =>
        b.songs.length - a.songs.length ||
        bestRank(a.songs[0]) - bestRank(b.songs[0]) ||
        a.album.localeCompare(b.album)
    );
}

/** How many of the songs each person had, in `people` order, leaving out zeros. */
export function countByPerson(
  songs: ReleasedSong[],
  people: string[]
): Array<{ person: string; count: number }> {
  return people
    .map((person) => ({
      person,
      count: songs.filter((s) => s.picks.some((p) => p.person === person)).length,
    }))
    .filter((c) => c.count > 0);
}
