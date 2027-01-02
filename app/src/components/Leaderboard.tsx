import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Dataset } from "../data/types";
import {
  albumTotals,
  allTracks,
  artistTotals,
  durationTotals,
  eraTotals,
  genreTotals,
  sortedMonths,
  tracksForAlbum,
  tracksForArtist,
  tracksForDuration,
  tracksForEra,
  tracksForGenre,
  type EraGranularity,
  type StatsOptions,
} from "../lib/stats";
import { buildArtistColorMap } from "../lib/colors";
import { artistCountLabel, isProducerCredit, producerName } from "../lib/producers";
import { MAIN_GENRES } from "../lib/artistGenres";
import { formatReleaseDate, yearBucketForTrack, decadeBucketForTrack } from "../lib/releaseEra";
import { formatDuration, formatTotalDuration } from "../lib/durationBuckets";
import { usePersistedState, usePersistedSetState } from "../lib/usePersistedState";
import { useMonthRange } from "../lib/useMonthRange";
import { useGenreFilter } from "../lib/useGenreFilter";
import { useRankFilter } from "../lib/useRankFilter";
import { useEraFilter } from "../lib/useEraFilter";
import { useWeightByRank } from "../lib/useWeightByRank";
import { useWeightByLength } from "../lib/useWeightByLength";
import { ArtistName } from "./ArtistName";
import { RangePicker } from "./RangePicker";
import { GenreFilter } from "./GenreFilter";
import { RankFilter } from "./RankFilter";
import { EraFilter } from "./EraFilter";
import { ArtistFilter } from "./ArtistFilter";
import { ToggleCheckbox } from "./ToggleCheckbox";
import { ModeSwitch } from "./ModeSwitch";
import { StatsRow } from "./StatsRow";
import { PlayableArt } from "./PlayableArt";
import styles from "./Leaderboard.module.css";
import { formatMonthShort } from "../lib/monthFormat";

interface LeaderboardProps {
  dataset: Dataset;
  person: string;
  scoringOptions: StatsOptions;
}

type Mode = "artists" | "producers" | "genres" | "years" | "decades" | "duration" | "albums";

const PAGE_SIZE = 20;

type SongSortKey = "date" | "rank" | "title" | "album" | "artists" | "releaseDate" | "duration";
type SortDirection = "asc" | "desc";

const SONG_SORT_COLUMNS: Array<{ key: SongSortKey; label: string }> = [
  { key: "date", label: "Date" },
  { key: "rank", label: "#" },
  { key: "title", label: "Song" },
  { key: "album", label: "Album" },
  { key: "artists", label: "Artist(s)" },
  { key: "releaseDate", label: "Released" },
  { key: "duration", label: "Length" },
];

/**
 * Songs-per-artist bar list, OR (via the Artists/Genres/Years/Decades mode
 * switch, same visual language as Compare's own mode switch) songs-per-
 * genre/release-year/release-decade - artists and genres used to be two
 * separate tabs/components (Leaderboard + GenreLeaderboard) that were nearly
 * identical in shape, differing only in which stats.ts functions they called
 * and which controls applied. Merged into one component rather than kept as
 * two, mirroring how Compare already merges its own artists/genres split
 * into one view instead of two tabs.
 *
 * RankFilter ("Top 1/3/5/10/25"), "weight by placement", and the GenreFilter
 * panel are all per-TRACK or per-ARTIST filters (StatsOptions.maxRank/
 * weightByRank/genreFilter) - none of them care what the rows are grouped
 * by, so all three are shown and fully wired in EVERY mode, including genre
 * mode itself (unchecking "Hip-Hop" there drops hip-hop artists'
 * contribution from a mixed-genre track's point total; it doesn't hide the
 * "Hip-Hop" row - the row list is a different axis from the artist-level
 * filter). Only StatsRow (its tiles - "Top artist" etc. - have no genre/era
 * equivalent) and pagination (only ~19 genre buckets, or however many
 * distinct release years/decades exist, vs. potentially hundreds of
 * artists) stay artists-only, exactly matching what the old standalone
 * GenreLeaderboard showed. The 3 artist-identity checkboxes
 * (unite/producers/duos) from `scoringOptions` are likewise NOT hidden in
 * any non-artist mode, matching Compare's own precedent - they're harmless
 * no-ops there (genreTotals/eraTotals/tracksForGenre/tracksForEra simply
 * don't look at them) rather than something the component needs to hide.
 *
 * "years"/"decades" modes bucket by each track's own release date (see
 * releaseEra.ts) - unlike genres, a track only ever has ONE release
 * year/decade (no multi-bucket union), so there's no analogue of a genre
 * hierarchy to build here at all, just a flat bucket list sorted by total
 * like every other mode. `GenreTotal`/`EraTotal` both carry a `count`
 * alongside `total` (mirroring `ArtistTotal.count`) so the value column can
 * show "`N`pts (`count`)" in every mode once weighting is on, not just
 * artists mode.
 *
 * "producers" mode is artists mode narrowed to the "(producer)" rows. It
 * always counts producers, whatever the "Show producers" checkbox says.
 */
export function Leaderboard({ dataset, person, scoringOptions: sharedOptions }: LeaderboardProps) {
  const [mode, setMode] = usePersistedState<Mode>("top25tracker:leaderboardMode", "artists");
  const isProducerMode = mode === "producers";
  const scoringOptions = useMemo<StatsOptions>(
    () => (isProducerMode ? { ...sharedOptions, showProducers: true } : sharedOptions),
    [isProducerMode, sharedOptions]
  );
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [expanded, setExpanded] = useState<string | null>(null);
  // A "jump to" search, NOT a filter - typing suggests matching row names
  // (artist/genre/era/duration-bucket/album, whichever the active mode's
  // rows are) from an autocomplete dropdown; picking one scrolls the
  // unfiltered leaderboard to that row's existing position (expanding
  // `limit` first if it's beyond the current page) and briefly highlights
  // it, rather than narrowing the list down to matches. This mirrors how a
  // real "find in list" control behaves (like Ctrl+F jumping to a match)
  // rather than Shared's own song-list search box, which genuinely filters
  // - the project owner explicitly wanted "a way of quickly going to that
  // artist," not a shorter list. Not persisted - a search is a momentary
  // action, not a standing preference.
  const [query, setQuery] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  // The row name to scroll-to-and-flash once its DOM node exists (set on
  // picking a suggestion, cleared once the flash animation finishes) -
  // separate from `expanded`, since picking a suggestion deliberately does
  // NOT open that row's song-list panel (confirmed with the project owner:
  // scroll + highlight only, no auto-expand).
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const [sortKey, setSortKey] = useState<SongSortKey>("date");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");

  const isGenreMode = mode === "genres";
  const isEraMode = mode === "years" || mode === "decades";
  const isDurationMode = mode === "duration";
  const isAlbumMode = mode === "albums";
  // Decades mode's own split: off (default) buckets by whole decade
  // ("1990s"), on splits each decade into its two 5-year halves
  // ("1990-1994"/"1995-1999") - a finer-grained view of the same release-date
  // data, not a different data source. Purely picks which EraGranularity
  // eraBucketForTrack uses; every other decades-mode control (GenreFilter,
  // RankFilter, weight by placement) composes with it unchanged.
  const [showHalfDecades, setShowHalfDecades] = usePersistedState(
    `top25tracker:showHalfDecades:${person}`,
    false
  );
  const eraGranularity: EraGranularity =
    mode === "decades" ? (showHalfDecades ? "half-decade" : "decade") : "year";
  const isArtistMode = mode === "artists";
  // Albums can number in the hundreds (918 unique albums in the real
  // dataset - same order of magnitude as the "potentially hundreds of
  // artists" case pagination was built for), unlike genres/eras/duration's
  // small fixed bucket counts - so Albums mode paginates too, alongside
  // artists mode, rather than joining genre/era/duration's "show everything"
  // treatment. Producers number in the hundreds as well.
  const isPaginatedMode = isArtistMode || isProducerMode || isAlbumMode;
  // RankFilter / "weight by placement" / GenreFilter are all per-TRACK or
  // per-ARTIST filters (see StatsOptions.maxRank/weightByRank/genreFilter) -
  // none of them care what the ROWS are grouped by, so all three apply
  // equally well in every mode, including genre/era mode itself (unchecking
  // "Hip-Hop" in genre mode drops hip-hop artists' contribution from a
  // mixed-genre track's point total, it doesn't hide the "Hip-Hop" row).
  // Only StatsRow (its tiles - "Top artist" etc. - have no genre/era
  // equivalent) and pagination (only ~19 genre buckets, or however many
  // release years/decades exist, vs. potentially hundreds of artists) stay
  // artists-only.

  const availableMonths = useMemo(() => sortedMonths(dataset, person), [dataset, person]);
  const {
    startIndex,
    endIndex,
    lastIndex,
    rangeOptions,
    availableYears,
    handleSliderChange,
    applyPreset,
    applyYear,
  } = useMonthRange(availableMonths, `leaderboard:${person}`);
  const {
    selected: selectedGenres,
    excluded: excludedGenres,
    toggleNode: toggleGenre,
    selectAll: selectAllGenres,
    selectNone: selectNoneGenres,
  } = useGenreFilter(person);
  const [maxRank, setMaxRank] = useRankFilter(person);
  const {
    selectedYears,
    toggleYear,
    setSelectedYears,
    selectedDecades,
    toggleDecade,
    setSelectedDecades,
  } = useEraFilter(person);
  const [selectedArtists, setSelectedArtists] = usePersistedSetState(
    `top25tracker:artistFilter:${person}`,
    () => []
  );
  const [weightByRank, setWeightByRankRaw] = useWeightByRank(person);
  const [weightByLength, setWeightByLengthRaw] = useWeightByLength(person);
  // Mutually exclusive - "who ranks highest" and "who has the most
  // listening time" don't have a meaningful combined reading (see
  // StatsOptions.weightByLength's own doc comment), so checking one turns
  // the other off rather than letting both stack.
  function setWeightByRank(value: boolean) {
    setWeightByRankRaw(value);
    if (value) setWeightByLengthRaw(false);
  }
  function setWeightByLength(value: boolean) {
    setWeightByLengthRaw(value);
    if (value) setWeightByRankRaw(false);
  }
  // Genre-mode-only display filter - collapses subgenre rows (e.g. "Pop
  // Punk", "Jazz Rap") out of the row list, keeping only top-level genres
  // (plus "Metal", a deliberate exception - see MAIN_GENRES' own doc
  // comment). Purely a row-display filter: it doesn't touch genresForArtists
  // or genreTotals' own point totals, so a Rock total still includes every
  // Metal/Punk/etc. track underneath it exactly as before - this only
  // decides which already-computed rows get rendered.
  const [hideSubgenres, setHideSubgenres] = usePersistedState(
    `top25tracker:hideSubgenres:${person}`,
    false
  );

  // includeDuplicates/startMonth/endMonth plus the now-shared
  // genreFilter/maxRank/weightByRank are all meaningful for genres and
  // years/decades too - only the artist-identity options (unite/producers/
  // duos) don't apply there, same as the old standalone GenreLeaderboard.
  // maxRank of 25 (the default/full top 25) is passed through as undefined,
  // same "no filter" convention genreFilter uses when left unset.
  const genreOptions: StatsOptions = useMemo(
    () => ({
      includeDuplicates: scoringOptions.includeDuplicates,
      useSongGenres: scoringOptions.useSongGenres,
      ...rangeOptions,
      genreFilter: selectedGenres,
      genreExcludeFilter: excludedGenres,
      maxRank: maxRank === 25 ? undefined : maxRank,
      yearFilter: selectedYears,
      decadeFilter: selectedDecades,
      artistFilter: selectedArtists,
      weightByRank,
      weightByLength,
    }),
    [
      scoringOptions.includeDuplicates,
      scoringOptions.useSongGenres,
      rangeOptions,
      selectedGenres,
      excludedGenres,
      maxRank,
      selectedYears,
      selectedDecades,
      selectedArtists,
      weightByRank,
      weightByLength,
    ]
  );

  // Combined options for the leaderboard list itself and the StatsRow tiles
  // above it (artists mode only - StatsRow has no genre/era equivalent), so
  // "Top artist"/"Unique artists"/etc. always match the currently selected
  // range + genre + rank + year/decade/artist filter, never a stale all-time
  // figure independent of what's visibly displayed below.
  const combinedOptions: StatsOptions = useMemo(
    () => ({
      ...scoringOptions,
      ...rangeOptions,
      genreFilter: selectedGenres,
      genreExcludeFilter: excludedGenres,
      maxRank: maxRank === 25 ? undefined : maxRank,
      yearFilter: selectedYears,
      decadeFilter: selectedDecades,
      artistFilter: selectedArtists,
      weightByRank,
      weightByLength,
    }),
    [
      scoringOptions,
      rangeOptions,
      selectedGenres,
      excludedGenres,
      maxRank,
      selectedYears,
      selectedDecades,
      selectedArtists,
      weightByRank,
      weightByLength,
    ]
  );

  // Option lists for the new Year/Decade/Artist filter pickers - derived
  // from the person's tracks under every filter EXCEPT year/decade/artist
  // themselves (so toggling one of these three doesn't hide the others' own
  // candidate options), same "derive from the already-narrowed set" pattern
  // AllSongs.tsx uses for its own identical pickers.
  const filterPickerTracks = useMemo(
    () =>
      allTracks(dataset, person, {
        ...scoringOptions,
        ...rangeOptions,
        genreFilter: selectedGenres,
        genreExcludeFilter: excludedGenres,
        maxRank: maxRank === 25 ? undefined : maxRank,
      }),
    [dataset, person, scoringOptions, rangeOptions, selectedGenres, excludedGenres, maxRank]
  );
  const artistFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of filterPickerTracks) {
      for (const a of t.creditedArtists) counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [filterPickerTracks]);
  const yearBuckets = useMemo(() => {
    const set = new Set(filterPickerTracks.map((t) => yearBucketForTrack(t.releaseDate)));
    return Array.from(set).sort((a, b) => {
      if (a === "Unknown") return 1;
      if (b === "Unknown") return -1;
      return Number(a) - Number(b);
    });
  }, [filterPickerTracks]);
  const decadeBuckets = useMemo(() => {
    const set = new Set(filterPickerTracks.map((t) => decadeBucketForTrack(t.releaseDate)));
    return Array.from(set).sort((a, b) => {
      if (a === "Unknown") return 1;
      if (b === "Unknown") return -1;
      return Number(a.replace("s", "")) - Number(b.replace("s", ""));
    });
  }, [filterPickerTracks]);

  const artistRows = useMemo(() => {
    const rows = artistTotals(dataset, person, combinedOptions);
    return isProducerMode ? rows.filter((r) => isProducerCredit(r.artist)) : rows;
  }, [dataset, person, combinedOptions, isProducerMode]);
  const genreRows = useMemo(
    () => genreTotals(dataset, person, genreOptions),
    [dataset, person, genreOptions]
  );
  const eraRows = useMemo(
    () => eraTotals(dataset, eraGranularity, person, genreOptions),
    [dataset, eraGranularity, person, genreOptions]
  );
  const durationRows = useMemo(
    () => durationTotals(dataset, person, genreOptions),
    [dataset, person, genreOptions]
  );
  const albumRows = useMemo(
    () => albumTotals(dataset, person, genreOptions),
    [dataset, person, genreOptions]
  );
  const totals: Array<{ name: string; total: number; count: number }> = isAlbumMode
    ? albumRows.map((r) => ({ name: r.album, total: r.total, count: r.count }))
    : isDurationMode
    ? durationRows.map((r) => ({ name: r.bucket, total: r.total, count: r.count }))
    : isEraMode
      ? eraRows.map((r) => ({ name: r.era, total: r.total, count: r.count }))
      : isGenreMode
        ? genreRows
            .filter((r) => !hideSubgenres || MAIN_GENRES.has(r.genre))
            .map((r) => ({ name: r.genre, total: r.total, count: r.count }))
        : artistRows.map((r) => ({ name: r.artist, total: r.total, count: r.count }));

  // Up to 8 case-insensitive name matches, in the SAME order `totals`
  // already has them (current rank order) - this is an autocomplete
  // dropdown for jumping to a row, not a ranked search result list of its
  // own, so there's no separate relevance sort to invent.
  const SUGGESTION_LIMIT = 8;
  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const matches: typeof totals = [];
    for (const t of totals) {
      if (t.name.toLowerCase().includes(q)) {
        matches.push(t);
        if (matches.length >= SUGGESTION_LIMIT) break;
      }
    }
    return matches;
  }, [totals, query]);

  // Color must follow the ARTIST/GENRE/ERA, never its current rank in this
  // filtered view - so the color map is built from a STABLE ordering
  // (all-time totals for this person, under the identity toggles only -
  // never range/genre/rank/weight, which all reshuffle order without
  // changing who the artist is) rather than from `totals` itself. Without
  // this, swapping the range or turning on "weight by placement" would
  // reshuffle bar colors right along with the rows, which defeats the point
  // of color-coding by entity.
  const stableArtistOrder = useMemo(() => {
    const names = artistTotals(dataset, person, scoringOptions).map((t) => t.artist);
    return isProducerMode ? names.filter(isProducerCredit) : names;
  }, [dataset, person, scoringOptions, isProducerMode]);
  const stableGenreOrder = useMemo(
    () =>
      genreTotals(dataset, person, {
        includeDuplicates: scoringOptions.includeDuplicates,
        useSongGenres: scoringOptions.useSongGenres,
      }).map((t) => t.genre),
    [dataset, person, scoringOptions.includeDuplicates, scoringOptions.useSongGenres]
  );
  const stableEraOrder = useMemo(
    () =>
      eraTotals(dataset, eraGranularity, person, {
        includeDuplicates: scoringOptions.includeDuplicates,
      }).map((t) => t.era),
    [dataset, eraGranularity, person, scoringOptions.includeDuplicates]
  );
  // Duration's own bucket order is already fixed/stable (DURATION_BUCKETS,
  // never reshuffled by range/rank/weight filters the way artist/genre/era
  // totals can be) - still routed through the same buildArtistColorMap call
  // as every other mode rather than special-cased, so a bucket's color is
  // assigned the same way any other stable-ordered entity's is.
  const stableDurationOrder = useMemo(
    () =>
      durationTotals(dataset, person, { includeDuplicates: scoringOptions.includeDuplicates }).map(
        (t) => t.bucket
      ),
    [dataset, person, scoringOptions.includeDuplicates]
  );
  const stableAlbumOrder = useMemo(
    () =>
      albumTotals(dataset, person, { includeDuplicates: scoringOptions.includeDuplicates }).map(
        (t) => t.album
      ),
    [dataset, person, scoringOptions.includeDuplicates]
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
  // instead (shortest to longest, see durationTotals' own doc comment), so
  // its first row is rarely the largest. Taking the actual max over every
  // row (instead of assuming row 0 is it) keeps bar widths correct in every
  // mode, Duration included - relying on `totals[0]` there was a real bug:
  // bars for a bucket bigger than "Under 1 min" clipped at/overflowed 100%.
  const max = totals.reduce((m, t) => Math.max(m, t.total), 1);
  // No pagination in genre/era/duration mode - only a handful of buckets
  // total (~19 genres, or however many distinct release years/decades/
  // duration buckets appear in someone's history). Albums mode paginates
  // alongside artists (isPaginatedMode) since album counts run into the
  // hundreds, the same scale pagination was built for.
  const visible = isPaginatedMode ? totals.slice(0, limit) : totals;

  // Changing the range, scoring options, genre filter, rank filter, or mode
  // changes which rows qualify/exist at all - start back at the top rather
  // than keep a "show more" depth from a different filtered view. The
  // search query is deliberately NOT in this list - it's a jump-to lookup,
  // not a filter, so typing in it must never reset how far "Show more" has
  // already paged.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(
    () => setLimit(PAGE_SIZE),
    [
      mode,
      person,
      scoringOptions,
      rangeOptions,
      selectedGenres,
      maxRank,
      selectedYears,
      selectedDecades,
      selectedArtists,
      weightByRank,
      weightByLength,
    ]
  );

  // If the range/mode changes and the expanded row drops out entirely, close
  // the panel rather than show an empty "songs" list for it.
  const isExpandedStillPresent = useMemo(
    () => expanded !== null && totals.some((t) => t.name === expanded),
    [expanded, totals]
  );
  const activeExpanded = isExpandedStillPresent ? expanded : null;

  const expandedTracks = useMemo(() => {
    if (!activeExpanded) return [];
    const tracks = isAlbumMode
      ? tracksForAlbum(dataset, activeExpanded, person, genreOptions)
      : isDurationMode
      ? tracksForDuration(dataset, activeExpanded, person, genreOptions)
      : isEraMode
      ? tracksForEra(dataset, eraGranularity, activeExpanded, person, genreOptions)
      : isGenreMode
        ? tracksForGenre(dataset, activeExpanded, person, genreOptions)
        : // The same options as the row's own total, so the list is exactly
          // the songs behind that number.
          tracksForArtist(dataset, activeExpanded, person, combinedOptions);
    return [...tracks].sort((a, b) => {
      let cmp: number;
      switch (sortKey) {
        case "date":
          // firstMonth (only present when includeDuplicates: false
          // collapsed a repeat onto its best-ranked occurrence) is the
          // song's TRUE earliest add date - a.month/b.month here is the
          // best OCCURRENCE's month, which can be a later re-add. "Date"
          // should sort/display by when it was first ever added, same
          // info the Date column itself now shows.
          cmp = (a.firstMonth ?? a.month).localeCompare(b.firstMonth ?? b.month);
          break;
        case "rank":
          cmp = a.rank - b.rank;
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
          // Missing release dates sort last regardless of direction - "no
          // date" isn't meaningfully earlier or later than a real one.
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
        // Missing values already sorted last above - don't let a "desc"
        // click flip them back to the top.
        const aMissing = sortKey === "releaseDate" ? a.releaseDate === null : a.durationMs === null;
        const bMissing = sortKey === "releaseDate" ? b.releaseDate === null : b.durationMs === null;
        if (aMissing || bMissing) return cmp;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [
    dataset,
    activeExpanded,
    person,
    isAlbumMode,
    isDurationMode,
    isEraMode,
    eraGranularity,
    isGenreMode,
    genreOptions,
    combinedOptions,
    sortKey,
    sortDir,
  ]);

  function toggle(name: string) {
    setExpanded((prev) => (prev === name ? null : name));
  }

  // Picking a suggestion from the jump-to dropdown: scrolls the unfiltered
  // leaderboard to that row's existing position and briefly flashes it -
  // deliberately does NOT open its song-list panel (confirmed with the
  // project owner: scroll + highlight only, same as a browser's "find in
  // page" landing on a match, not the same as clicking the row yourself).
  // If the row sits beyond the current "Show more" page (paginated modes
  // only - genre/era/duration modes show every row already), `limit` is
  // raised just enough to reveal it first.
  function jumpTo(name: string) {
    setQuery("");
    setSuggestionsOpen(false);
    if (isPaginatedMode) {
      const index = totals.findIndex((t) => t.name === name);
      if (index >= 0 && index >= limit) {
        // Round up to the next PAGE_SIZE boundary so this still lines up
        // with where a manual "Show more" click would have landed.
        setLimit(Math.ceil((index + 1) / PAGE_SIZE) * PAGE_SIZE);
      }
    }
    // Deferred to the next frame so a just-raised `limit` has re-rendered
    // the row into existence before this looks it up in rowRefs.
    requestAnimationFrame(() => {
      const el = rowRefs.current.get(name);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlighted(name);
      setTimeout(() => setHighlighted((prev) => (prev === name ? null : prev)), 1600);
    });
  }

  function handleSort(key: SongSortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      // Date/rank/releaseDate/duration read most naturally starting from
      // newest/best/longest; title/album/artists read most naturally
      // starting A-first.
      setSortDir(
        key === "date" || key === "rank" || key === "releaseDate" || key === "duration"
          ? "desc"
          : "asc"
      );
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setExpanded(null);
  }

  const weightSuffix = weightByRank
    ? " · weighted by placement"
    : weightByLength
      ? " · weighted by length"
      : "";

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
              : isProducerMode
                ? "producer"
                : "artist";

  // Every row is a producer in producers mode, so the tag would say nothing.
  function rowLabel(name: string) {
    return isProducerMode ? producerName(name) : <ArtistName name={name} />;
  }

  return (
    <div className={styles.wrap}>
      {isArtistMode && <StatsRow dataset={dataset} person={person} options={combinedOptions} />}

      <div className={styles.headRow}>
        <div>
          <h2 className={styles.heading}>{isDurationMode ? "Songs per duration" : `Songs per ${noun}`}</h2>
          <p className={styles.sub}>
            {isAlbumMode ? (
              <>
                {totals.length} albums &middot;
                {scoringOptions.includeDuplicates === false && " repeat songs counted once"}
                {maxRank !== 25 && ` · only counting #1-${maxRank} each month`}
                {weightSuffix} &middot; click an album to see its
                songs
                {albumRows.some((r) => r.album === "Unknown") &&
                  " · \"Unknown\" is songs with no catalogued album"}
              </>
            ) : isDurationMode ? (
              <>
                {scoringOptions.includeDuplicates === false && " · repeat songs counted once"}
                {maxRank !== 25 && ` · only counting #1-${maxRank} each month`}
                {weightSuffix} &middot; click a bucket to see its
                songs
                {durationRows.some((r) => r.bucket === "Unknown") &&
                  " · \"Unknown\" is songs with no catalogued duration"}
              </>
            ) : isEraMode ? (
              <>
                {scoringOptions.includeDuplicates === false && " · repeat songs counted once"}
                {maxRank !== 25 && ` · only counting #1-${maxRank} each month`}
                {weightSuffix} &middot; click a {noun} to see its
                songs
                {eraRows.some((r) => r.era === "Unknown") &&
                  " · \"Unknown\" is songs with no catalogued release date"}
              </>
            ) : isGenreMode ? (
              <>
                {scoringOptions.includeDuplicates === false && " · repeat songs counted once"}
                {maxRank !== 25 && ` · only counting #1-${maxRank} each month`}
                {weightSuffix} &middot; click a genre to see its
                songs
              </>
            ) : isProducerMode ? (
              <>
                {totals.length} producers &middot; only looked up for hip-hop songs
                {scoringOptions.includeDuplicates === false && " · repeat songs counted once"}
                {maxRank !== 25 && ` · only counting #1-${maxRank} each month`}
                {weightSuffix} &middot; click a producer to see their
                songs
              </>
            ) : (
              <>
                {artistCountLabel(totals.map((row) => row.name))} &middot; counts include feature credits and group/member
                attribution{scoringOptions.includeDuplicates === false &&
                  " · repeat songs counted once"}
                {maxRank !== 25 && ` · only counting #1-${maxRank} each month`}
                {weightSuffix} &middot; click an artist to see their
                songs
              </>
            )}
          </p>
        </div>
        <ModeSwitch
          value={mode}
          options={[
            { value: "artists", label: "Artists" },
            { value: "producers", label: "Producers" },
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

      <RangePicker
        months={availableMonths}
        startIndex={startIndex}
        endIndex={endIndex}
        lastIndex={lastIndex}
        availableYears={availableYears}
        onSliderChange={handleSliderChange}
        onPreset={applyPreset}
        onYear={applyYear}
      />

      <div className={styles.filterRow}>
        <RankFilter value={maxRank} onChange={setMaxRank} />
        <ToggleCheckbox
          checked={weightByRank}
          onChange={setWeightByRank}
          label="Weight by placement (#1 worth more than #25)"
        />
        <ToggleCheckbox
          checked={weightByLength}
          onChange={setWeightByLength}
          label="Weight by length (total listening time)"
        />
      </div>

      {isGenreMode && (
        <div className={styles.filterRow}>
          <ToggleCheckbox
            checked={hideSubgenres}
            onChange={setHideSubgenres}
            label="Hide subgenres (main genres only)"
          />
        </div>
      )}

      {mode === "decades" && (
        <div className={styles.filterRow}>
          <ToggleCheckbox
            checked={showHalfDecades}
            onChange={(value) => {
              setShowHalfDecades(value);
              // A decade row expanded before the switch (e.g. "1990s") no
              // longer matches any bucket name under the new granularity -
              // same reset switchMode already does when the MODE itself
              // changes, applied here since this toggle changes the bucket
              // name space without changing mode.
              setExpanded(null);
            }}
            label="Split decades in half (e.g. 1990-1994 / 1995-1999)"
          />
        </div>
      )}

      <GenreFilter
        selected={selectedGenres}
        excluded={excludedGenres}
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

      <div className={styles.jumpSearch}>
        <input
          type="text"
          className={styles.search}
          placeholder={`Jump to ${noun === "artist" || noun === "album" ? "an" : "a"} ${noun}...`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSuggestionsOpen(true);
          }}
          onFocus={() => setSuggestionsOpen(true)}
          onBlur={() => {
            // Defer so a suggestion's own onMouseDown (jumpTo) still fires
            // before the dropdown unmounts - a plain onBlur-triggered close
            // would otherwise beat the click.
            setTimeout(() => setSuggestionsOpen(false), 120);
          }}
        />
        {suggestionsOpen && suggestions.length > 0 && (
          <ul className={styles.suggestions}>
            {suggestions.map((s) => (
              <li key={s.name}>
                <button
                  type="button"
                  className={styles.suggestion}
                  onMouseDown={(e) => {
                    // mousedown (not click) fires before the input's onBlur
                    // closes the dropdown.
                    e.preventDefault();
                    jumpTo(s.name);
                  }}
                >
                  {rowLabel(s.name)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ol className={styles.list}>
        {visible.map((row, index) => {
          const pct = (row.total / max) * 100;
          const color = colorMap.get(row.name) ?? "var(--text-muted)";
          const isOpen = activeExpanded === row.name;
          return (
            <li
              key={row.name}
              ref={(el) => {
                if (el) rowRefs.current.set(row.name, el);
                else rowRefs.current.delete(row.name);
              }}
              className={
                highlighted === row.name ? `${styles.item} ${styles.itemHighlighted}` : styles.item
              }
            >
              <button
                type="button"
                className={styles.row}
                onClick={() => toggle(row.name)}
                aria-expanded={isOpen}
              >
                <span className={styles.rank}>{index + 1}</span>
                <span
                  className={styles.name}
                  title={isProducerMode ? producerName(row.name) : row.name}
                >
                  {rowLabel(row.name)}
                </span>
                <div className={styles.barTrack}>
                  <motion.div
                    className={styles.bar}
                    style={{ background: color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.5, ease: "easeOut", delay: index * 0.015 }}
                  />
                </div>
                <span className={styles.value}>
                  {weightByRank
                    ? `${Math.round(row.total)}pts (${row.count})`
                    : weightByLength
                      ? `${formatTotalDuration(row.total)} (${row.count})`
                      : row.total}
                </span>
                <span className={styles.chevron} data-open={isOpen} aria-hidden="true">
                  ▾
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    className={styles.panelWrap}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: "easeOut" }}
                  >
                    <div className={styles.songTableScroll}>
                      <div className={styles.songHeaderRow}>
                        <span aria-hidden="true" />
                        {SONG_SORT_COLUMNS.map((col) => (
                          <button
                            key={col.key}
                            type="button"
                            className={styles.songHeaderButton}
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
                      <ul className={styles.songList}>
                        {expandedTracks.map((track, i) => (
                          <li key={`${track.month}-${track.rank}-${i}`} className={styles.songRow}>
                            <PlayableArt song={track} className={styles.songArt} />
                            <span className={styles.songMonth}>
                              {formatMonthShort(track.firstMonth ?? track.month)}
                            </span>
                            <span className={styles.songRank}>#{track.rank}</span>
                            <span className={styles.songTitle} title={track.title}>
                              {track.title}
                            </span>
                            <span className={styles.songAlbum} title={track.album}>
                              {track.album}
                            </span>
                            <span className={styles.songArtists} title={track.creditedArtists.join(", ")}>
                              {track.creditedArtists.join(", ")}
                            </span>
                            <span className={styles.songReleaseDate}>
                              {formatReleaseDate(track.releaseDate) ?? "—"}
                            </span>
                            <span className={styles.songDuration}>
                              {formatDuration(track.durationMs) ?? "—"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ol>

      {isPaginatedMode && limit < totals.length && (
        <button type="button" className={styles.more} onClick={() => setLimit((n) => n + PAGE_SIZE)}>
          Show more ({totals.length - limit} remaining)
        </button>
      )}
    </div>
  );
}
