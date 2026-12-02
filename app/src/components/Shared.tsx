import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Dataset } from "../data/types";
import {
  sharedSongAlbumTotals,
  sharedSongArtistTotals,
  sharedSongDurationTotals,
  sharedSongEraTotals,
  sharedSongGenreTotals,
  sharedSongsForAlbum,
  sharedSongsForArtist,
  sharedSongsForDuration,
  sharedSongsForEra,
  sharedSongsForGenre,
  songsByPresence,
  type EraGranularity,
  type SharedSong,
  type StatsOptions,
} from "../lib/stats";
import { buildArtistColorMap } from "../lib/colors";
import { formatReleaseDate, yearBucketForTrack, decadeBucketForTrack } from "../lib/releaseEra";
import { formatDuration, formatTotalDuration } from "../lib/durationBuckets";
import { useGenreFilter } from "../lib/useGenreFilter";
import { useRankFilter } from "../lib/useRankFilter";
import { useEraFilter } from "../lib/useEraFilter";
import { usePersistedSetState, usePersistedState } from "../lib/usePersistedState";
import { usePresenceFilter } from "../lib/usePresenceFilter";
import { useWeightByLength } from "../lib/useWeightByLength";
import { GenreFilter } from "./GenreFilter";
import { RankFilter } from "./RankFilter";
import { EraFilter } from "./EraFilter";
import { ArtistFilter } from "./ArtistFilter";
import { ModeSwitch } from "./ModeSwitch";
import { PresenceFilter } from "./PresenceFilter";
import { ToggleCheckbox } from "./ToggleCheckbox";
import { AlbumArt } from "./AlbumArt";
import leaderboardStyles from "./Leaderboard.module.css";
import styles from "./Shared.module.css";

interface SharedProps {
  dataset: Dataset;
  scoringOptions: StatsOptions;
}

type Mode = "artists" | "genres" | "years" | "decades" | "duration" | "albums";

const PAGE_SIZE = 20;
const SONG_PAGE_SIZE = 100;

type SongSortKey = "date" | "title" | "album" | "artists" | "releaseDate" | "duration";
type SortDirection = "asc" | "desc";

const SONG_SORT_COLUMNS: Array<{ key: SongSortKey; label: string; mobileHidden?: boolean }> = [
  { key: "date", label: "Date" },
  { key: "title", label: "Song" },
  { key: "album", label: "Album", mobileHidden: true },
  { key: "artists", label: "Artist(s)" },
  { key: "releaseDate", label: "Released", mobileHidden: true },
  { key: "duration", label: "Length", mobileHidden: true },
];

function formatMonth(month: string): string {
  const [year, m] = month.split("-");
  const date = new Date(Number(year), Number(m) - 1, 1);
  return date.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

/** Earliest appearance across all people/months for a shared song - the "date" sort key, since a shared song has no single rank/month like a per-person track does. */
function earliestAppearance(song: SharedSong): string {
  return song.appearances.reduce(
    (min, a) => (a.month < min ? a.month : min),
    song.appearances[0]?.month ?? ""
  );
}

/**
 * The default sort for "The songs" list below: average, across every person
 * who has this song, of that PERSON'S OWN best (lowest-numbered, since #1 is
 * the best placement) rank among their own appearances of it - not a flat
 * average over every appearance. A person who re-added the same song in two
 * different months (e.g. #9 one month, #14 another) only contributes their
 * #9 once, rather than #9 and #14 both pulling the average toward a worse
 * number - repeatedly re-adding a song you already placed highly shouldn't
 * make its average look worse than someone who only ever placed it once.
 */
function averagePlacement(song: SharedSong): number {
  const bestByPerson = new Map<string, number>();
  for (const a of song.appearances) {
    const prev = bestByPerson.get(a.person);
    if (prev === undefined || a.rank < prev) bestByPerson.set(a.person, a.rank);
  }
  const bests = Array.from(bestByPerson.values());
  return bests.reduce((sum, r) => sum + r, 0) / bests.length;
}

export function Shared({ dataset, scoringOptions }: SharedProps) {
  const [mode, setMode] = usePersistedState<Mode>("top25tracker:sharedMode", "artists");
  const [query, setQuery] = useState("");
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [artistLimit, setArtistLimit] = useState(PAGE_SIZE);
  const [songLimit, setSongLimit] = useState(SONG_PAGE_SIZE);
  const [sortKey, setSortKey] = useState<SongSortKey>("date");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const {
    selected: selectedGenres,
    toggleNode: toggleGenre,
    selectAll: selectAllGenres,
    selectNone: selectNoneGenres,
  } = useGenreFilter("shared");
  const [maxRank, setMaxRank] = useRankFilter("shared");
  const {
    selectedYears,
    toggleYear,
    setSelectedYears,
    selectedDecades,
    toggleDecade,
    setSelectedDecades,
  } = useEraFilter("shared");
  const [selectedArtists, setSelectedArtists] = usePersistedSetState(
    "top25tracker:artistFilter:shared",
    () => []
  );
  const { requirementFor, cycle: cyclePresence, presenceMap } = usePresenceFilter(dataset.people);
  // "shared" key, same flat (non-per-person) persistence convention
  // useGenreFilter("shared")/showHalfDecades:shared already use for this
  // component - weightByLength (unlike weightByRank, never wired in here -
  // see StatsOptions.weightByLength's own doc comment for why length
  // generalizes to Shared's songs but placement doesn't) is otherwise
  // identical in spirit to Leaderboard's own weight checkbox.
  const [weightByLength, setWeightByLength] = useWeightByLength("shared");

  const isGenreMode = mode === "genres";
  const isEraMode = mode === "years" || mode === "decades";
  const isDurationMode = mode === "duration";
  const isAlbumMode = mode === "albums";
  const isArtistMode = mode === "artists";
  // Albums (like artists, and unlike genre/era/duration's small fixed bucket
  // counts) can number in the hundreds (918 unique albums in the real
  // dataset) - so it joins artist mode's pagination rather than the "show
  // everything" treatment genre/era/duration mode get here, same reasoning
  // as Leaderboard's own isPaginatedMode.
  const isPaginatedMode = isArtistMode || isAlbumMode;
  // Decades mode's own split - see the identical checkbox/comment in
  // Leaderboard.tsx. Shared isn't person-scoped (spans everyone), so this
  // persists under a flat key, same precedent useGenreFilter("shared") and
  // usePresenceFilter already set for this component's own filters.
  const [showHalfDecades, setShowHalfDecades] = usePersistedState(
    "top25tracker:showHalfDecades:shared",
    false
  );
  const eraGranularity: EraGranularity =
    mode === "decades" ? (showHalfDecades ? "half-decade" : "decade") : "year";
  const noun =
    mode === "decades"
      ? showHalfDecades
        ? "half-decade"
        : "decade"
      : mode === "years"
        ? "year"
        : isDurationMode
          ? "duration"
          : isAlbumMode
            ? "album"
            : isGenreMode
              ? "genre"
              : "artist";

  // Which songs qualify changes with the per-person required/any/excluded
  // buttons (songsByPresence) and now also the Rank/Year/Decade/Artist
  // filters below (all per-track cutoffs applied inside songsByPresence
  // itself) - but never with the identity toggles (that's keyed by raw
  // trackKey) - those only change WHO gets credited on a qualifying song,
  // resolved the same way allTracks does, honoring showLinkedArtists/
  // showProducers/showDuos from the shared options row.
  const songOptions: StatsOptions = useMemo(
    () => ({
      ...scoringOptions,
      maxRank: maxRank === 25 ? undefined : maxRank,
      yearFilter: selectedYears,
      decadeFilter: selectedDecades,
      artistFilter: selectedArtists,
    }),
    [scoringOptions, maxRank, selectedYears, selectedDecades, selectedArtists]
  );
  const songs = useMemo(
    () => songsByPresence(dataset, presenceMap, songOptions),
    [dataset, presenceMap, songOptions]
  );
  const allRequired = useMemo(
    () => dataset.people.every((p) => requirementFor(p) === "required"),
    [dataset.people, requirementFor]
  );
  const allAny = useMemo(
    () => dataset.people.every((p) => requirementFor(p) === "any"),
    [dataset.people, requirementFor]
  );

  // Option lists for the Year/Decade/Artist filter pickers - derived from
  // every filter EXCEPT those three themselves (presence + rank still
  // apply), same "derive from the already-narrowed set" pattern Leaderboard/
  // Timeline use, so toggling one of the three doesn't hide the others' own
  // candidate options.
  const filterPickerSongs = useMemo(
    () =>
      songsByPresence(dataset, presenceMap, {
        ...scoringOptions,
        maxRank: maxRank === 25 ? undefined : maxRank,
      }),
    [dataset, presenceMap, scoringOptions, maxRank]
  );
  const artistFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of filterPickerSongs) {
      for (const a of s.creditedArtists) counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [filterPickerSongs]);
  const yearBuckets = useMemo(() => {
    const set = new Set(filterPickerSongs.map((s) => yearBucketForTrack(s.releaseDate)));
    return Array.from(set).sort((a, b) => {
      if (a === "Unknown") return 1;
      if (b === "Unknown") return -1;
      return Number(a) - Number(b);
    });
  }, [filterPickerSongs]);
  const decadeBuckets = useMemo(() => {
    const set = new Set(filterPickerSongs.map((s) => decadeBucketForTrack(s.releaseDate)));
    return Array.from(set).sort((a, b) => {
      if (a === "Unknown") return 1;
      if (b === "Unknown") return -1;
      return Number(a.replace("s", "")) - Number(b.replace("s", ""));
    });
  }, [filterPickerSongs]);

  // Leaderboard of artists/genres/years/decades by how many of the
  // qualifying songs (per the active required/any/excluded buttons, plus
  // Rank/Year/Decade/Artist) they're credited on/bucketed into - see
  // sharedSongArtistTotals/sharedSongGenreTotals/sharedSongEraTotals in
  // stats.ts, mirroring the per-person Leaderboard's own Artists/Genres/
  // Years/Decades mode switch. Counts by scoringArtists like every other
  // leaderboard in the app in artist mode, so a shared Armand Hammer song
  // credits billy woods and E L U C I D individually too.
  const genreOptions: StatsOptions = useMemo(
    () => ({ ...songOptions, genreFilter: selectedGenres, weightByLength }),
    [songOptions, selectedGenres, weightByLength]
  );
  const artistRows = useMemo(
    () => sharedSongArtistTotals(dataset, genreOptions, presenceMap),
    [dataset, genreOptions, presenceMap]
  );
  const genreRows = useMemo(
    () => sharedSongGenreTotals(dataset, genreOptions, presenceMap),
    [dataset, genreOptions, presenceMap]
  );
  const eraRows = useMemo(
    () => sharedSongEraTotals(dataset, eraGranularity, genreOptions, presenceMap),
    [dataset, eraGranularity, genreOptions, presenceMap]
  );
  const durationRows = useMemo(
    () => sharedSongDurationTotals(dataset, genreOptions, presenceMap),
    [dataset, genreOptions, presenceMap]
  );
  const albumRows = useMemo(
    () => sharedSongAlbumTotals(dataset, genreOptions, presenceMap),
    [dataset, genreOptions, presenceMap]
  );
  const totals: Array<{ name: string; total: number; count: number }> = isAlbumMode
    ? albumRows.map((r) => ({ name: r.album, total: r.total, count: r.count }))
    : isDurationMode
      ? durationRows.map((r) => ({ name: r.bucket, total: r.total, count: r.count }))
      : isEraMode
        ? eraRows.map((r) => ({ name: r.era, total: r.total, count: r.count }))
        : isGenreMode
          ? genreRows.map((r) => ({ name: r.genre, total: r.total, count: r.count }))
          : artistRows.map((r) => ({ name: r.artist, total: r.total, count: r.count }));

  // Color follows the ARTIST/GENRE/ERA, not its current rank under the
  // active genre filter - built from the unfiltered ordering (identity
  // toggles + presence filter only, no genreFilter) so toggling a genre
  // checkbox never reshuffles which color a row gets, same fix as
  // Leaderboard/Timeline/the genre views.
  const stableArtistOrder = useMemo(
    () => sharedSongArtistTotals(dataset, scoringOptions, presenceMap).map((t) => t.artist),
    [dataset, scoringOptions, presenceMap]
  );
  const stableGenreOrder = useMemo(
    () => sharedSongGenreTotals(dataset, scoringOptions, presenceMap).map((t) => t.genre),
    [dataset, scoringOptions, presenceMap]
  );
  const stableEraOrder = useMemo(
    () => sharedSongEraTotals(dataset, eraGranularity, scoringOptions, presenceMap).map((t) => t.era),
    [dataset, eraGranularity, scoringOptions, presenceMap]
  );
  const stableDurationOrder = useMemo(
    () => sharedSongDurationTotals(dataset, scoringOptions, presenceMap).map((t) => t.bucket),
    [dataset, scoringOptions, presenceMap]
  );
  const stableAlbumOrder = useMemo(
    () => sharedSongAlbumTotals(dataset, scoringOptions, presenceMap).map((t) => t.album),
    [dataset, scoringOptions, presenceMap]
  );
  const colorMap = useMemo(
    () =>
      buildArtistColorMap(
        isAlbumMode
          ? stableAlbumOrder
          : isDurationMode
          ? stableDurationOrder
          : isEraMode
            ? stableEraOrder
            : isGenreMode
              ? stableGenreOrder
              : stableArtistOrder
      ),
    [
      isAlbumMode,
      isDurationMode,
      isEraMode,
      isGenreMode,
      stableAlbumOrder,
      stableDurationOrder,
      stableEraOrder,
      stableGenreOrder,
      stableArtistOrder,
    ]
  );
  // Every mode except Duration sorts `totals` descending by total, so
  // `totals[0]` is normally the max - but Duration sorts by BUCKET ORDER
  // instead (see sharedSongDurationTotals' own doc comment), so its first
  // row is rarely the largest. Taking the actual max over every row (rather
  // than assuming row 0 is it) keeps bar widths correct in every mode,
  // Duration included - relying on `totals[0]` there was a real bug: bars
  // for a bucket bigger than "Under 1 min" clipped at/overflowed 100%.
  const maxTotal = totals.reduce((m, t) => Math.max(m, t.total), 1);
  // No pagination in genre/era/duration mode - only a handful of buckets
  // total, same as Leaderboard's own precedent. Albums joins artist mode's
  // pagination instead (isPaginatedMode) since its count runs into the
  // hundreds.
  const visibleTotals = isPaginatedMode ? totals.slice(0, artistLimit) : totals;

  // Changing the mode, genre filter, presence buttons, or any identity
  // toggle changes which rows qualify at all (or reshuffles their ranking) -
  // start back at the top rather than keep a "show more" depth from a
  // different filtered view (same as Leaderboard does for its own filters).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(
    () => setArtistLimit(PAGE_SIZE),
    [
      mode,
      selectedGenres,
      scoringOptions,
      presenceMap,
      weightByLength,
      maxRank,
      selectedYears,
      selectedDecades,
      selectedArtists,
    ]
  );

  const isExpandedStillPresent = useMemo(
    () => expandedRow !== null && totals.some((t) => t.name === expandedRow),
    [expandedRow, totals]
  );
  const activeExpandedRow = isExpandedStillPresent ? expandedRow : null;

  const expandedSongs = useMemo(() => {
    if (!activeExpandedRow) return [];
    const result = isAlbumMode
      ? sharedSongsForAlbum(dataset, activeExpandedRow, genreOptions, presenceMap)
      : isDurationMode
      ? sharedSongsForDuration(dataset, activeExpandedRow, genreOptions, presenceMap)
      : isEraMode
        ? sharedSongsForEra(dataset, eraGranularity, activeExpandedRow, genreOptions, presenceMap)
        : isGenreMode
          ? sharedSongsForGenre(dataset, activeExpandedRow, genreOptions, presenceMap)
          : sharedSongsForArtist(dataset, activeExpandedRow, genreOptions, presenceMap);
    return [...result].sort((a, b) => {
      let cmp: number;
      switch (sortKey) {
        case "date":
          cmp = earliestAppearance(a).localeCompare(earliestAppearance(b));
          break;
        case "title":
          cmp = a.title.localeCompare(b.title);
          break;
        case "album":
          cmp = a.album.localeCompare(b.album);
          break;
        case "artists":
          cmp = a.creditedArtists.join(", ").localeCompare(b.creditedArtists.join(", "));
          break;
        case "releaseDate":
          if (a.releaseDate === null && b.releaseDate === null) cmp = 0;
          else if (a.releaseDate === null) cmp = 1;
          else if (b.releaseDate === null) cmp = -1;
          else cmp = a.releaseDate.localeCompare(b.releaseDate);
          break;
        case "duration":
          if (a.durationMs === null && b.durationMs === null) cmp = 0;
          else if (a.durationMs === null) cmp = 1;
          else if (b.durationMs === null) cmp = -1;
          else cmp = a.durationMs - b.durationMs;
          break;
      }
      if (sortKey === "releaseDate" || sortKey === "duration") {
        const aMissing = sortKey === "releaseDate" ? a.releaseDate === null : a.durationMs === null;
        const bMissing = sortKey === "releaseDate" ? b.releaseDate === null : b.durationMs === null;
        if (aMissing || bMissing) return cmp;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [
    dataset,
    activeExpandedRow,
    isAlbumMode,
    isDurationMode,
    isEraMode,
    eraGranularity,
    isGenreMode,
    genreOptions,
    presenceMap,
    sortKey,
    sortDir,
  ]);

  function toggleRow(name: string) {
    setExpandedRow((prev) => (prev === name ? null : name));
  }

  function switchMode(next: Mode) {
    setMode(next);
    setExpandedRow(null);
  }

  function handleSort(key: SongSortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      // Date/releaseDate/duration read most naturally starting from
      // newest/longest; title/album/artists read most naturally starting
      // A-first - same convention Leaderboard uses.
      setSortDir(
        key === "date" || key === "releaseDate" || key === "duration" ? "desc" : "asc"
      );
    }
  }

  // "The songs" list defaults to best-average-placement-first (see
  // averagePlacement's own doc comment) rather than whatever incidental
  // order songsByPresence/the underlying Map happened to produce - a song
  // everyone ranked near #1 reads as more notable than one that only
  // qualified by scraping in at #20-25 for each person, so this is a more
  // meaningful default than an arbitrary one. This is a flat sort over the
  // filtered set, not a user-selectable sort key the way the drill-down
  // panel's Date/Song/Album buttons are - there's no secondary sort axis
  // requested for this list.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q
      ? songs.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.creditedArtists.some((a) => a.toLowerCase().includes(q))
        )
      : songs;
    return [...base].sort((a, b) => averagePlacement(a) - averagePlacement(b));
  }, [songs, query]);

  // The full song list can run into the hundreds (e.g. every song anyone's
  // ever picked, with all presence buttons on "any") and rendering every row
  // at once - each with its own framer-motion mount animation - is what was
  // causing the lag. Page it the same way the artist leaderboard above
  // already pages, just with a bigger page size since these rows are
  // smaller/simpler than the artist rows. Resets to the first page whenever
  // the underlying filtered set changes (search query or presence/identity
  // filters), same reasoning as the artistLimit reset above - an old "show
  // more" depth from a different filtered set isn't meaningful here either.
  useEffect(() => setSongLimit(SONG_PAGE_SIZE), [filtered]);
  const visibleSongs = filtered.slice(0, songLimit);

  return (
    <div className={styles.wrap}>
      <div className={styles.headRow}>
        <h2 className={styles.heading}>
          {allAny ? "Songs from everyone's top 25" : "Songs on everyone's top 25"}
        </h2>
        <p className={styles.sub}>
          {allRequired
            ? `${songs.length} songs have appeared in every one of ${dataset.people.length} people's top 25 at some point (not necessarily the same month)`
            : allAny
              ? `${songs.length} songs have appeared in anyone's top 25 at some point`
              : `${songs.length} songs match the filter below`}
        </p>
      </div>

      <PresenceFilter
        people={dataset.people}
        requirementFor={requirementFor}
        onCycle={cyclePresence}
      />

      <div className={styles.sectionHeadRow}>
        <div>
          <h3 className={styles.sectionHeading}>
            {noun.charAt(0).toUpperCase() + noun.slice(1)}s on those songs
          </h3>
          <p className={styles.sectionSub}>
            {isArtistMode
              ? `${totals.length} artists · counts include feature credits and group/member attribution`
              : `${totals.length} ${noun}s`} &middot; click a {noun} to see its shared songs
            {weightByLength && " · weighted by length"}
            {isEraMode &&
              eraRows.some((r) => r.era === "Unknown") &&
              " · \"Unknown\" is songs with no catalogued release date"}
            {isDurationMode &&
              durationRows.some((r) => r.bucket === "Unknown") &&
              " · \"Unknown\" is songs with no catalogued duration"}
            {isAlbumMode &&
              albumRows.some((r) => r.album === "Unknown") &&
              " · \"Unknown\" is songs with no catalogued album"}
          </p>
        </div>
        <ModeSwitch
          value={mode}
          options={[
            { value: "artists", label: "Artists" },
            { value: "genres", label: "Genres" },
            { value: "years", label: "Years" },
            { value: "decades", label: "Decades" },
            { value: "duration", label: "Duration" },
            { value: "albums", label: "Albums" },
          ]}
          onChange={switchMode}
          aria-label="Rank by"
        />
      </div>

      <div className={leaderboardStyles.filterRow}>
        <RankFilter value={maxRank} onChange={setMaxRank} />
        <ToggleCheckbox
          checked={weightByLength}
          onChange={setWeightByLength}
          label="Weight by length (total listening time)"
        />
      </div>

      {mode === "decades" && (
        <div className={leaderboardStyles.filterRow}>
          <ToggleCheckbox
            checked={showHalfDecades}
            onChange={setShowHalfDecades}
            label="Split decades in half (e.g. 1990-1994 / 1995-1999)"
          />
        </div>
      )}

      <GenreFilter
        selected={selectedGenres}
        onToggle={toggleGenre}
        onSelectAll={selectAllGenres}
        onSelectNone={selectNoneGenres}
      />

      <ArtistFilter
        options={artistFilterOptions}
        selected={selectedArtists}
        onToggle={(name) =>
          setSelectedArtists((prev) => {
            const next = new Set(prev);
            if (next.has(name)) next.delete(name);
            else next.add(name);
            return next;
          })
        }
        onClear={() => setSelectedArtists(new Set())}
      />

      <EraFilter
        label="Filter by release year"
        buckets={yearBuckets}
        selected={selectedYears}
        onToggle={toggleYear}
        onSelectAll={() => setSelectedYears(new Set(yearBuckets))}
        onSelectNone={() => setSelectedYears(new Set())}
      />

      <EraFilter
        label="Filter by release decade"
        buckets={decadeBuckets}
        selected={selectedDecades}
        onToggle={toggleDecade}
        onSelectAll={() => setSelectedDecades(new Set(decadeBuckets))}
        onSelectNone={() => setSelectedDecades(new Set())}
      />

      <ol className={leaderboardStyles.list}>
        {visibleTotals.map((row, index) => {
          const pct = (row.total / maxTotal) * 100;
          const color = colorMap.get(row.name) ?? "var(--text-muted)";
          const isOpen = activeExpandedRow === row.name;
          return (
            <li key={row.name} className={leaderboardStyles.item}>
              <button
                type="button"
                className={leaderboardStyles.row}
                onClick={() => toggleRow(row.name)}
                aria-expanded={isOpen}
              >
                <span className={leaderboardStyles.rank}>{index + 1}</span>
                <span className={leaderboardStyles.name} title={row.name}>
                  {row.name}
                </span>
                <div className={leaderboardStyles.barTrack}>
                  <motion.div
                    className={leaderboardStyles.bar}
                    style={{ background: color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.5, ease: "easeOut", delay: index * 0.015 }}
                  />
                </div>
                <span className={leaderboardStyles.value}>
                  {weightByLength ? `${formatTotalDuration(row.total)} (${row.count})` : row.total}
                </span>
                <span className={leaderboardStyles.chevron} data-open={isOpen} aria-hidden="true">
                  ▾
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    className={leaderboardStyles.panelWrap}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: "easeOut" }}
                  >
                    <div className={styles.artistSongHeaderRow}>
                      <span aria-hidden="true" />
                      {SONG_SORT_COLUMNS.map((col) => (
                        <button
                          key={col.key}
                          type="button"
                          className={
                            col.mobileHidden
                              ? `${styles.artistSongHeaderButton} ${styles.hideOnMobile}`
                              : styles.artistSongHeaderButton
                          }
                          onClick={() => handleSort(col.key)}
                          data-active={sortKey === col.key}
                        >
                          {col.label}
                          {sortKey === col.key && (
                            <span className={styles.sortArrow} aria-hidden="true">
                              {sortDir === "asc" ? "↑" : "↓"}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                    <ul className={styles.artistSongList}>
                      {expandedSongs.map((song) => (
                        <li key={song.trackKey} className={styles.artistSongRow}>
                          <AlbumArt
                            spotifyId={song.spotifyId}
                            alt={song.album || song.title}
                            className={styles.artistSongArt}
                          />
                          <span className={styles.artistSongDate}>
                            {formatMonth(earliestAppearance(song))}
                          </span>
                          <span className={styles.artistSongTitle} title={song.title}>
                            {song.title}
                          </span>
                          <span
                            className={`${styles.artistSongAlbum} ${styles.hideOnMobile}`}
                            title={song.album}
                          >
                            {song.album}
                          </span>
                          <span
                            className={styles.artistSongArtists}
                            title={song.creditedArtists.join(", ")}
                          >
                            {song.creditedArtists.join(", ")}
                          </span>
                          <span className={`${styles.artistSongReleaseDate} ${styles.hideOnMobile}`}>
                            {formatReleaseDate(song.releaseDate) ?? "—"}
                          </span>
                          <span className={`${styles.artistSongDuration} ${styles.hideOnMobile}`}>
                            {formatDuration(song.durationMs) ?? "—"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ol>

      {isPaginatedMode && artistLimit < totals.length && (
        <button
          type="button"
          className={leaderboardStyles.more}
          onClick={() => setArtistLimit((n) => n + PAGE_SIZE)}
        >
          Show more ({totals.length - artistLimit} remaining)
        </button>
      )}

      <h3 className={styles.sectionHeading}>The songs</h3>

      <input
        type="text"
        className={styles.search}
        placeholder="Filter by song or artist..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {filtered.length === 0 ? (
        <p className={styles.empty}>No matches.</p>
      ) : (
        <ol className={styles.list}>
          {visibleSongs.map((song, index) => (
            <motion.li
              key={song.trackKey}
              className={styles.item}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(index * 0.02, 0.4) }}
            >
              <AlbumArt
                spotifyId={song.spotifyId}
                alt={song.album || song.title}
                className={styles.songListArt}
              />
              <div className={styles.songInfo}>
                <span className={styles.title}>{song.title}</span>
                <span className={styles.artists}>{song.creditedArtists.join(", ")}</span>
                <span className={styles.avgPlacement}>
                  Avg placement #{averagePlacement(song).toFixed(1).replace(/\.0$/, "")}
                </span>
              </div>
              <ul className={styles.appearances}>
                {song.appearances
                  .slice()
                  .sort((a, b) => a.person.localeCompare(b.person) || a.month.localeCompare(b.month))
                  .map((a, i) => (
                    <li key={i} className={styles.appearance}>
                      <span className={styles.person}>{a.person}</span>
                      <span className={styles.appearanceDetail}>
                        {formatMonth(a.month)} &middot; #{a.rank}
                      </span>
                    </li>
                  ))}
              </ul>
            </motion.li>
          ))}
        </ol>
      )}

      {songLimit < filtered.length && (
        <button
          type="button"
          className={leaderboardStyles.more}
          onClick={() => setSongLimit((n) => n + SONG_PAGE_SIZE)}
        >
          Show more ({filtered.length - songLimit} remaining)
        </button>
      )}
    </div>
  );
}
