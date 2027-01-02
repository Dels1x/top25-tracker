# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project concept

A fun stats/visualization site for a recurring game played by the user and two friends: each month,
each person picks their top 25 favorite songs of that month, ranked 1 (best) to 25 (least, but still a
favorite). The site will turn the accumulated monthly lists into stats and charts — e.g. songs per
artist, a timeline of tracks added per artist per month (with per-artist show/hide toggles), and
possibly a "replay" animation of tracks being added over time.

## Commands

All commands run from `app/`:

- `npm run dev` — start the Vite dev server (auto-runs `build:data`+`build:api` first via the `predev`
  hook).
- `npm run build` — type-check + production build (auto-runs `build:data`+`build:api` first via
  `prebuild`).
- `npm run build:data` — regenerate `src/data/data.json` from the CSVs under `top25/csv/`. Run this
  manually any time you edit/add a CSV and want fresh data without a full dev-server restart.
- `npm run build:api` — regenerate the static JSON files under `public/api/` from `src/data/data.json`
  (run `build:data` first, or just use `npm run dev`/`npm run build`, which already chain both).
- `npm run fetch:producers` — look up producers on Genius for newly added hip-hop songs (see
  `fetchProducers.ts` below).
- `npm run lint` — oxlint.
- `npm run preview` — serve the production build locally.

There is no test runner configured yet.

## Architecture

- **`app/scripts/buildData.ts`** — the entire data pipeline. Reads every `top25/csv/<person>/*.csv`,
  parses the Spotify/Exportify schema with Papa Parse, splits `Artist Name(s)` on `;`, applies group
  attribution, and writes the normalized result to `app/src/data/data.json`. This file is
  **gitignored and regenerated on every dev/build** (see `predev`/`prebuild` in `package.json`) — the
  CSVs are the single source of truth, never hand-edit `data.json`.
- **`app/scripts/buildApi.ts`** — emits a small, fixed set of static JSON files under `public/api/`
  (`data.json` - a straight copy of `src/data/data.json` at a stable public URL;
  `leaderboard/<person>.json` - one per person, `artistTotals` under the site's own default options
  (repeat songs deduped to best occurrence, linked artists merged, band members off, no genre/rank
  filter, no weighting -
  matches what a fresh visitor's Leaderboard tab shows); `index.json`/`index.html` - a manifest listing
  `people` and every endpoint's path/description/parameters/response shape, as both machine-readable
  JSON and a plain human-readable page - the SAME `ENDPOINTS` array in `buildApi.ts` backs both, so
  they can't drift apart from each other), reached at `dist/api/...` once built. **No endpoint takes
  query parameters** - every one here is a pre-generated static file, not computed per request, so
  there's no `?start=`/`?end=`/`?person=`/genre-filter support (a static file can't react to a query
  string) - `ENDPOINTS`' `parameters: []` on both current entries is deliberate, not an oversight, and
  the docs page says so explicitly rather than implying support that doesn't exist. Adding real
  parameter support would need an actual serverless/edge function evaluating a request at fetch time -
  a genuine architecture change for this otherwise fully static project (its first piece of
  server-side code) - and was explicitly deferred (no concrete deploy target to build it for yet),
  not attempted here. This exists because the site itself is a
  plain client-rendered React SPA with nothing server-rendered - anything that can't execute JS
  (a crawler, an LLM fetching a URL directly) gets an empty shell from the real pages, so these are a
  machine-readable side door to the same data, not a replacement for any UI. **Not a backend/API
  server** - no new runtime, just more static build output served exactly like `data.json`/the JS
  bundle already are by whatever static host serves `dist/` (see the "no backend/API" note on
  `App.tsx` below - that stays true; this is still 100% static files). Deliberately a SMALL set rather
  than a mirror of every `stats.ts` function - `data.json` alone already contains everything needed to
  re-derive any aggregate, so this only adds the one pre-computed convenience (a default-options
  leaderboard) that's tedious to re-derive by hand; extend this file if a specific additional aggregate
  turns out to matter, rather than front-loading every possible endpoint. Reads `data.json` from disk
  (not `import`ed) and calls `artistTotals` from `src/lib/stats.ts` directly - **the one script under
  `scripts/` that imports real `src/lib` code**, which needed `scripts/buildApi.ts` added to
  `tsconfig.app.json`'s `include` (and excluded from `tsconfig.node.json`'s own `scripts/**/*.ts`
  glob) so it type-checks under `src`'s own looser `moduleResolution: bundler` project instead of
  `tsconfig.node.json`'s stricter `nodenext` one (which otherwise requires explicit `.js` extensions on
  every relative import inside `stats.ts`, since `buildData.ts`/`artistAttribution.ts`/
  `releaseDateCorrections.ts` never import from `src/lib` and so never hit this) - also needed `"node"`
  added to `tsconfig.app.json`'s `types` for `node:fs`/`node:path`/`node:url`. `public/api/` is
  gitignored (regenerated by `build:api`, same "never hand-edit, source of truth is elsewhere"
  discipline as `data.json` itself) and wired into `predev`/`prebuild` right after `build:data`, since
  it reads that file's output and must stay in sync with it. **`public/llms.txt`** is a separate,
  hand-written (not generated) pointer file at the public root describing the site and linking to
  `/api/index.html`/`/api/index.json`, for the handful of crawlers/LLMs that check that convention
  before trying to parse a page at all.
- **`app/scripts/artistAttribution.ts`** — the hand-maintained `SPOTIFY_MISSPELLINGS`,
  `ARTIST_ALIASES`, `JOINT_CREDITS` (one combined credit like "Boldy James & Rome Streetz" -> the separate artists),
  and `GROUP_MEMBERS` lookup tables, all applied at BUILD TIME (the first three baked into both
  `creditedArtists` and `scoringArtists` in data.json, group expansion into `scoringArtists` only) because they're certainties, not judgment calls. Add new cases here
  as they show up in someone's top 25. Resolution order matters: joint credits split first, then misspellings are corrected, then
  aliases, then group expansion — so a group whose listed members are themselves aliased or
  misspelled still collapses to the right canonical person. See the scoring rules below for what each
  table is for and the current entries.
- **`app/src/lib/relatedProjects.ts`** — two OPT-IN tables applied at RUNTIME (not baked into
  data.json): `LINKED_ARTISTS` behind "Show linked artists" (merges a person's projects into one
  name) and `BAND_MEMBERS` behind "Show band members" (adds a band's key member alongside the band) -
  see the scoring rules below.
- **`app/src/lib/producers.ts`** — `KNOWN_PRODUCERS` (people who only produce) and the "<name> (producer)" names that
  producer credits count under; see the "Show producers" scoring rule below.
  The Leaderboard's "Producers" mode (next to "Artists") shows only those rows, whatever the checkbox says. Replay
  always shows producers: `songCredits` splits each card into an artist line and a "Produced by" line, so someone in
  `KNOWN_PRODUCERS` moves off the artist line unless nobody else is credited. Its "Copy top 25" text keeps the plain
  credits.
- **`app/scripts/fetchProducers.ts`** (`npm run fetch:producers`) — looks up the producers of every hip-hop song on the
  Genius API and saves them, as Genius spells them, in `top25/producers.json`. Run it by hand after adding lists: it
  skips songs it already has, and `-- --retry-unmatched` tries the missed ones again. Needs `GENIUS_TOKEN` in
  `app/.env.local` (gitignored). `geniusMatch.ts` picks the right page (title plus one of our artists) and leaves a song
  unmatched rather than guess; its tables cover artists and titles Genius names differently. A missing or wrong song can
  be corrected by hand in the JSON (with a `source` link when it isn't from Genius; those are never looked up again). `producerCredits.ts` turns the file into `Track.producers` during `build:data`,
  under the same names as the artists. The site itself never contacts Genius.
- **`app/src/data/types.ts`** — shared shape (`Dataset` / `MonthlyList` / `Track`) for the JSON produced
  by the build script and consumed by the frontend. Each `Track` carries both `creditedArtists` (the
  credited names after misspellings, aliases and joint credits are resolved by `canonicalArtists`; what every song list,
  search and artist filter uses, so an artist has one name everywhere) and `scoringArtists` (after group expansion) — stats/charts should
  always aggregate on `scoringArtists`. `Dataset.groupNames` carries the `GROUP_MEMBERS` keys through
  to the frontend (see the "show duos" toggle below) — it's how the frontend learns which names are
  groups without duplicating that build-time table in `src/lib/`.
- **`app/src/lib/stats.ts`** — pure aggregation functions (artist totals, per-month counts, cumulative
  time series) over a `Dataset`. UI components call these rather than recomputing aggregates inline.
  `StatsOptions.startMonth`/`endMonth` ("YYYY-MM", inclusive) restrict to a date range *before* dedup
  and before any totals/series are computed — so Timeline's range picker makes cumulative counts
  **restart from zero at the range start**, not just crop the x-axis of an otherwise all-time running
  total. Keep it that way; it's what "songs since January 2025" is supposed to mean here.
  `sharedSongs` is the one function here that isn't scoped to a single person - it looks across ALL
  of `dataset.lists` and finds songs that have appeared (at any rank, in any month) in literally every
  person's top 25, matched via the same `trackKey` used for duplicate detection (so re-release title
  variants still count as the same song across people, not just within one person's history). Each
  `SharedSong` carries the track's `album` and `scoringArtists` alongside `creditedArtists`/`title` -
  not shown directly in the Shared song list UI (which still displays `creditedArtists`, groups
  not expanded, like every other song list in the app) but used by `sharedSongArtistTotals`/
  `sharedSongsForArtist` to power the artist leaderboard at the top of the Shared tab: which artists
  show up on the most of the shared songs, counted by `scoringArtists` (so a shared Armand Hammer
  song credits billy woods and E L U C I D individually too, same as the regular per-person
  Leaderboard) and once per artist per song, not multiplied by how many people's lists it appeared in
  (a shared song is one song, already guaranteed to be in everyone's list by definition).
  `sharedSongArtistTotals` also takes `StatsOptions.genreFilter` and applies it the same per-artist way
  `allTracks` does (drop a scoringArtist from a shared song if none of THEIR OWN genres are selected,
  not the whole song) - so it inherits the same "an artist with any selected subgenre still shows even
  if its plain parent genre is unchecked" behavior the regular Leaderboard already has; this is
  expected, not a bug, and was verified to match Leaderboard's own behavior under the same filter
  before relying on it.
  `sharedSongs` also resolves each `SharedSong`'s `scoringArtists` the same way `allTracks` does -
  honoring `showLinkedArtists`/`showBandMembers`/`showProducers`/`showDuos` from `StatsOptions` - so
  the Shared tab's "Show linked artists"/"Show band members"/"Show producers"/"Show duos" checkboxes (same `scoringOptions` object
  `App.tsx` builds for every other view) change who gets credit on a shared song exactly like they
  change the regular per-person Leaderboard: toggling "Show duos" on adds a group's own name (e.g.
  "Armand Hammer") back onto a shared song's `scoringArtists` alongside its already-expanded members,
  and toggling "Show producers" on adds the song's producers, as "<name> (producer)", to the same
  song. This only affects WHO gets counted, never WHICH songs qualify as "shared" - that membership
  test is still keyed by the raw `trackKey` (title + credited artists) and was verified
  unchanged (identical song count and `trackKey` set) across every toggle combination before relying
  on it. `includeDuplicates` has no effect here either way - each shared song already appears exactly
  once in the output regardless of how many months/people it shows up across, so there's nothing for
  that toggle to dedupe.
  `cumulativeArtistSeriesByPerson`/`personArtistSummaries` power the Compare view's "artists" mode
  (see below) - like `sharedSongs`, these aren't scoped to one person; they take an explicit `people`
  list and a selected artist *set* (e.g. a group's members) and sum counts across that whole set per
  person, per month - one cumulative line per PERSON, not per artist, since the point of Compare is
  "who got into this artist earlier / more", not re-showing Timeline's per-artist breakdown one person
  at a time. `cumulativeGenreSeriesByPerson`/`personGenreSummaries` are the exact same shape for
  Compare's "genres" mode, built on `genreBucketsForTrack` instead of a scoringArtists match - a track
  counts once per selected genre bucket it falls in (same "counts toward everything it touches" rule
  `genreTotals` already uses), so selecting both a subgenre and its auto-rolled-up parent (e.g.
  "Hip-Hop" + "Jazz Rap") double-counts a track that's in both buckets, same as summing two overlapping
  `genreTotals` rows by hand would - this is expected, not a bug to dedupe.
  `genreTotals`/`genreMonthCounts`/`tracksForGenre`/`cumulativeGenreSeries` mirror the artist-scoped
  functions but bucket by genre instead (see `artistGenres.ts`) - they only honor
  `includeDuplicates`/`startMonth`/`endMonth` from `StatsOptions`; the artist-identity options
  (`showLinkedArtists`/`showProducers`/`showDuos`) don't apply to genres and the genre UI components
  don't pass them through. Genre classification runs on each track's (already attribution-resolved)
  `scoringArtists`, not on raw `creditedArtists` - so a bare group credit still classifies correctly via
  the group's own `ARTIST_GENRES` entry even before member-expansion is considered.
- **`app/src/lib/artistGenres.ts`** — classifies genre by ARTIST, not by Spotify's per-track genre
  tags (an earlier version, `genreParents.ts`, did the latter and was replaced - see below for why).
  `ARTIST_GENRES` is a hand-maintained `artist name -> Genre[]` map (keyed by canonical
  `scoringArtists` spelling), built by going through the real artist list ordered by song count (most
  first) and classifying everyone confidently recognized; an artist not in the map contributes nothing
  and a track with no recognized artist falls back to `UNTAGGED_GENRE`, rather than guessing. An artist
  can genuinely have more than one genre (Phil Elverum -> Folk AND Rock across his two projects;
  Deftones -> Metal AND Shoegaze) - not a mistake to "clean up". `GENRES` includes both major genres
  and subgenres (regional/style hip-hop - East Coast, West Coast, Southern, Abstract, Experimental,
  Jazz Rap, Conscious, Gangsta Rap, Coke Rap, Chipmunk Soul; rock/other - Art Rock, Alternative Rock,
  Grunge, Emo, Neo-Psychedelia; pop/electronic - Noise Pop, Dream Pop, Glitch Pop, Indietronica;
  Shoegaze, Slowcore, Post-Rock, Trip Hop, Ambient) - and, as of the "Punk" addition, a subgenre can
  itself have its own subgenres (Rock > Punk > {Pop Punk, Post-Punk}) rather than every subgenre
  necessarily sitting one level below a major genre; see `GENRE_HIERARCHY`'s own doc comment and the
  `GenreFilter`/`useGenreFilter` entry below for how this nests arbitrarily deep, not just two levels.
  **The "Jazz" major genre is reserved for actual jazz musicians only** (Robert Glasper, Miles Davis,
  Thundercat, etc.) - a hip-hop artist whose sound samples/evokes jazz (Madlib, Nujabes, A Tribe
  Called Quest, Logic, Blu & Exile, McKinley Dixon, Saba, ...) gets the "Jazz Rap" SUBGENRE instead,
  which rolls up to "Hip-Hop" only, never to "Jazz" (this is about `ARTIST_GENRES`; a single song in `songGenres.ts` can have a jazz genre if it genuinely sounds like one, e.g. Uyama Hiroto's "Yin And Yang") - don't blur this line, it was deliberately drawn
  this way so the Jazz bucket stays reliable (same reasoning as dropping Spotify's noisy "jazz rap"
  tag earlier). Similarly, "Abstract Hip-Hop" and "Experimental Hip-Hop" are related but distinct -
  an artist can have one, the other, or both (Danny Brown has both; JPEGMAFIA and redveil are
  Experimental only, not Abstract; Saba/Isaiah Rashad/Vince Staples are Jazz Rap, not Abstract) - check
  with the user before assuming which one(s) apply to a given artist, the line between them is a
  judgment call they've been actively refining.
  **`PARENT_GENRE` auto-expands every subgenre to its parent major genre(s) inside `genresForArtists`**
  (e.g. "Abstract Hip-Hop" -> also "Hip-Hop"; "Dream Pop" -> also "Pop"; "Shoegaze"/"Post-Rock"/"Art
  Rock"/etc. -> also "Rock") - this means an `ARTIST_GENRES` entry should list ONLY the most specific
  genre(s) that apply and must NEVER also list the parent by hand (billy woods is
  `["Abstract Hip-Hop", "East Coast Hip-Hop"]`, not `[..., "Hip-Hop"]` too - "Hip-Hop" is added
  automatically). If you add a new subgenre to `GENRES`, add its parent(s) to `PARENT_GENRE` in the
  same change, or it'll silently fail to roll up. Maintenance: add new artists highest-song-count-first
  (check actual counts via `scoringArtists` frequency in `data.json`, don't guess the ordering); if an
  artist isn't confidently recognized, leave them unmapped and ask, rather than guess.
  **A genre CAN legitimately have more than one parent in `PARENT_GENRE`** (e.g. "Indietronica" ->
  `["Electronic", "Pop"]`; "Shoegaze" -> `["Alternative Rock", "Indie Rock"]`) and `genresForArtists`
  correctly credits ALL of them transitively - that part was never the issue. What's different is
  `GENRE_HIERARCHY` (the tree the Leaderboard's genre filter UI renders): it files a multi-parent
  genre under its FIRST-listed parent ONLY, not every parent, so it shows up as exactly one checkbox
  in the filter, not two independent ones. An earlier version nested it under every parent, which put
  the SAME genre on screen twice with no indication they were the same thing - checking one didn't
  check the other, which read as broken rather than merely redundant once someone actually looked for
  it. The parent ORDER in a multi-parent `PARENT_GENRE` entry is therefore a real editorial choice
  (list the more natural/primary parent first), not an arbitrary tiebreak - it decides which branch
  the genre is filed under in the UI, while scoring stays unaffected by that ordering either way.
  **Why artist-based instead of Spotify's own genre tags**: Spotify's per-track tags turned out
  unreliable for this dataset specifically - "jazz rap", "plunderphonics", and "experimental" were
  applied as loose vibe-descriptors for ~any sample-heavy/abstract hip-hop (Freddie Gibbs, The
  Alchemist, Westside Gunn, even a straight drill cypher), not because those tracks have real
  jazz/electronic content (checked directly: 849/116/225 tagged tracks, 97%/87% also tagged hip-hop/rap
  for experimental/plunderphonics). An artist's genre doesn't flicker the way a crowd-sourced per-track
  tag does, and it's something a person who actually knows the artist/scene can just state directly -
  more stable and more accurate for this dataset, at the cost of needing manual upkeep as new artists
  show up (same tradeoff as the other hand-maintained tables in this project). The raw Spotify
  `genres` field is still parsed and stored on `Track.genres` untouched (unused by the Genres
  tabs now, but kept in the data in case it's useful later).
- **`app/src/lib/songGenres.ts`** — hand-maintained per-song genres (`SONG_GENRES`: artist -> title -> entry), for every
  artist on the song and in everyone's lists. An entry is either a full genre list (an array, main genre first), which replaces the artists'
  `ARTIST_GENRES`, or `{ include?, exclude? }`, applied on top of them. Excluding a genre also excludes its subgenres; `include` is applied after `exclude`. Unlisted songs just use their
  artists' genres. Matched by any credited artist (canonical name, as shown in song lists, e.g. "Natural Snow Buildings", never "Laurie Bird") + `normalizeTitle`d title,
  case-insensitive. List only the most specific genres, parents are added. Regional genres (East Coast, West Coast, Southern Hip-Hop) and Singer-Songwriter (no parent genre, so it doesn't count as Folk) belong to the artist (`ARTIST_WIDE_GENRES`, owner's call): list them only in `ARTIST_GENRES`. A full list leaves them out, and `applyEntry` adds those of every artist on the song. Owner's naming rules: never "Sadcore" (it's Slowcore), and "Lo-Fi Indie" is two genres, "Lo-Fi" (top-level) plus the
  fitting indie genre. Pasted Google AI genres can be wrong, so
  review them before adding, but keep its specific genres by adding new ones (owner's call), not by folding them into broader ones; a genre it read on the song's own RYM page outranks a review. RYM's song page gives only one genre (per the owner), so a genre missing there isn't evidence against it; if the song was a single, the single's own RYM page lists several, so check that too. Judge the song, not the artist. Ka and Roc Marciano mostly rap over drumless beats (owner's knowledge), so a "Drumless" guess for them is fine unless the song clearly has drums. Every per-song genre lookup must go through
  `genresForSong`/`directGenresForSong`/`genresOfArtistOnSong`, never `genresForArtists` directly.
  The "Song-specific genres" checkbox (`StatsOptions.useSongGenres`, default on) turns this table off on the main site, so every
  song gets its artists' genres; every genre option object must pass it on. Replay shows only this checkbox. Wrapped and Guess
  the Song always use the table. "Post-Rap" is the owner's own category, not an established genre, so never judge it by RYM: a hip-hop song that is very unconventional and pushes the boundaries of a rap song, including in how it's rapped (references: Armand Hammer "Doves", E L U C I D "She'd Rather Be a Cyborg Than a Goddess", Cities Aviv "Standing by the 260"), not experimental the way JPEGMAFIA is. Scene labels that aren't a sound of their own (Shimokita-kei, Yakousei) become the plain genre (Indie Rock). `build:api` warns about
  entries matching no song.
- **`app/src/lib/colors.ts`** — assigns each artist a fixed categorical color slot by stable rank order
  (see the dataviz skill's "color follows the entity, never its rank" rule) — a toggled-off artist must
  never cause the remaining artists to repaint. `buildArtistColorMap(orderedArtists)` itself just
  zips a name list against color slots in order - it has no opinion on what that list's ordering
  actually IS, so every caller is responsible for passing a STABLE ordering, not whatever's currently
  visible/filtered. This was a real bug until it was fixed: `Leaderboard`/`Timeline`/
  `GenreLeaderboard`/`GenreTimeline`/`Shared` used to build their color map straight from their own
  range/genre/rank/weight-filtered `totals` - so changing the date range, toggling a genre checkbox,
  or turning on "weight by placement" (see `useWeightByRank` below) could reorder that list and
  silently reassign colors out from under artists that never moved, breaking the "can tell an artist
  apart by color" property the whole point of color-coding by entity is for. Fixed by giving each of
  those 5 components a separate `stableOrder` memo - the same kind of all-time totals call
  (`artistTotals`/`genreTotals`/`sharedSongArtistTotals`) but with ONLY the identity-affecting options
  (`scoringOptions`, i.e. linked/producers/duos/includeDuplicates - never `rangeOptions`/`genreFilter`/
  `maxRank`/`weightByRank`) - and feeding `buildArtistColorMap` that instead of the view's own
  (possibly narrower, possibly differently-ordered) `totals`. An all-time, identity-toggles-only list
  is always a superset of any filtered view's artists/genres, so `colorMap.get()` never misses - a
  filter can only ever narrow or reorder who's VISIBLE, never introduce someone who isn't in the
  stable universe to begin with. `Compare` was already fine (keys its map on `dataset.people`
  directly, which is small and static) and didn't need this fix.
- **`app/src/components/`** — `Leaderboard` (songs-per-artist OR songs-per-genre bar list, toggled via
  an Artists/Genres `ModeSwitch` at the top — same visual language Compare's own mode switch
  established — with a `GenreFilter` panel and a `RankFilter` Top 1/3/5/10/25 control in artists mode
  only — both below, see their own entries — and, above the heading, the `StatsRow` tiles: Months
  tracked / Unique artists / Unique songs / Top artist, also artists-mode-only).
  **`Leaderboard` and `Timeline` used to each have a separate genre-scoped twin**
  (`GenreLeaderboard`/`GenreTimeline`, two more standalone tabs) that were nearly identical in shape
  to their artist counterpart - same list/chart layout, same CSS modules, differing only in which
  `stats.ts` functions backed them (`artistTotals`/`tracksForArtist`/`cumulativeArtistSeries` vs
  `genreTotals`/`tracksForGenre`/`cumulativeGenreSeries`) and in which artist-only controls applied.
  Both pairs were merged into one component each, mirroring how `Compare` already merges its own
  artists/genres split into one view instead of two tabs - `GenreLeaderboard.tsx`/`GenreTimeline.tsx`
  are deleted, and the view list shrank from 7 tabs to 5 (`Leaderboard`/`Timeline`/`Replay`/`Shared`/
  `Compare`). `RankFilter`, "weight by placement", and the `GenreFilter` panel are all per-TRACK or
  per-ARTIST filters (`StatsOptions.maxRank`/`weightByRank`/`genreFilter`) that don't care what the
  leaderboard ROWS are grouped by, so as of a later pass they're shown and fully wired in every
  `Leaderboard` mode, including genre mode itself - unchecking "Hip-Hop" there drops hip-hop
  artists' contribution from a mixed-genre track's point total, it does not hide the "Hip-Hop" row
  (the row grouping and the artist-level filter are different axes). Only pagination (only ~19
  genre/subgenre buckets total, see `artistGenres.ts`, vs potentially hundreds of artists) and
  `StatsRow` (no genre equivalent for "Top artist") stay artists-only - exactly matching what the
  old standalone `GenreLeaderboard` showed. `GenreTotal`/`EraTotal` (`stats.ts`) both carry a
  `count` field alongside `total`, mirroring `ArtistTotal.count`, so the leaderboard row's value
  column can show "`N`pts (`count`)" in every mode once "weight by placement" is on, not just
  artists mode. In `Timeline`'s genre mode, every genre is shown
  by default rather than a top-N subset (same as the old `GenreTimeline` default), with its own
  separate persisted "shown" set (`genreTimelineShown:${person}`, untouched from before) so toggling
  visible lines in one mode never bleeds into the other.
  **`Timeline` later gained its own `GenreFilter` panel too** (below its `RangePicker`, same placement
  as `Leaderboard`'s) - it had the mode switch from the start but, unlike `Leaderboard`, had no way to
  filter by genre at the artist level underneath whatever a line is grouped by. Wired into every mode
  there too, same reasoning as `Leaderboard`'s own panel (a per-ARTIST filter, indifferent to the row/
  line grouping) - unchecking "Hip-Hop" drops hip-hop artists from a mixed-genre track's contribution
  to EVERY line's count, including a non-Hip-Hop genre/era line that track also counts toward. Uses its
  OWN persisted key (`useGenreFilter(\`timeline:${person}\`)`), not `Leaderboard`'s bare
  `useGenreFilter(person)` key - despite both being keyed by the same person, they're deliberately
  separate filters, same "each tab's filter is independent" precedent `Shared`'s own `"shared"` key
  established; toggling a genre off in Timeline never silently changes what Leaderboard shows for that
  person, or vice versa. Applied to every options object the chart derives from
  (`artistTotalsList`/`genreOptions`/`cumulativeArtistSeries`'s own call) - a stale series that still
  counted a genre-filtered-out artist's contribution would show lines that don't match what the
  filtered leaderboard/legend imply. The "stable color order" calls deliberately do NOT get
  `genreFilter` passed through, same precedent as every other `stableOrder` in this file (see the
  `colors.ts` entry above) - toggling a genre checkbox must never reshuffle which color a line gets.
  **The 3 artist-identity toggles
  (linked/producers/duos) are NOT hidden in genre mode** in either component - this follows `Compare`'s
  own precedent (see below) of leaving them visible as harmless no-ops rather than something the
  component needs to hide per-mode; `App.tsx`'s old `GENRE_VIEWS` list (which hid them for the two
  standalone genre tabs) is gone entirely along with those tabs. Both components build TWO
  `stableOrder` color bases now (one for artists, one for genres - see the `colors.ts` entry above)
  and pick whichever matches the active mode, so switching modes never reshuffles colors any more
  than switching filters within one mode does. `Timeline` (cumulative line chart with per-artist/
  per-genre toggle legend depending on mode), `Replay` (month-by-month animated reveal), `Shared`
  (songs that have appeared in every person's top 25 at some point — see `sharedSongs` in `stats.ts`;
  unlike every other view this one is NOT scoped to the active person, and (like every view besides
  Leaderboard) has no `StatsRow` either — but it DOES still receive `scoringOptions` and show the
  `includeDuplicates`/`showLinkedArtists`/`showProducers`/`showDuos` checkboxes (`Shared` is not in
  `NO_TOGGLES_VIEWS`, only `Replay` is, since Replay always shows `creditedArtists` and never
  looks at `scoringArtists` at all) — the three identity checkboxes change who gets credit on a shared
  song exactly like they change the regular per-person Leaderboard (see the `sharedSongs` note above);
  `includeDuplicates` is accepted but inert here since a shared song already appears once regardless.
  Opens with an artist leaderboard — `sharedSongArtistTotals`/
  `sharedSongsForArtist` in `stats.ts` — ranking who shows up on the most shared songs, reusing
  `Leaderboard.module.css`'s bar-list row/rank/chevron styling, including the same `PAGE_SIZE = 20` /
  "Show more" button pattern, the same `GenreFilter` panel
  (its own `useGenreFilter("shared")` persistence key, separate from Leaderboard's per-person ones),
  and the same click-a-row-to-expand sortable song list (Date/Song/Album column headers, toggle
  sort direction on repeat click) - all mirroring Leaderboard's UX as closely as the shared-songs
  shape allows. Two differences forced by that shape: there's no Rank column (a shared song has no
  single rank - it was ranked differently by each person who had it), and "Date" sorts by each
  song's EARLIEST appearance across anyone's list (`earliestAppearance` in `Shared.tsx`) rather than
  a single rank/month a per-person track has. Shared's drill-down also needed its own 4-column
  `artistSongHeaderRow`/`artistSongRow` grid in `Shared.module.css` instead of reusing
  `Leaderboard`'s 5-column `.songRow` (which has a rank column Shared doesn't need). The existing
  song-list section stays unchanged below it, now under its own "The songs" subheading). **A
  `PresenceFilter` row of 3 per-person buttons** (`PresenceFilter.tsx` + `usePresenceFilter.ts`) sits
  above the artist leaderboard, generalizing what counts as a qualifying song beyond the original
  "every person's top 25" default: each button cycles `required` → `any` → `excluded` → `required` on
  click for its person, independently - `required` means the song must have appeared in that person's
  top 25 at some point, `excluded` means it must never have, and `any` (the no-op middle state) means
  that person's history doesn't matter either way. With every button on `required` (the default on
  first load, matching the tab's original behavior exactly), this reduces to the original shared-songs
  set; with every button on `any`, it shows every song anyone has ever had in a top 25 at all,
  regardless of who else did or didn't. `stats.ts`'s `sharedSongs` is now a thin wrapper around a more
  general `songsByPresence(dataset, presence, options)`, where `presence` is a
  `Map<person, PresenceRequirement>` (`PresenceRequirement = "required" | "excluded" | "any"`) - a
  person missing from the map behaves the same as `"any"`. `sharedSongArtistTotals`/
  `sharedSongsForArtist` both gained an optional trailing `presence` parameter (falling back to the
  original "shared by everyone" set when omitted, so every other call site - there are none besides
  `Shared.tsx` today, but the signature stays backward compatible regardless) keeps working unchanged.
  The 3-state choice (rather than a plain checkbox) is what makes "doesn't matter" expressible at all -
  a 2-state control could only toggle between "must be in" and "must not be in," with no way to say "I
  don't care about this person," which is the state needed to reduce to a 2-person-only shared-songs
  view, or to the "any song anyone ever had" all-time view. Persisted as a single
  `{ [person]: PresenceRequirement }` record under one `sharedPresenceFilter` localStorage key (not
  per-person keys) via the existing `usePersistedState`, defaulting every person to `required` so a
  fresh browser sees the exact same page the tab always showed before this feature existed. The
  heading/subheading text above the artist leaderboard switches between three phrasings (all-required /
  all-any / mixed) so the page doesn't keep saying "everyone's top 25" once the buttons no longer mean
  that. `includeDuplicates` is still inert here for the same reason as before (a qualifying song already
  appears once regardless of the presence filter), and the genre filter / identity toggles compose with
  the presence filter exactly like they already composed with the old all-required default - none of
  that plumbing changed, only which songs make it into the set to begin with.
  **"The songs" list is paginated** (`songLimit`/`SONG_PAGE_SIZE = 100` in `Shared.tsx`, same
  "Show more" button pattern as the artist leaderboard's own `PAGE_SIZE = 20`/`artistLimit`) because
  with the presence filter loosened toward "any" this list can run into the hundreds of rows - each
  one a `motion.li` with its own mount animation - which was visibly laggy rendered all at once. Only
  the first `songLimit` of the (search-query-)`filtered` array is actually rendered
  (`visibleSongs`); clicking "Show more" adds another 100. Resets back to the first page whenever
  `filtered` itself changes - a new search query or a presence/genre/identity filter change - same
  reasoning as `artistLimit`'s own reset effect just above: an old scroll-depth from a *different*
  filtered set isn't meaningful once the set underneath it has changed.
  **"The songs" list defaults to sorting by average placement, best first** (`averagePlacement` in
  `Shared.tsx`) rather than whatever order `songsByPresence`'s underlying `Map` happened to produce -
  a song everyone ranked near #1 reads as more notable than one that only ever scraped into the
  #20-25 range, so this is a more meaningful default ordering than an arbitrary one. For each song,
  `averagePlacement` takes, PER PERSON, that person's OWN BEST (lowest-numbered, since #1 is the best
  placement) rank among their own appearances of it - not a flat average over every appearance - then
  averages those per-person bests across everyone who has the song. This matters because a person can
  re-add the same song in a different month at a different rank (`includeDuplicates` doesn't change
  which songs exist, only how they're counted elsewhere - see that entry below); without the
  per-person-best step first, a person who re-added a song they already ranked highly (say #1, then
  later #22) would drag the average toward their worse #22 pick too, which isn't the right read of
  "how well-ranked is this song" - verified directly against the real dataset ("Sandman," which
  delsix has at #1, #7, and #22 across three re-adds, correctly contributes only #1 to the average,
  not all three). This is a flat default sort over the whole filtered list, not a user-selectable
  sort key the way the drill-down panel's Date/Song/Album buttons are (a different, nested list - see
  below) - no secondary sort axis was requested here. Each song row also shows its own "Avg placement
  #N" value (`.avgPlacement` in `Shared.module.css`) as small muted context under the title/artists,
  since the row order is no longer self-evident the way "newest first" or "A-Z" would be.
  **The artist leaderboard above "The songs" grew the same Artists/Genres/Years/Decades `ModeSwitch`
  Leaderboard/Timeline/Compare already have** (`mode` state in `Shared.tsx`, persisted under
  `top25tracker:sharedMode`), so "which GENRE/release-YEAR/release-DECADE shows up on the most shared
  songs" is answerable the same way "which artist" always was. `stats.ts` gained
  `sharedSongGenreTotals`/`sharedSongsForGenre` and `sharedSongEraTotals`/`sharedSongsForEra` as direct
  genre/era counterparts of `sharedSongArtistTotals`/`sharedSongsForArtist` - same `presence`-aware
  signature (optional trailing `presence` map, falling back to the "shared by everyone" default when
  omitted), same per-song accounting rules as their Leaderboard equivalents: a song counts toward every
  genre any of its (genre-filtered) scoring artists belongs to (`genreBucketsForTrack`'s "counts toward
  everything it touches" rule), while a song only ever has ONE release year/decade
  (`eraBucketForTrack`), never a multi-bucket union. A shared helper, `genreFilteredScoringArtists`,
  factors out the "drop an individual scoringArtist from a song if none of THEIR OWN genres are
  selected" cut `allTracks` applies, since all three `sharedSong*Totals`/`sharedSongsFor*` functions
  need a song's genre-filtered artist list before counting/bucketing by artist, genre, OR era - a song
  left with zero artists after that filter drops out of genre/era bucketing entirely too (mirroring
  `allTracks`'s "a track that no longer credits anyone doesn't count toward anything" rule), not just
  out of the artist leaderboard. `SharedSong` gained a `releaseDate` field (lifted straight from the
  underlying `Track`, unambiguous regardless of who picked the song or when - unlike `rank`/`month`,
  which differ per person) to back the era bucketing. Exactly like Leaderboard's own precedent: the
  `GenreFilter` panel stays visible and fully wired in every mode (genre/era mode's own rows still
  apply it at the artist level underneath whatever they're grouped by), while pagination
  (`artistLimit`/`PAGE_SIZE`/"Show more") and the drill-down's expand/sort panel stay shared across all
  4 modes - only the artist-only pagination gate (`isArtistMode &&`) and the "Unknown" release-date
  explainer (era mode only) differ per mode, same divide Leaderboard draws. Switching modes resets
  `expandedRow`/`artistLimit` for the same reason Leaderboard's `switchMode` does - a different mode's
  rows are a different universe entirely, not a reordering of the same one.
  `Compare`
  (pick one or more artists, genres, release years, OR release decades — toggled via the same
  `ModeSwitch` component Leaderboard/Timeline/Shared now also use, all 4 of their modes, not just
  artists/genres — e.g. a group's members, a genre like "Hip-Hop", or a release year like "2016" —
  and see each person's cumulative count for that selection on one chart, one line per PERSON rather
  than per artist/genre/era, to answer "who got into this earlier / more"; also spans every person at
  once like `Shared` does, so no `StatsRow` either; in "artists" mode the artist-identity toggles
  (linked/producers/duos) still apply since you're picking artist names, so `App.tsx` doesn't hide
  them for Compare either - those toggles simply have no effect once the component switches into
  "genres"/"years"/"decades" mode internally, same as `includeDuplicates` being the only option
  genre/era-scoped stats functions ever look at, and the same precedent Leaderboard/Timeline's own
  non-artist modes follow. Years/decades mode is powered by two new `stats.ts` functions,
  `personEraSummaries`/`cumulativeEraSeriesByPerson` - direct era counterparts of
  `personArtistSummaries`/`cumulativeArtistSeriesByPerson` (and `personGenreSummaries`/
  `cumulativeGenreSeriesByPerson`), parameterized by the same `granularity: "year" | "decade"`
  `eraTotals`/`tracksForEra` already use, bucketing by `eraBucketForTrack` instead of a
  scoringArtists/genre match - a track counts toward exactly one era bucket, never a multi-bucket
  union the way an artist-set or genre-set selection can. Years and decades get their OWN persisted
  selection sets (`compareYears`/`compareDecades` localStorage keys, picked by `eraGranularity` at
  render time) rather than sharing one - "1994" and "1990s" are disjoint name spaces, same reasoning
  Timeline's own `eraTimelineShown:${granularity}:${person}` keying uses;
  the
  picker is a search box + checkbox list sorted by combined all-people total [of whichever mode is
  active], with each mode's selection persisted separately (`compareArtists` / `compareGenres`
  localStorage keys) via `usePersistedSetState` and shown as removable chips; reuses the same
  `useMonthRange`/`RangePicker` date-range control as Leaderboard and Timeline, and the same
  per-person color assignment `Timeline` uses for *artists* but keyed on *people* instead, via
  `buildArtistColorMap(dataset.people)` — a general-purpose "assign a stable color per name" function
  despite its artist-specific name), plus `Layout` / `StatsRow` / `StatTile` / `ModeSwitch` shell
  pieces. `App.tsx` just wires person/view selection state and imports `data.json` directly (no
  runtime CSV parsing, no backend/API). Every view and Wrapped are `React.lazy` chunks (charts and
  framer-motion load only with the views that use them), inside a `Suspense` (`ViewLoading`) and an
  `ErrorBoundary` keyed by view + person, so a crash in one view leaves the nav usable and clears on
  switching. A failed chunk download (site redeployed while open) offers a page reload instead of a
  retry, since React caches the failed import.
  **`Leaderboard`/`Timeline`'s `ModeSwitch` grew two more modes beyond Artists/Genres: Years and
  Decades** - bucketing by each track's own `releaseDate` (see `app/src/lib/releaseEra.ts`) rather
  than by its artist(s). This is a much simpler bucketing than genres: a track has exactly ONE
  release date, so it counts toward exactly one year and one decade bucket, never a union of several
  the way a multi-genre/multi-artist track can. `releaseEra.ts` exports `releaseYear`/
  `releaseDecade`/`yearBucketForTrack`/`decadeBucketForTrack` - no hand-maintained lookup table
  needed at all (unlike `artistGenres.ts`), since the bucket is derived straight from data already on
  the `Track`. Both `null` (47 of 3118 tracks in the real dataset have no `releaseDate` at all) and
  the literal `"0000"` sentinel Spotify's own catalog uses for at least one track ("Imported Goods" by
  Action Bronson, which has no real release-date metadata) fall into the same `"Unknown"` bucket -
  verified directly against the real dataset rather than assumed, since `"0000"` would otherwise
  silently parse as year 0 and corrupt the oldest-decade bucket. `stats.ts`'s `eraTotals`/
  `eraMonthCounts`/`tracksForEra`/`cumulativeEraSeries` mirror the genre-scoped functions exactly
  (same shape, same options), parameterized by an explicit `granularity: "year" | "decade"` rather
  than being two separate function families, since year vs. decade is just a different bucketing
  function (`yearBucketForTrack` vs `decadeBucketForTrack`) applied the same way everywhere else.
  In `Leaderboard`, years/decades mode shows `RankFilter`/"weight by placement"/the `GenreFilter`
  panel same as every other mode now (see above - these are per-track/per-artist filters,
  independent of what the rows happen to be grouped by); only `StatsRow` and pagination stay
  artists-only there too, for the same reasons as genre mode. There's still no analogue of a genre
  *hierarchy* to build for years/decades specifically - just a flat sorted-by-total bucket list like
  every other mode, with the (pre-existing) `GenreFilter` panel still filtering by genre at the
  artist level underneath it. In `Timeline`, years/decades default to
  showing every bucket (same as genre mode), with their own separate persisted "shown" set keyed by
  BOTH person and granularity (`eraTimelineShown:${granularity}:${person}`) so switching between Years
  and Decades - which have entirely different bucket name spaces ("1994" vs "1990s") - never carries
  over a stale selection from the other granularity. Same precedent as genre mode on the 3
  artist-identity toggles: visible-but-inert in years/decades mode too, not hidden.
  **`Timeline` and `Compare` both gained a 5th `ModeSwitch` option, "Placements"** - deliberately
  ARTIST-ONLY (not extended to genres/years/decades, unlike every other cross-cutting filter in this
  file) since "placement" maps onto the existing per-artist Leaderboard ranking specifically; a
  genre/era bucket pool is small enough (~19 genres, ~10 decades) that ranking within it is far less
  interesting. This mode answers a genuinely different question than the other 4, which are all some
  flavor of "cumulative count over time" (a line that only ever goes up) - Placements instead tracks
  **where an artist stood in the all-time Leaderboard ranking, AS OF each month** (`stats.ts`'s
  `cumulativeArtistRankSeries` for Timeline, `artistRankSeriesByPerson` for Compare) - i.e. re-run
  `artistTotals` using only tracks through that month, then report the tracked artist's 1-indexed
  position in that snapshot's descending-by-total order (1 = the #1 artist overall so far). This can
  move up OR down in a month the tracked artist gets no new song at all, since every other artist's
  total is still being re-ranked around them each month too - an artist's line can fall even with zero
  change to their own count, if someone else just overtook them. This was an explicit product decision
  (recompute the full leaderboard every month, not just on months the tracked artist has a new entry) -
  verified against the real dataset that rank actually moves in response to other artists catching up,
  not just when the tracked artist's own count changes. A month before an artist's first-ever
  qualifying track has no placement at all and is `null` there (not rank 0 or some fabricated value) -
  Recharts renders this as a genuine gap in the line, which is why the `Line` for this mode does NOT
  set `connectNulls`. Both `YAxis`es flip for this mode (`reversed`, domain anchored at `[1, "auto"]`
  instead of the usual 0-based count domain) and format ticks as `#N`, and both `ChartTooltip`s gained
  an `isRank` flag that sorts the tooltip rows ASCENDING (rank 1 first, not highest-value-first like
  every count-based mode) and renders each value as `#N`. In `Timeline`, Placements reuses artist
  mode's entire picker/shown-set/color-assignment plumbing unchanged (`isPlacementsMode` is a separate
  flag from `isGenreMode`/`isEraMode`, so every "neither genre nor era" branch already covers it for
  free) - only the series/axis/tooltip actually branch on it. Same reuse in `Compare`: Placements picks
  from and persists to the exact same `compareArtists` selection set "artists" mode uses (it IS artist
  mode's selection, just charted differently), and the summary row above the chart still shows each
  person's plain song COUNT/first-month for the selection (via the unchanged `personArtistSummaries`) -
  only the chart itself switches to rank. `Compare`'s rank series treats the whole selected artist set
  (e.g. a group's members) as one combined pseudo-entry competing for position against every other
  individual artist in that person's OWN leaderboard (there's no single cross-person leaderboard to
  rank within, since each person has an independent Leaderboard tab) - this answers "who ranks this
  artist/group highest in THEIR OWN personal top artists," a different question from the Artists-mode
  line's plain point total, since a person with fewer total songs by an artist can still rank them
  higher if they simply have fewer artists overall. The combined pseudo-entry's tiebreak key is the
  selection's own sorted/joined artist name(s), not an arbitrary sentinel string - a sentinel chosen to
  always sort before/after every real name would systematically win or lose ties against real artists
  regardless of who they actually are, which isn't a meaningful placement. `artistTotals`'s own sort
  also gained an explicit alphabetical tiebreak (previously unordered among exact ties) so every rank
  computed off of it is deterministic rather than depending on incidental Map iteration order.
  **Leaderboard, Timeline, Shared, and Compare all gained a "Duration" mode** - bucketing by each
  track's own length (`Duration (ms)` from the CSV, now `Track.durationMs` - `app/src/lib/
  durationBuckets.ts`) rather than by artist/genre/era. Like years/decades (`releaseEra.ts`), this
  needs no hand-maintained lookup table at all - the bucket is derived straight from data already on
  the `Track`, and a track only ever has ONE duration bucket, never a multi-bucket union. Buckets are
  1-minute-wide from "Under 1 min" through "5-6 min" (where the overwhelming majority of real tracks
  land - verified: 2966 of 3118 real tracks fall in the 2-6 minute range), then 2-minute-wide for
  "6-8 min"/"8-10 min" (i.e. "6-8 min" spans 6:00-7:59 - labeled with its actual boundary rather than
  "6-7 min", which would misleadingly read as 1-minute-wide like every band before it), then wide tail
  bands ("10-20 min"/"20-30 min"/
  "Over 30 min") for the rare long-form outlier (a DJ mix, a suite, a podcast-length track) where
  minute-by-minute buckets would just produce a long run of empty rows - this exact, non-uniform
  width scheme was the project owner's own explicit spec, confirmed by direct back-and-forth rather
  than assumed from their first, looser phrasing of it. `durationBucketForTrack` returns `"Unknown"`
  for a missing/zero/unparseable duration (1 of 3118 real tracks), same "Unknown" convention
  `yearBucketForTrack`/`decadeBucketForTrack` already use for a missing release date - shown with the
  same style of "Unknown is songs with no catalogued duration" explainer text those modes already
  show for release date. **Unlike every other mode's `*Totals` function, `durationTotals`/
  `sharedSongDurationTotals` sort by BUCKET ORDER (`DURATION_BUCKETS`, shortest to longest), not by
  total** - "longest bucket by song count" isn't a meaningful primary ordering for a duration
  breakdown the way descending-by-total is for an artist/genre/era leaderboard; the natural reading
  order for a duration histogram is short-to-long, so this is a deliberate exception to the "every
  `*Totals` sorts by total descending" pattern every other bucketing dimension in this file follows.
  `stats.ts` gained `durationTotals`/`durationMonthCounts`/`tracksForDuration`/
  `cumulativeDurationSeries` (Leaderboard/Timeline's per-person shape, mirroring `eraTotals`/
  `eraMonthCounts`/`tracksForEra`/`cumulativeEraSeries`), `personDurationSummaries`/
  `cumulativeDurationSeriesByPerson` (Compare's per-person-line shape, mirroring `personEraSummaries`/
  `cumulativeEraSeriesByPerson`), and `sharedSongDurationTotals`/`sharedSongsForDuration` (Shared's
  shape, mirroring `sharedSongEraTotals`/`sharedSongsForEra`, including the same `genreFilter`-at-the-
  artist-level-first behavior every other `sharedSong*` function applies before bucketing). `SharedSong`
  gained a `durationMs` field (lifted straight from the underlying `Track`, same reasoning as its
  existing `releaseDate` field - unambiguous regardless of who picked the song or when). In every
  component, Duration mode slots in exactly where years/decades already do: same `GenreFilter`/
  `RankFilter`/"weight by placement" treatment in Leaderboard (per-track/per-artist filters that don't
  care what the rows are grouped by), same "show every bucket by default" Timeline behavior with its
  own persisted shown-set (`durationTimelineShown:${person}`, not keyed by granularity since there's
  only one duration granularity, unlike years/decades), same `compareDurations` persisted selection set
  in Compare, and the same artist-identity-toggles-are-visible-but-inert treatment every non-artist
  mode already gets. Color stability uses the same `stableOrder`-pattern fix as every other mode
  (built from identity-toggles-only options, never range/genre/rank/weight) even though
  `DURATION_BUCKETS`' fixed order is already inherently stable on its own - kept consistent with every
  other mode's color-assignment plumbing rather than special-cased.
  **Leaderboard, Timeline, Shared, and Compare all gained an "Albums" mode too** - bucketing by each
  track's own album title (`Track.album`, already populated from the CSV's "Album Name" column -
  `app/src/lib/albumBuckets.ts`). Unlike duration, there's no numeric range to bucket at all - the
  "bucket" is just the album string literally, so `albumBucketForTrack` is a one-line getter with no
  lookup table and no rounding logic, mapping a missing/blank album straight to `"Unknown"` (4 of 3118
  real tracks - mostly `spotify:local:...` rows with no catalog metadata), the same "Unknown" sentinel
  convention `yearBucketForTrack`/`durationBucketForTrack` already use for their own missing-metadata
  cases. A track only ever has ONE album, same as release year/decade/duration (and unlike genre) - no
  multi-bucket union. Unlike Duration's deliberate bucket-order exception, `albumTotals`/
  `sharedSongAlbumTotals` sort by total descending like every other dimension here (artist/genre/era) -
  there's no meaningful fixed reading order for album titles the way there is for a duration histogram,
  so Albums doesn't inherit that exception. `stats.ts` gained `albumTotals`/`albumMonthCounts`/
  `tracksForAlbum`/`cumulativeAlbumSeries`, `personAlbumSummaries`/`cumulativeAlbumSeriesByPerson`, and
  `sharedSongAlbumTotals`/`sharedSongsForAlbum`, mirroring the exact same three function families
  Duration just added (`durationTotals`-shaped/`personDurationSummaries`-shaped/
  `sharedSongDurationTotals`-shaped respectively) - `SharedSong` didn't need a new field for this, since
  its existing `album` field (present since before Duration was added) already carries what
  `albumBucketForTrack` needs. **Albums needed one real divergence from Duration's wiring**: unlike
  Duration's fixed ~12 buckets, album counts run into the hundreds (918 unique albums in the real
  dataset - the same order of magnitude "potentially hundreds of artists" pagination was built for,
  not genre/era/duration's couple-dozen-buckets-at-most case) - so Albums mode joins ARTIST mode's
  pagination treatment in Leaderboard/Shared (`isPaginatedMode = isArtistMode || isAlbumMode`, gating
  both the slice and the "Show more" button) instead of genre/era/duration's "show every row, no
  pagination" default, and in Timeline it defaults its shown-set to a top-N subset
  (`allAlbums.slice(0, DEFAULT_SHOWN)`, same as artist mode's own default) rather than "show everything"
  - a hundreds-strong legend would be unusable otherwise. Compare didn't need any divergence here since
  its picker is already a search box over all names regardless of mode, not a fixed legend list.
  **Leaderboard itself later gained a "jump to" search** (`query`/`suggestions`/`highlighted` state
  plus a `rowRefs` map in `Leaderboard.tsx`, placed right below the `GenreFilter` panel and above the
  row list) - deliberately NOT a filter the way Shared's own song-list search box is. An earlier
  version of this feature DID filter the row list down to matches, the same role Shared's search box
  plays - the project owner explicitly rejected that after seeing it ("the search is bad and not how
  i envisioned it... it should just be a way[s] of quickly going to that artist in unfiltered
  leaderboard"). What ships instead: typing surfaces up to 8 case-insensitive name matches (against
  the row NAME - artist/genre/era/duration-bucket/album, whichever the active mode's rows are, in
  their existing rank order, not a separate relevance sort) in an autocomplete dropdown
  (`.suggestions`/`.suggestion`), and picking one (`jumpTo`) scrolls the UNFILTERED leaderboard to
  that row's existing position and briefly flashes it (`.itemHighlighted`, a 1.6s `background`
  animation keyed off `--series-1`) - it deliberately does NOT open that row's song-list panel
  (confirmed directly: scroll + highlight only, same as a browser's "find in page" landing on a
  match, not the same as clicking the row yourself). If the matched row sits beyond the current "Show
  more" page in a paginated mode (artists/albums), `limit` is raised just enough to reveal it first,
  rounded up to the next `PAGE_SIZE` boundary so it still lines up with where a manual "Show more"
  click would have landed; `requestAnimationFrame` defers the actual scroll/highlight by one frame so
  the just-raised `limit` has already re-rendered the row into existence before `rowRefs` is
  consulted. The row list, bar widths/`max`, per-mode header counts, pagination, and the
  expanded-row-still-present check all stay against the plain unfiltered `totals` - this search never
  touches what's rendered in the main list AT ALL, only what's offered in the dropdown and where the
  page scrolls to. `query` is NOT in the `setLimit(PAGE_SIZE)` reset effect's dependency list, on
  purpose - typing in a jump-to search must never reset how far "Show more" has already paged, unlike
  every genuine filter/toggle already in that list. `suggestionsOpen` closes on blur, but on a
  120ms-deferred `setTimeout` rather than immediately - a suggestion button's own `onMouseDown`
  (`e.preventDefault()` so the input never loses focus firing it) needs to run before the dropdown
  unmounts out from under the click. Not persisted (`useState`, not `usePersistedState`) - unlike
  every other filter/toggle in this component, a search query is a momentary "find this one thing
  right now" action, not a standing preference worth surviving a refresh.
- **`app/src/components/AllSongs.tsx`** — a 7th tab, "All Songs": a plain, person-scoped "every song
  this person has ever picked" list, added because Leaderboard's own per-artist drill-down (see
  above) only ever shows one artist's songs at a time, and the project owner wanted the equivalent
  view for a person's ENTIRE history at once, in its own tab, rather than nested under a bar-chart
  row. Reuses `Leaderboard.module.css`'s `songHeaderRow`/`songRow` grid styling directly (same
  precedent `Shared.tsx`'s own drill-down already set for borrowing that grid rather than
  duplicating it) and the exact same column set/sort behavior (Date/#/Song/Album/Artist(s)/
  Released/Length, click a header to sort, click again to flip direction, `firstMonth ?? month` for
  the Date column/sort key under "include duplicates off" - identical conventions to Leaderboard's
  drill-down, not reinvented here). Built straight on `allTracks(dataset, person, trackOptions)` -
  there's no artist to filter by at the `allTracks` call itself, so there was no need for
  `tracksForArtist`-style filtering; it wants literally every track for the person, narrowed only by
  whatever this tab's own filter panel (below) has selected. Scoped to the globally selected person
  (same `Layout` person-switcher tabs every other per-person view already uses), not a new person
  picker of its own.
  **This tab's search box genuinely FILTERS the row list** (title/album/any credited artist,
  case-insensitive), unlike Leaderboard's own jump-to search (see above) - this was a deliberate,
  explicit distinction the project owner drew after seeing Leaderboard's jump-to behavior: "should be
  a separate tab, with a search, and the one that actually filters this time." Matches Shared's own
  "The songs" search box behavior/empty-state text ("No matches.") rather than Leaderboard's
  autocomplete-dropdown-and-scroll pattern. Paginated the same way Shared's song list is
  (`PAGE_SIZE = 100`/"Show more", not Leaderboard's smaller `PAGE_SIZE = 20` - these are plain song
  rows, not artist bar-chart rows, so a bigger page reads fine) with the limit resetting whenever the
  filtered set changes (search query, person switch, any filter-panel change, or the "include
  duplicates" toggle) - same reasoning as every other paginated list's own reset effect in this app.
  `scoringOptions` is passed through in full (not just `includeDuplicates`) for consistency with every
  other view, even though linked/producers/duos are pure no-ops here - this list displays
  `creditedArtists` (groups not expanded, like every other song list in the app), never
  `scoringArtists`, and has no per-artist identity concept of its own for those three toggles to
  affect.
  **Later grew a collapsible "Filters" panel** (closed by default, behind a "Filters" button in the
  head row showing an active-filter count badge when anything beyond the default is set) with
  Genre/Artist/Year/Decade/Rank filters - all genuine FILTERS that narrow the row list, consistent
  with this tab's own search box, unlike Leaderboard's jump-to search. Genre and Rank reuse
  Leaderboard's own components outright (`GenreFilter`/`useGenreFilter` under its own
  `"allSongs:${person}"` persistence key, `RankFilter`/`useRankFilter` under `"allSongs"` - separate
  from Leaderboard's per-person keys, same "each tab's filter is independent" precedent `Shared`'s own
  `"shared"` genre-filter key established) and compose for free through `allTracks`'s existing
  `genreFilter`/`maxRank` handling - `trackOptions` (the options object actually passed to
  `allTracks`) is `{ ...scoringOptions, genreFilter: selectedGenres, maxRank }`, no new per-track
  filtering logic needed since `allTracks` already applies both per-artist/per-track before this
  component ever sees the tracks (same reasoning Leaderboard's own `combinedOptions` already
  established). Year/Decade filtering is a new, small `EraFilter.tsx` component - a flat checkbox
  list (unlike `GenreFilter`'s recursive tree, a release year/decade has no parent/child relationship
  to nest) filtering directly on `yearBucketForTrack`/`decadeBucketForTrack` (`releaseEra.ts`) against
  each track's own `releaseDate` - implemented as two independent panels (Years, Decades) rather than
  a mode switch, since unlike Leaderboard's Years/Decades MODE (which replaces the row grouping
  entirely), here both are just two independent narrowing filters that can combine freely. Artist
  filtering is a new `ArtistFilter.tsx` component (search box + checklist + removable chips, reusing
  `Compare.module.css`'s picker styling directly - Compare's own artist-picker pattern, since artist
  counts run into the hundreds here too, same scale reasoning that pattern was built for) - **unlike
  the genre filter's "empty Set = show nobody" convention, an empty artist selection here means "no
  artist filter" (show everyone)**, since this is a search-to-narrow picker that naturally starts with
  nothing explicitly chosen rather than everything pre-selected; `AllSongs.tsx` checks
  `selectedArtists.size === 0` explicitly before applying it, and the Year/Decade `EraFilter`s follow
  the same "empty = no filter" convention as the artist picker (not the genre filter's "default
  everything selected" one), since both are the same kind of opt-in narrowing control. The artist
  option list and year/decade bucket lists shown in their respective pickers are themselves derived
  from `tracks` (i.e. already genre/rank-filtered) rather than the person's unfiltered history, so an
  artist/year/decade with zero songs left under the current genre/rank filter simply isn't offered as
  a checkable option.
- **`app/src/components/ModeSwitch.tsx`** — the pill-shaped "Artists / Genres" (or similar) mode
  switch, originally built standalone inside `Compare.tsx` and extracted into its own small generic
  component (`<T extends string>`, a `value`/`options`/`onChange` triplet plus an `aria-label`) once
  `Leaderboard` and `Timeline` needed the exact same control - a true `role="tablist"` radio-like
  toggle, not checkboxes. All three callers (`Compare`, `Leaderboard`, `Timeline`) now share one
  implementation/one CSS module instead of three copies that could silently drift apart.
- **`app/src/components/GenreFilter.tsx`** + **`app/src/lib/useGenreFilter.ts`** — the Leaderboard's
  genre-filter checkboxes: one row per top-level genre from `GENRE_HIERARCHY`
  (`artistGenres.ts`), each with a disclosure arrow (only if it has subgenres) expanding a list of
  child rows underneath. **The nesting isn't fixed at two levels** - `GENRE_HIERARCHY` is a genuine
  tree (`GenreNode = { genre, subgenres: GenreNode[] }`) built from `PARENT_GENRE`, as deep as that
  map implies, and `GenreFilter.tsx` renders it via a single recursive `GenreNodeRow` component rather
  than a hardcoded two-level loop - a 3rd (or deeper) level just works with no component changes.
  "Punk" was the first real 3-level example: Rock > Punk > {Pop Punk, Post-Punk} (Pop Punk/Post-Punk
  used to parent directly to Rock; reparented under the new "Punk" node). Two more followed after a
  deliberate pass looking for other genuinely clean cases (not every candidate qualifies - see the
  rejected ones noted below): Hip-Hop > Gangsta Rap > Coke Rap (Coke Rap - Rick Ross, Clipse,
  Westside Gunn, Pusha T... - is a well-established NARRATIVE SUBTYPE specifically of Gangsta Rap,
  not a sibling genre of it) and Rock > Alternative Rock > Grunge (Grunge is historically classified
  as Alternative Rock's early-90s Seattle-scene subtype, not a sibling sitting directly under Rock).
  Both reparentings required cleaning up `ARTIST_GENRES` entries that previously listed the subgenre
  AND its now-indirect ancestor by hand (e.g. Clipse was `["East Coast Hip-Hop", "Coke Rap",
  "Gangsta Rap"]`, now just `["East Coast Hip-Hop", "Coke Rap"]` - the "Gangsta Rap" was redundant
  once "Coke Rap" implies it transitively) - verified every affected artist's FULL resolved genre set
  (via `genresForArtists`) is unchanged before/after for every multi-tag artist, and that an artist
  tagged with ONLY the deepest subgenre (Rick Ross was `["Southern Hip-Hop", "Coke Rap"]` with no
  explicit "Gangsta Rap") now correctly also resolves to "Gangsta Rap" through the new ancestor link -
  a small accuracy improvement that existed only because the reparenting was done, not a side effect
  to work around. Other candidates considered and explicitly REJECTED as too soft/speculative to
  justify restructuring: nesting Cloud Rap under Trap (genuinely its own lane, not clearly a subtype);
  nesting Dream Pop/Noise Pop/Shoegaze relative to each other (commonly discussed together but not in
  a clean parent/child way - they're cross-genre siblings, not nestable); nesting Darkwave under
  Gothic Rock (debatable - Darkwave reads closer to Post-Punk/synth-adjacent than Gothic Rock
  specifically); nesting Sampledelia under Plunderphonics (a real stylistic link but much softer than
  Coke Rap/Grunge, left as flat siblings for now). Checking/unchecking ANY
  node (`useGenreFilter`'s single `toggleNode`, replacing the old separate `toggleTopLevel`/
  `toggleSubgenre` pair now that there's no longer a meaningful distinction between "top-level" and
  "nested" toggle behavior) cascades to its ENTIRE descendant subtree, however deep - checking "Rock"
  cascades through "Punk" down to "Pop Punk"/"Post-Punk" too; checking "Punk" on its own only cascades
  to its own two children, leaving "Rock" and Rock's other subgenres untouched. A node can still be
  toggled independently of its ancestors/siblings once they're checked - unchecking just "Pop Punk"
  doesn't touch "Punk" or "Rock". Multiple genres selected = union (OR) - showing Hip-Hop + Rock shows
  anyone in either, not just crossover artists. Defaults to everything selected (matches the
  unfiltered leaderboard) - persisted per person via `usePersistedSetState`.
  `StatsOptions.genreFilter` (a `Set<string>`, consumed in `allTracks`) is `undefined` for "no filter"
  and an explicit empty `Set` for "nothing selected, show nobody" - these are deliberately different,
  don't conflate them. `GENRE_HIERARCHY` also carries a synthetic `UNTAGGED_GENRE` ("Unknown/Untagged")
  entry with no subgenres, so untagged artists get their own checkbox too, rather than always being
  shown/hidden unconditionally - when computing "select all", include `UNTAGGED_GENRE` alongside every
  real `GENRES` entry, or an "all checked" selection will silently exclude unclassified artists (this
  was a real bug caught during review - verify count parity with the truly-unfiltered case after any
  change here). `selectAll` only needs to list TOP-LEVEL genres (never subgenres, however deep) to be
  a correct "everyone shown" filter - every artist's resolved genre set from `genresForArtists` always
  includes at least one top-level genre (every ancestor chain terminates there, no matter how many
  subgenre hops it took to get there), so `filter.has(...)` always finds a match for a tagged artist
  as long as the top-level entries are all present. The exception to "every node is a genre" is the "Misc" heading
  (`MISC_GENRES`, `GenreNode.isGroup`): it only groups Sound Collage, Spoken Word, Video Game Music, Dub and Musique Concrète in
  the filter, no song counts toward it, and its checkbox state comes from its genres (`genreNodeState`). This held before the 3-level change and still
  holds after it, verified directly.
  **`genresForArtists` (`artistGenres.ts`) walks the FULL transitive ancestor chain**, not just one
  hop up - via a small recursive `addAncestors` helper - so an `ARTIST_GENRES` entry only ever needs
  to list the MOST SPECIFIC genre(s) that apply, same convention as before, but now correctly
  propagating through however many levels exist: an artist tagged just `["Pop Punk"]` automatically
  also counts toward "Punk" AND "Rock", not just "Punk" (a one-hop-only walk, which is what this
  function used to do before the 3-level change, would have silently stopped at "Punk" and never
  reached "Rock" - this was fixed as part of adding the 3rd level, verified against Paramore/Swans/
  Have A Nice Life, the dataset's real Pop Punk/Post-Punk-tagged artists).
  **The filter is applied per-ARTIST, not per-track** - `allTracks` checks each `scoringArtist`'s OWN
  genre(s) individually and drops that one artist if none of their genres are selected, rather than
  checking whether the track AS A WHOLE has any selected-genre artist on it. This matters for
  collabs across genres: with Hip-Hop unchecked, a Kendrick Lamar track featuring Kali Uchis (R&B/Soul)
  correctly drops Kendrick from that track's scoring but keeps Kali Uchis - checking the track's
  combined genre set first (an earlier, buggy version did this) would incorrectly keep Kendrick
  visible just because a differently-genred collaborator is also credited. A track left with zero
  scoringArtists after this per-artist filter is dropped entirely rather than kept with an empty list.
- **`app/src/components/RangePicker.tsx`** + **`app/src/lib/useMonthRange.ts`** — the date-range
  control shared by Leaderboard, Timeline, and Compare (the same one `RangePicker` call serves both
  artists and genres mode in Leaderboard/Timeline now - the mode switch doesn't change which range
  picker is shown, just what it's scoping): a live
  "{start} → {end}" label, the relative presets from `RANGE_PRESETS` (All time / Last 6/12/24 months),
  a row of calendar-year buttons, and the drag slider underneath. The year buttons are generated from
  `useMonthRange`'s `availableYears` - distinct `YYYY` prefixes pulled from that call's own
  `availableMonths` array, so they're inherently person-scoped wherever the caller's `availableMonths`
  already is: hryash started in 2024, so hryash only ever gets 2024/2025/2026 buttons, never 2022/2023,
  without any hardcoded per-person logic - it falls out naturally from `availableMonths` being
  `sortedMonths(dataset, person)` in every caller except Compare (which spans everyone, so its years
  are the union across all three people). Clicking a year (`applyYear`) sets the range to the first and
  last month THIS PERSON actually has within that calendar year, not always Jan-Dec - so a partial year
  (the very first or very last year in someone's history) still produces a sensible range instead of
  a slider position outside their real data. Each tab persists its own range independently per person
  (`storageKey` like `leaderboard:${person}` / `timeline:${person}` - see `useMonthRange`'s own doc
  comment) - the year buttons don't add a separate persistence key, they just call the same
  `setRange` the slider and relative presets already use. A range edge that sits at the first/last
  month is stored as `""` (open-ended), not as that month, so "All time"/"Last N months" keep
  following the newest month when a new month's lists land; only an explicitly chosen inner month
  is stored literally (keys `top25tracker:rangeFrom:<key>`/`rangeTo:<key>`).
- **`app/src/lib/monthFormat.ts`** — the shared "YYYY-MM" label helpers (`formatMonthShort` "Jan
  2026", `formatMonthCompact` "Jan 26", `formatMonthLong` "January 2026"), used by every tab instead
  of per-component copies.
- **`app/src/lib/sliderTicks.ts`** — `sliderTickIndices(months, targetMax?)`, the sparse
  calendar-boundary tick logic shared by `MonthRangeSlider.tsx` (the dual-handle range slider inside
  `RangePicker`) and `Replay.tsx`'s own scrubber - extracted from `MonthRangeSlider` (which used to
  have its own inline copy) so both stay in sync rather than risk drifting apart. Snaps to January of
  each year (falling back to January+July when there's under ~2 years of data, so a short span still
  gets more than one or two ticks), always keeps the true first/last month too, and thins the result
  down to `targetMax` (default 8) evenly spaced ticks if a long multi-year span would otherwise be too
  dense - preferred over an even index-stride through the month array, which ignores what calendar
  month the data happens to start on and produces an arbitrary-looking sequence like
  "Jul 22, Apr 23, Jan 24, Oct 24, ...".
- **`app/src/components/Replay.tsx`** — redesigned for two concrete problems with the original: cards
  were too small/dense (fixed `220px` min-width, `white-space: nowrap` + ellipsis truncating longer
  song titles to one line) and the scrubber had no sense of WHERE in calendar time it was besides the
  live month label. Cards are now noticeably bigger (more padding, bigger rank number, bigger text)
  and wrap up to 2 lines (`-webkit-line-clamp: 2`) instead of truncating to 1 - a title only ellipsizes
  past that genuinely long 2-line cap, with the full text still in `title=` for hover. The scrubber
  gained year tick marks along the track (reusing `sliderTickIndices`, single-handle instead of
  `MonthRangeSlider`'s dual-handle version) plus year labels underneath, so you can see roughly where
  2023/2024/2025/... fall without reading the live month label - this was a real, concrete request
  ("markings on the graph to mark 2022 2023 2024..."), not a cosmetic addition.
  **Tick LABEL collision required its own fix beyond just reusing `sliderTickIndices`**: every tick
  here renders just a 4-digit year (`formatTick`, no month precision needed since the exact month is
  already shown separately as the live label above the scrubber) and two adjacent ticks can still
  land close enough together - a percentage-distance throttle (`MIN_GAP_PCT`, `tickLabels` in
  `Replay.tsx`) suppresses a tick's LABEL (never its mark on the track - every tick still gets a
  visible mark) when it's too close to the last tick that kept its own label, and a tick whose label
  would exactly repeat the previous one (two ticks landing in the same year) is suppressed outright
  regardless of spacing. The two true edge ticks (the actual first/last month) are exempt from the
  distance throttle and always keep their label, since losing the span's actual start/end would be
  worse than them sitting a little close to their neighbor. Verified against the real dataset at both
  desktop and phone widths via a headless-browser screenshot check (not just code review) - delsix/
  Kazimir UH2O's 51-month span (Jul 2022 - Sep 2026) correctly suppresses the too-close "2023" label
  (its tick mark still shows) and the duplicate trailing "2026" (the true Sep-2026 edge lands in the
  same year as the Jan-2026 boundary tick), while hryash's shorter 23-month span suppresses "2025"
  for the same too-close reason and shows a clean "2024 ... 2026".
  **A follow-up pass** fixed a deliberate column count (`grid-template-columns: repeat(3, 1fr)`,
  stepping down to `repeat(2, 1fr)` at `1100px` and `1fr` at the existing `560px` breakpoint) in place
  of the original `auto-fill`/`minmax(280px, 1fr)` reflow - `auto-fill` chose however many cards
  happened to fit at the window's current width, which could land on an awkward 4-or-5-across count
  on a very wide monitor; a fixed 3/2/1 ladder reads as a deliberate layout instead. Also added each
  track's `album` and `releaseDate` (both already on `Track` from `buildData.ts` - no data-pipeline
  changes needed) as a small `cardMeta` line under the artist line, joined as `"Album · Mar 15, 2024"`
  when both are present. `formatReleaseDate` handles all three precisions Spotify's catalog actually
  returns for `releaseDate` - full `"YYYY-MM-DD"`, month-precision `"YYYY-MM"`, and a bare `"YYYY"`
  for an older/less-precisely-catalogued release (parsed as a plain string rather than handed to
  `new Date()` directly, which would otherwise misread a year-only value as UTC midnight and can
  print the wrong year in a timezone behind UTC) - and returns `null` for a missing `releaseDate`
  (47 of 3118 tracks in the real dataset have none) rather than rendering "Invalid Date". The
  `cardMeta` line, and its `" · "` separator specifically, only render pieces that actually exist -
  album-only, date-only, both, or (rare, 4 tracks in the real dataset) neither, in which case the
  whole `cardMeta` span is omitted rather than showing an empty line - verified against real
  null/missing cases in the dataset rather than assumed correct from the JSX alone.
  **Each card can show a real, playable Spotify preview** via a click-to-load "▶ Preview on
  Spotify" button that swaps itself out for Spotify's own official embed `<iframe>`
  (`https://open.spotify.com/embed/track/{spotifyId}`, a `SpotifyEmbed` helper component) - this is
  the only way to get actual in-page playback at all, since neither the CSV export nor the Spotify
  Web API expose raw audio (the old `preview_url` API field that used to return a direct 30s MP3 URL
  was discontinued for new API users in Nov 2024). The embed plays a 30-second preview for any
  visitor, or the full track for a visitor who happens to already be logged into Spotify Premium in
  that browser tab - there's no way, and no need, for this component to tell which case it's in.
  Uses `Track.spotifyId` (already populated at build time in `buildData.ts` from the CSV's
  `Track URI` column, `null` for a `spotify:local:...` row with no streaming match) - a track with
  no `spotifyId` renders no button/embed at all rather than a broken iframe. Deliberately
  click-to-load rather than every card eagerly rendering its own iframe: up to 25 cards are on
  screen per month, and mounting 25 Spotify iframes at once (most never clicked) would be wasteful
  and slow to load. Only one card's embed can be open at a time (`openPreview`, a single
  `"month-rank"` key string rather than a Set) - clicking a different card's button swaps which one
  is open rather than stacking; switching person, scrubbing the position slider, or autoplay
  advancing to the next month all close whatever's open, since the card it belonged to is about to
  animate out or no longer matches the displayed month.
  **Each card also shows its length and genre(s)** - `formatDuration` (`durationBuckets.ts`, built
  alongside Duration mode but previously unused anywhere) folds into the existing `cardMeta` line
  (now "Album · Mar 15, 2024 · 3:42", only the pieces that actually exist joined by " · ", same
  omit-the-whole-line-if-nothing rule as before), and a new row of small genre chips renders below
  it via a new `directGenresForArtists` (`artistGenres.ts`) - deliberately NOT the same
  `genresForArtists` the Leaderboard's genre bucketing uses, which also walks every ancestor genre
  transitively (so "Pop Punk" would show as "Pop Punk"/"Punk"/"Rock" all three, redundant noise on a
  small per-card chip where "Pop Punk" already implies "Rock" to anyone reading it);
  `directGenresForArtists` returns just the specific tag(s) `ARTIST_GENRES` actually lists, no
  ancestor walk. The `UNTAGGED_GENRE` sentinel is filtered out of the chip row (and out of the
  per-month Genres breakdown below) - most of this dataset's artists aren't in `ARTIST_GENRES` yet,
  so showing "Unknown/Untagged" on most of 25 cards a month would be noise, not signal; unlike the
  Leaderboard's genre filter, this is a pure display context with no "show me everyone, even
  unclassified" use case to preserve. Both the length and genre additions read straight off
  `track.creditedArtists`/`track.durationMs`/`track.releaseDate` already on the `Track` - no new
  data-pipeline work needed.
  **Below the card grid, a "This month at a glance" stats panel breaks the current month's 25 tracks
  down 6 ways**: Artists, Producers, Genres, Decades, Years, and Length (duration) - the same dimensions
  Leaderboard/Timeline/Shared/Compare's own mode switch covers, but scoped to just the one currently
  displayed month rather than a person's whole history, and shown side by side rather than toggled.
  A new `buildMonthStats` in `Replay.tsx` (not `stats.ts` - these aren't reusable aggregate functions
  the other components call, just a small per-call helper scoped to this one view) computes them all in
  a single pass over `current.tracks`, deliberately bucketing by each track's
  `creditedArtists` rather than `scoringArtists` - Replay has never looked at the artist-identity
  toggles at all (see `NO_TOGGLES_VIEWS` in `App.tsx`; it always shows the per-track credit),
  so these breakdowns stay consistent with that existing, deliberate design choice: "what does the
  card actually say," not a scored/resolved view. Genre/decade/year/duration bucketing itself doesn't
  care which artist-name source it's fed, so this is a one-line choice (pass `creditedArtists`), not
  a divergence requiring new plumbing. The Genres list counts every parent genre too (`genresForArtists`, once per song), unlike the
  card chips' `directGenresForArtists`. Every dimension sorts by count descending EXCEPT Length, which
  sorts by `DURATION_BUCKETS`' own fixed short-to-long order - the exact same exception
  `durationTotals`/`sharedSongDurationTotals` make in `stats.ts`, for the same reason (a duration
  breakdown reads naturally short-to-long, not ranked by whichever band happens to have the most
  songs that month). Each breakdown renders via a new, small `MonthStatList` presentational
  component - a compact version of Leaderboard's own rank/bar/value row (same visual language,
  smaller text/bars) rather than inventing a new mark type, since this is secondary "fun stats"
  context, not the page's primary chart; a capped-height scrollable list (`max-height` +
  `overflow-y`) rather than Leaderboard's paginated "Show more" button, since the point here is a
  quick glance at one month, not another list to manage. Only the Artists panel gets per-row
  coloring (`buildArtistColorMap`, keyed off this month's own by-count order) - every other panel's
  bars render in one flat muted tone, since a genre/decade/year/duration bucket has no cross-month
  identity that color needs to stay stable against the way an artist's color does elsewhere in the
  app (see the `colors.ts` entry above) - and even the Artists panel's own color map deliberately
  does NOT follow that `stableOrder`-from-all-time-totals convention every other component uses,
  since this whole panel's row set swaps out completely every time the scrubber moves to a different
  month anyway, so there's no "same artist stays the same color across renders" property worth
  preserving here the way there is for Leaderboard/Timeline's persistent per-artist colors.
- **`app/src/components/Wrapped.tsx`** + **`app/src/lib/wrappedStats.ts`** — the
  year-end recap ("Top 25 Wrapped"), reached from the link in `Layout`'s footer or at `/#/wrapped` (person picker) or
  `/#/wrapped/<person>`; not a `View`. Every slide and the picker have a corner ✕ link back to the main site (`ExitLink`). The route helpers and `WRAPPED_YEAR` live in `app/src/lib/wrappedRoute.ts`, apart from `wrappedStats.ts`, so the main page can link to Wrapped without loading its code. `App.tsx` checks the hash
  before rendering `Layout` and listens for `hashchange`. A hash route rather than a
  `/wrapped` path so it works on any static host with no server-side fallback. Full-screen
  Spotify-Wrapped-style story: auto-advancing slides (per-slide `duration`, progress bar
  driven by a ref + `requestAnimationFrame`, not React state, so slides don't re-render
  every frame), tap right/left to navigate, hold or Space to pause, arrow keys. Always
  dark and ignores the site theme; every text class sets its own `color` because
  `index.css` colors `h1`-`h3`/`p` directly. The year is `WRAPPED_YEAR` in
  `wrappedRoute.ts`. Scoring options are fixed (`showLinkedArtists` ON so Mount Eerie/The
  Microphones count as "Phil Elverum"; `showBandMembers` OFF so Deftones doesn't add a
  "Chino Moreno" row; producers/duos off; repeats counted once - the owner's call), not taken
  from the main site's toggles. The background is a comic-poster collage of Action Bronson
  photos (`app/src/assets/wrapped/`, listed with a per-photo zoom focus point in `PHOTOS` in
  `Wrapped.tsx`, the owner's pick): each slide picks a photo by its index and slowly zooms
  toward the focus point, with a second diagonal panel on screens 900px and wider, a
  theme-colored tint and a halftone dot screen on top. The tint's colors are registered CSS custom
  properties (`@property --w-c1/--w-c2/--w-base` in `Wrapped.module.css`) so they blend
  between slide themes; the zoom is a CSS keyframe animation, disabled under
  `prefers-reduced-motion`, and framer-motion's own animations follow the same setting via
  `MotionConfig reducedMotion="user"`. Cross-person stats: "shared with X" =
  this person's year picks that X had at ANY point (owner's decision); "who called it
  first" only counts a lead when the other person's data already existed that month
  (hryash's data starts 2024-11, so earlier months would otherwise count as automatic
  wins for the other two). Cover art comes from Spotify's public oEmbed endpoint
  (`app/src/lib/useCoverArt.ts`, the same cache the main site's `AlbumArt` uses: one request per
  track ID per page load, found URLs also kept in localStorage, failures not persisted), since the
  CSV has no image URLs. A failed lookup shows a first-letter placeholder; `spotify:local:` tracks always do. The
  plan and remaining ideas are in `WRAPPED_PLAN.md` at the repo root.
  **Spotify playback** (`app/src/lib/spotify.ts`, `useSpotifyPlayback.ts`, `SpotifyControls.tsx`):
  a "Connect Spotify" button (on the person picker and every slide) signs in with Spotify's PKCE flow (client ID in `spotify.ts`, no
  secret, no backend; `main.tsx` calls `handleSpotifyRedirect` before rendering to finish the
  redirect and restore the `#/wrapped/...` hash). After that, each slide with a `track` in
  `buildSlides` tells the viewer's open Spotify app to play it via
  `PUT /v1/me/player/play?device_id=...`, starting 38% into the song (`startPositionMs` in
  `useSpotifyPlayback.ts`) to skip intros; every slide starts its own song.
  The real Spotify app ignored the play request's `position_ms` (owner's report), so
  `seekAfterLoad` also sends `PUT /v1/me/player/seek` 50 ms after a successful play, skipped
  if a newer play request has started since.
  The #1 artist slide picks from all of that artist's year songs, best placement first, so it stays on the artist when its top song is taken. No song is assigned to two slides (owner's call): `buildSlides`' `pick` takes each slide's
  first not-yet-used song from its own list, best first, holding the song of the year back for
  its own slide. `app/src/lib/wrappedSongChoices.ts` holds hand-picked overrides per person
  (keyed by Spotify track ID, times as "m:ss"): `slides` fixes a slide's song, `replace` swaps
  a song for another wherever it would play (or `null` to never play it), and `start` sets a
  song's start time (a `slides` entry may omit its own) instead of the percentage rule. Only delsix has entries so far, from the
  owner's `song_timings.txt` at the repo root. Slides that aren't about a song (or whose songs are all used) then take the next unused song from `spareSongs` (each month's top 5, best-ranked first). The
  device comes from `GET /v1/me/player/devices` (the active one, else the first open app
  that accepts remote commands), because without a `device_id` Spotify only targets an
  "active" device and returns 404 for an app that's open but idle - seen on the real site.
  A stored session missing any scope in `SCOPES` counts as signed out, so adding a scope
  makes everyone reconnect once. Needs Spotify Premium,
  and the app is on Spotify's Personal tier: only the owner plus up to 5 accounts added under
  User Management in the Spotify dashboard can sign in. The redirect URI is the site root, so
  every host the site runs on must be registered in the dashboard; `localhost` is rejected
  by Spotify, which is why `vite.config.ts` serves dev on `127.0.0.1`.
  **Odds and ends** and **Not my thing, but…** slides (`buildOddities`/`buildOffTaste` in `wrappedStats.ts`): the first shows the most spots one artist took in a single month (shown only at 3+), the longest and shortest song, and the word in the most song titles with those songs listed (stopwords and words under 3 letters skipped). The second lists up to 3 artists (grouped by first credited artist) whose year songs have every genre under 5% of the person's picks BEFORE the year - measured against earlier years so a genre that took over this year (hryash's 2026 folk) can't push itself out. An artist is left out unless most of their year songs are off-taste. `OFF_TASTE_PICKS` names artists who are always listed (the owner's Kero Kero Bonito, Jane Remover and 100 gecs), whatever their genres. Ordered by how often the shown genre (the song's rarest) was picked before, then by rarity of the song's most common genre, then by song count.
  **Ranking order** (artists, albums, genres, discoveries, "who called it first") is `rankingScore` in `wrappedStats.ts`: song count + placement points / `POINTS_PER_SONG_GAP` (200). Equal counts are decided by points, and an artist one song behind only moves ahead with 200+ more points (owner's call: a middle ground, never a plain points sort), so a row can sit above one with a slightly higher count; bars scale to the largest count, not the first row's, and each row shows its points under the count. The main site's Leaderboard is not affected.
  **Month notes**: "Most diverse" (`findDiverseMonth`: fewest songs by the month's top artist, then most artists) is on the Explorer vs. loyalist slide; longest/shortest top 25 by total length are on Time well spent. Both read each month's full list, repeats included.
  **Top 100** (`app/src/lib/wrappedTop100.ts` + `WrappedRanking.tsx`): near the end of the
  slideshow a gate slide asks the person to order their year's monthly lists best to worst
  (drag handle or up/down buttons), saved under
  `top25tracker:wrapped:monthRanking:<year>:<person>`. Each song scores month weight (1.0 best
  month, linear down to `MONTH_WEIGHT_FLOOR` 0.5 worst) x `rankPoints(rank)`, deduped by
  `trackKey` to its best score. `resolveMonthRanking` appends months that appeared after the
  ranking was saved (e.g. December) and marks it incomplete, so the gate asks for an update
  instead of silently placing the new month last. The Top 100 intro slide has "Change ranking" (edit the saved order) and "Reset ranking" (after a confirm, deletes the saved order, so the gate slide asks again). After that, the whole Top 100 is one slide: a scrollable countdown, #100 at the top to #1 at the bottom, with covers on the top 10; it waits for a tap. On the ranking screen, hovering a month card with a mouse shows that month's whole list (rank, cover, artist - title) in a compact panel, beside the list at 1100px+ and over it below that; each card's "All 25" button pins the same panel for touch and keyboard (Escape or its close button closes it). `Cover` lives in `WrappedCover.tsx` so both
  files can use it. Elements marked `data-no-nav` (the #100-#11 scroll box) don't trigger
  tap-to-advance.
- **`app/src/components/PlayableArt.tsx`** + **`app/src/lib/songPlayer.ts`** — the play/stop button on song covers
  in All Songs, Replay, Shared and the Leaderboard's opened rows. The button itself is `PlayButton.tsx`, which the
  Calendar's song rows use on its own. It plays the song from the start in the
  viewer's Spotify app through the same sign-in as Wrapped (`spotify.ts`). `songPlayer.ts` is one shared
  store, so only one song shows as playing. The site isn't told what happens in Spotify itself: a song
  stops showing as playing when it's stopped here, when its length has passed, or when Wrapped or Guess
  the Song plays something (`forgetSong`). `PlayerNotice` (rendered in `App.tsx`) shows why a song didn't
  play, including the "Connect Spotify" prompt; its texts are shared with Wrapped in `spotifyProblems.ts`.
- **`app/src/components/Calendar.tsx`** + **`app/src/lib/releaseCalendar.ts`** — the "Calendar" tab: songs from
  everyone's top 25s placed on their RELEASE date (not the month they were picked), by Days (a month
  grid, Monday first), Months (a year) or Years (every year from the oldest with a song, empty ones too). Each cell shows the song count, the album with the most
  songs, and a strip colored by whose songs they are (`buildArtistColorMap(dataset.people)`, as in
  Compare); the list below shows the clicked cell, or the whole page when nothing is clicked, grouped by
  album with every placement each person gave a song. Spans everyone, with per-person on/off buttons of
  its own, and is in `NO_TOGGLES_VIEWS`. Each song (`trackKey`) appears once, on its earliest release
  date across all versions anyone picked, or the more exact date when one is a prefix of the other. That
  date is worked out from everyone's picks, so hiding a person never moves a song. Songs dated only to a
  month or year get no day/month cell, only the list, with a note saying so; songs with no date are
  counted in a note on Years. `groupByAlbum` joins songs with the same album name when they share a date
  or a main artist (a bonus track can be dated later); the chosen month is stored as `""` while it's the
  newest one, like `useMonthRange`'s open range edges.
- **`app/src/components/GuessTheSong.tsx`** — a view, "Guess the Song": a timed (30s)
  multiple-choice quiz. A random Spotify-matched track from the selected people/time range plays in
  a height-clipped Spotify embed (title/artist hidden), or in the viewer's own Spotify app when they've connected (the same `useSpotifyPlayback` Wrapped uses, with its own on/off setting, paused when the game ends or the tab is left; falls back to the embed if Spotify can't play); 3 fake options prefer the same artist, then
  the same genre, then random. A correct answer scores 10-100 points by time left; wrong/timeout
  scores 0. A game is a fixed number of rounds (5/10/20, picked before starting, persisted under
  `top25tracker:guessRounds`, locked once the game starts), then a "Game over" screen with the score
  and correct count. In `NO_TOGGLES_VIEWS` like Replay/Fight.
- **`app/src/components/PresenceFilter.tsx`** + **`app/src/lib/usePresenceFilter.ts`** — the Shared
  tab's 3 per-person required/any/excluded cycle buttons; see the `Shared` entry above for the full
  behavior. `usePresenceFilter(people)` owns the persisted `{ [person]: PresenceRequirement }` record
  and exposes `requirementFor`/`cycle`/`presenceMap` (the last one is what gets passed straight into
  `songsByPresence`/`sharedSongArtistTotals`/`sharedSongsForArtist` in `stats.ts`) - `PresenceFilter.tsx`
  itself is presentational only, rendering one button per person and calling `onCycle(person)` on click.
- **`app/src/components/Top25Fight.tsx`** — a 6th view, "Top 25 Fight": a head-to-head game, not a
  stats view. Two sides (Side A / Side B), each independently set to any of `dataset.people` via a
  plain `<select>` (can even both be the same person - not blocked, since nothing about the pairing
  logic requires two different people), each draw one random track from that person's own pool
  across their ENTIRE history (every month, not scoped to the active global person/date range the
  rest of the app uses - this view intentionally ignores all of that, same spirit as Replay ignoring
  the artist-identity toggles). **The pool for each side is filtered down to only tracks with a
  `spotifyId`** before a single random pick is ever made ("if the song is not on spotify, the song
  isnt displayed, only spotify songs can be in the game" - the project owner's own spec) - a
  `spotify:local:...` row with no streaming match is excluded from the draw entirely, not
  re-rolled-around per pick. Verified against the real dataset that every person still has hundreds
  of Spotify-eligible tracks (1246/1287/561 of Kazimir UH2O/delsix/hryash's respective totals), so the
  pool is never thin enough in practice to make the random draw feel repetitive. Each round renders
  both tracks as side-by-side cards, each with the same real, playable Spotify `<iframe>` embed
  Replay.tsx's own `SpotifyEmbed` uses (duplicated locally here rather than extracted into a shared
  component - it's a small, stable 15-line wrapper and the two call sites have different enough
  surrounding layout/behavior - e.g. Fight always renders both embeds eagerly since there are only
  ever 2 on screen at once, unlike Replay's deliberate click-to-load gating for up to 25 cards a
  month - that sharing it would be a premature abstraction for a wrapper this small). Clicking either
  card's "This one wins" button awards that side 1 point and immediately draws a fresh random pair
  for the next round; first side to reach `WIN_SCORE` (30, per the project owner's own spec) stops the
  draw and shows a winner banner with the final score and a "Play again" button that resets both
  scores to 0 and redraws. The whole match (`scoreA`/`scoreB`/`round`/the current pair) is persisted
  via `usePersistedState` under `top25tracker:fight:state` (plus `top25tracker:fight:personA`/`personB`
  for the two side selections) so a refresh mid-match doesn't lose progress, same convenience
  reasoning as every other persisted UI preference in this app - not something that needs to survive
  across browsers/devices, purely a per-browser convenience. Switching either side's person mid-match,
  or changing the time range (see below), does NOT auto-restart the match or redraw the current pair
  (editing a control shouldn't silently discard an in-progress game) - instead a small inline hint
  appears prompting "Restart match" once anything about the setup has actually changed, tracked by a
  plain (unpersisted) `configChanged` flag that resets on an actual restart. This view is in
  `NO_TOGGLES_VIEWS` (`App.tsx`) alongside Replay - it plays raw individual `Track`s head-to-head,
  never aggregates by `scoringArtists`, so the linked/producers/duos/include-duplicates toggles have
  nothing to affect here either.
  **Also has its own time-range picker**, reusing the same `useMonthRange`/`RangePicker` control
  Leaderboard/Timeline/Compare already use, under its own `"fight"` persistence key. Since Side A/B
  can each be any person, the range has to cover whichever combination is picked, not just one
  side's own history - so it spans everyone the same way Compare's own range does
  (`sortedMonths(dataset, undefined)`, the all-people union of months), not a single person's
  `availableMonths` the way Leaderboard/Timeline's per-person range does. `spotifyEligiblePool` takes
  an optional `startMonth`/`endMonth` (same inclusive "YYYY-MM" convention as `StatsOptions`) and
  drops a month outside the range from the draw pool entirely, the same way it already drops a track
  with no `spotifyId` - a narrowed range can legitimately leave one side with zero eligible tracks
  (e.g. picking delsix vs. hryash and restricting to before Nov 2024, when hryash's data starts), which
  surfaces as the pre-existing "no Spotify match to play" message rather than a crash, verified
  directly against the real dataset's per-person start months.
- **`app/src/components/RankFilter.tsx`** + **`app/src/lib/useRankFilter.ts`** — the Leaderboard's
  Top 1/3/5/10/25 buttons: a segmented control (`role="radiogroup"`, styled like Compare's mode switch
  - one pill-shaped container, one filled/active button at a time) that acts as a true radio group,
  unlike the genre filter's checkboxes. `StatsOptions.maxRank` (consumed in `allTracks`, applied before
  any artist-level processing since rank is a whole-TRACK property, not a per-artist one like
  `genreFilter`) drops any track whose `rank` is greater than the selected number entirely - picking
  "Top 5" means an artist's count only includes tracks that were placed at #1-5 in whatever month they
  appeared, not "this artist had a #5 song somewhere, so count everything they have." A song ranked
  #12 that month is simply excluded, even for an artist who also has a #3 song - this is a per-track
  cutoff, not a per-artist qualifying filter. The "Top 25" button is the default/unfiltered state - the
  UI translates it to `maxRank: undefined` rather than the literal number 25. As of now every month in
  the data has exactly 25 tracks (the two earlier overflow cases - Kazimir UH2O's `2022-10` and
  delsix's `2023-04` - have both since been cleaned up, see the data-layout quirks note below), so this
  distinction is currently a no-op either way - but keep the `undefined` convention regardless, since
  a future month with more than 25 tracks is a real possibility this filter has to handle correctly
  (passing a literal `maxRank: 25` would incorrectly drop any such track), not a historical artifact to
  special-case around. Persisted per person via `usePersistedState`,
  defaulting to 25 (unfiltered), same convention
  as the genre filter. The per-artist drill-down (`tracksForArtist` call in `Leaderboard.tsx`) takes the same
  `combinedOptions` as the artist's total, genre filter included, so it lists exactly the songs behind
  that number (owner's call; `sharedSongsForArtist` does the same on the Shared tab). `AllSongs.tsx`'s own "Filters" panel reuses both `RankFilter`/
  `useRankFilter` directly under an `"allSongs"` persistence key, separate from Leaderboard's
  per-person one - see that component's own CLAUDE.md entry above for how it composes with its other
  filters.
- **`app/src/components/EraFilter.tsx`** — a small, flat checkbox-list filter for the All Songs tab's
  release-year/decade filtering, deliberately NOT a reuse of `GenreFilter`'s recursive tree (a release
  year/decade has no parent/child relationship to nest the way a genre subgenre does - "2016" isn't a
  parent or child of any other year). Imports `GenreFilter.module.css` directly for its visual shell
  (`.wrap`/`.headRow`/`.label`/`.bulkActions`/`.grid`/`.checkboxLabel`/`.checkbox`) rather than
  duplicating that CSS - same "borrow the module instead of copying it" precedent `AllSongs.tsx`
  itself already set for `Leaderboard.module.css`'s song-row grid. Takes a `buckets: string[]` prop
  (the caller computes which years/decades actually appear in the current, already genre/rank-filtered
  track list) plus `selected`/`onToggle`/`onSelectAll`/`onSelectNone`, mirroring `GenreFilter`'s prop
  shape even though there's no cascade-to-descendants behavior needed here. `AllSongs.tsx` renders two
  independent instances (one for years, one for decades) rather than a single mode-switched filter,
  since both are simultaneously-applicable narrowing filters here, not two views of the same row
  grouping the way Leaderboard's Years/Decades MODE is.
- **`app/src/components/ArtistFilter.tsx`** — a searchable multi-select checklist (search box +
  checkbox list + removable chips) for the All Songs tab's artist filter, reusing
  `Compare.module.css`'s `.picker`/`.searchRow`/`.search`/`.toggleButton`/`.optionList`/
  `.optionLabel`/`.checkbox`/`.optionName`/`.optionCount`/`.chips`/`.chip`/`.chipX` styles directly
  rather than duplicating Compare's own artist-picker CSS - same scale reasoning Compare's picker was
  built for (artist counts run into the hundreds, unlike genre's ~19 fixed checkboxes). Takes an
  `options: Array<{ name, count }>` prop (sorted by count descending, same "most relevant first"
  convention Compare's own `combinedArtistTotals` sort uses) plus `selected`/`onToggle`/`onClear`.
  **Deliberately inverts the genre filter's "empty Set = show nobody" convention**: here an empty
  `selected` Set means "no artist filter at all" (show everyone), since this is a search-to-narrow
  picker that naturally starts with nothing checked, not a pre-populated "everything selected, uncheck
  what you don't want" list the way `GenreFilter` is - `AllSongs.tsx` is the one that interprets
  `selected.size === 0` as "don't filter" when building the options object it passes to `allTracks`,
  this component itself has no opinion on that distinction, it just reports which names are checked.
- **`app/src/lib/useWeightByRank.ts`** + the "Weight by placement" `ToggleCheckbox` next to
  `RankFilter` in `Leaderboard.tsx` — an opt-in (default OFF), per-person-persisted checkbox that
  switches the leaderboard from flat "1 point per song" counting to `rankPoints(rank)` (`stats.ts`): a
  smooth, front-loaded curve (exponential decay down to a floor, `floor + (max-floor)*decay^(rank-1)`,
  anchored so rank 1 = 100 pts and rank 5 = 50 pts) rather than a flat count, so a #1 placement is
  worth far more than a #25 one without the curve being a hard cliff - the project owner's own example
  numbers (top 25 ~10, top 20 ~12.5, top 15 ~15, top 10 ~25, top 5 ~50, top 1 ~100) were the anchors
  this was fit against. `StatsOptions.weightByRank` is consumed inside `allTracks` itself: every track
  in its output now carries a `points` field (`rankPoints(track.rank)` when the option is on, else a
  flat `1`), and every summation in `stats.ts` that used to add a flat `1` per track/match now adds
  `track.points` instead - `artistTotals`, `artistMonthCounts`, `genreTotals`, `genreMonthCounts` (all
  consumed by Leaderboard/Timeline, in both their artists and genres modes) - so turning the checkbox on
  reshuffles rankings (an artist who charts #1-3 often can overtake one with a higher flat count but
  lower average placement) while every other toggle/filter (range, genre filter, rank filter, dedup)
  still composes with it normally, since it's just another multiplier on the same per-track loop.
  **Deliberately NOT wired into the Shared tab or Compare** (`sharedSongArtistTotals`,
  `personArtistSummaries`/`cumulativeArtistSeriesByPerson`, `personGenreSummaries`/
  `cumulativeGenreSeriesByPerson`) - a shared song was ranked differently by each of the three people,
  so "its placement" has no single meaning the way it does on a per-person Leaderboard row; those
  call sites simply never pass `weightByRank` through (their own `options`/`genreOptions` objects never
  set it), so `track.points` is always the flat `1` there regardless of the Leaderboard checkbox's
  state - this was an explicit scoping decision, not an oversight. `StatsRow`'s "Top artist" tile
  switches its detail text from "`N` songs" to "`N` pts" (rounded) when `options.weightByRank` is on,
  since the underlying `ArtistTotal.total` is now a fractional point sum, not a song count, in that
  mode - same reasoning, the Leaderboard row's own value column shows "`N`pts" instead of a plain
  integer when the checkbox is on. `ArtistTotal` also carries a `count` field alongside `total` -
  the plain integer number of qualifying track occurrences, computed in the same pass as `total` in
  `artistTotals` (and mirrored as `total` itself in `sharedSongArtistTotals`, which never weights) -
  so when weighting is on, both the leaderboard row value and the `StatsRow` "Top artist" detail can
  show "`N`pts (`count`)" (e.g. "2413pts (73)"), since a bare points figure alone doesn't communicate
  how many actual songs are behind it. Chose parentheses over brackets for this - reads as "here's the
  points, and by the way here's the song count" rather than brackets' more footnote-like connotation.
  The leaderboard row's value column width switched from a fixed pixel size to `max-content` in the
  CSS grid (both desktop and the `560px` mobile breakpoint) to accommodate the now-variable-length
  string without clipping or wrapping. Verified directly against the real dataset: turning the checkbox on
  for delsix reshuffles the top 5 (Logic overtakes Eminem, J. Cole enters the top 5) while the total
  artist count stays identical (439 either way - weighting changes ORDER and VALUE, never which
  artists qualify at all), and the sum of a drilled-down artist's own song points exactly matches
  their leaderboard total to the cent, confirming `StatsRow`/the row list/the drill-down all stay in
  sync off the one shared `combinedOptions` object the same way `maxRank`/`genreFilter` already do.
- Styling is CSS Modules per-component, with design tokens (colors, surfaces) as CSS custom properties
  in `src/index.css`, following the project's dataviz skill palette for both light and dark mode.
- **`app/src/lib/usePersistedState.ts`** — `usePersistedState`/`usePersistedSetState` wrap `useState`
  with a `localStorage` round-trip (no cookies/server — this is purely a per-browser UI convenience).
  Used for the active person, active view, the "include duplicates", "Show linked artists",
  "Show band members", "show producers", and "show duos" checkboxes, and the Timeline's selected-artist set. The Timeline's
  selection is persisted **per
  person** (key includes the person name) since each person has a different artist pool. A stored
  person/view can go stale (dataset changes, old build) — `App.tsx` validates against
  `dataset.people`/the known view ids and falls back rather than rendering garbage; don't assume a
  value read back from storage is still valid.

### Scoring rules (per the project owner — not derivable from the data itself)

- Each track in a monthly top-25 list contributes to its artist's count/score for that month. Rank
  position (1–25) matters for "best of" framing but a track counts even at #25.
- **Features count**: if a track has a featured artist (e.g. "feat. X" in the title, or a secondary
  name in the artist field), the featured artist gets a full point too — same as the primary artist.
- **Misspelling correction** (always on, build-time): Spotify's own catalog occasionally credits an
  artist under a typo'd or malformed spelling (not a deliberate alias — just bad metadata on their
  end). These merge silently into the correctly-spelled name via `SPOTIFY_MISSPELLINGS` in
  `artistAttribution.ts` (checked before `ARTIST_ALIASES`, so a misspelled alias still resolves
  correctly). Current cases: "Kill Bill the Rapper" (missing colon, wrong case) → "Kill Bill: The
  Rapper"; "RAP FERRERIA" (typo'd/all-caps) → "R.A.P. Ferreira"; "KA" (all-caps, used on a few feature
  credits) → "Ka" (the dominant spelling on his own tracks); "Alchemist" (missing "The", used on a
  handful of credits) → "The Alchemist"; "Laurie Bird" and "NSB Archive" → "Natural Snow Buildings"
  (Spotify mislabels this project under a member's name and under a separate catalog/archive entry —
  not a small typo like the others, but the same class of fix: credited wrong on Spotify's end, not a
  real alternate identity); "Sickboyrari" and "BLACK KRAY AKA SICKBOYRARI" (two differently malformed
  spellings of the same artist — the second is the all-caps local-file credit on hryash's "GOTH LUV"
  tracks) → "Black Kray". Add new ones here as they're spotted — there's no automatic way to detect
  a mislabeled artist name,
  so this is manual, same as the other tables here.
- **Alias merging** (always on, build-time): if the same real person has released music under more
  than one artist name (a rename, a side project that's really just them, an "FKA"), every alias
  should count toward ONE canonical name in the stats — don't let someone's songs get split across
  multiple "artists" just because the CSV credits them under whichever name was current at release
  time. Current cases (see `ARTIST_ALIASES` in `artistAttribution.ts`): "Milo" is an earlier stage name
  for the artist now credited as "R.A.P. Ferreira"; "Tariq Trotter" is Black Thought's government
  name, used interchangeably by Spotify; "No Malice" is an alias Clipse's Malice has also recorded
  under (added proactively — doesn't appear in the data yet, but will merge correctly whenever it
  does); "By Storm" is a rename/relaunch of the same group now credited as "Injury Reserve" (always
  co-credited together on every track, never shows up alone — an unambiguous rename, not a distinct
  project, so it's here rather than in the opt-in `LINKED_ARTISTS` table). If a track credits two
  aliases of the same person together (this happens — e.g. a track
  crediting both "Milo" and "R.A.P. Ferreira"), that's still one point for that person, not two. This
  table is reserved for an unambiguous rename of the SAME stage identity — a softer case (a genuinely
  different PROJECT name for the same person, or a band's key member) is a judgment call instead and
  belongs in the opt-in `LINKED_ARTISTS`/`BAND_MEMBERS` tables described below, not here.
- **Group/duo attribution** (always on, build-time): if a track is credited to a duo/group whose
  individual members also have independent solo careers, and the track credit does NOT separately
  name those members, each member individually gets a full point in addition to (or standing in for)
  the group credit. Canonical example from the owner: a track credited to "Armand Hammer" (the duo)
  with no separate mention of billy woods or E L U C I D should award a full point to both billy woods
  and E L U C I D individually. Current entries in `GROUP_MEMBERS` (`artistAttribution.ts`): Armand
  Hammer, Run The Jewels, Bad Meets Evil, The Roots (only its MC Black Thought — it's had a large,
  shifting lineup over the years, unlike the clean duos), Clipse, Black Star, Gang Starr, Mobb Deep,
  Outkast, Smif-N-Wessun, KIDS SEE GHOSTS (Kanye West and Kid Cudi's duo project). This mapping is not
  in the CSVs and needs manual upkeep as new groups/duos show up.
- **Two opt-in identity toggles for judgment calls** (runtime, tables in
  `src/lib/relatedProjects.ts`, applied by `applyOptionalIdentities` in `stats.ts`, which both
  `allTracks` and `songsByPresence` call). They are deliberately different mechanisms, decided by the
  owner after trying both on everything: the old all-merge version hid project rows, and the later
  all-add version showed the same music up to three times (Phil Elverum + Mount Eerie + The
  Microphones; Chino Moreno + Deftones + Team Sleep).
  - **"Show linked artists"** (`showLinkedArtists`, default ON, `LINKED_ARTISTS`): one person's own
    music released under different project names. MERGES: each project name is replaced by the
    person's name, so one row instead of several. Only case: "Phil Elverum" ⟵ Mount Eerie + The
    Microphones (his main recording project, renamed partway through his career). A renamed stage
    identity that's certain (Milo → R.A.P. Ferreira) is an always-on `ARTIST_ALIASES` entry instead.
  - **"Show band members"** (`showBandMembers`, default OFF, `BAND_MEMBERS`): a band's key member who
    also has other projects. ADDS the person as an extra credit alongside the band, which keeps its
    own row. Cases: "Mark Kozelek" ⟵ Red House Painters + Sun Kil Moon; "Chino Moreno" ⟵ Deftones +
    Team Sleep; "Hayley Williams" ⟵ Paramore (so her features outside the band roll up with it);
    "Josh Homme" ⟵ Queens of the Stone Age + Kyuss; "Zach Hill" ⟵ Team Sleep + Death Grips. A band
    can belong to more than one person (Team Sleep → Chino Moreno AND Zach Hill), so `bandMembersFor`
    returns an array.
  Merging runs first, then band members are added; a `Set` keeps any name from being credited twice
  on one track. Verified on delsix: linked on → Phil Elverum 41, no Mount Eerie/The Microphones rows;
  band members on → Chino Moreno 22 alongside Deftones 20 and Team Sleep 2.
- **"Show producers" toggle** (opt-in, runtime, **default OFF** — `showProducers` in `src/lib/stats.ts`): adds a point
  for everyone who produced a hip-hop song (`Track.producers`, from Genius), on a row of its own, e.g. "Kanye West
  (producer)" next to "Kanye West", shown with a small "producer" tag (`ArtistName.tsx`). Self-produced songs count for
  both rows (owner's call). People who only produce (`KNOWN_PRODUCERS`) never count as artists, on or off, because Spotify
  credits them on some songs and not on others. Someone who is the only credited artist on their own music (J Dilla,
  Nujabes) or who also raps or sings (El-P, RZA) stays out of that list and counts as both. Aliases used only for
  producing (Metal Fingers, randomblackdude, dj blackpower) are merged in `producerCredits.ts`. The "Unique artists" and
  "Top artist" tiles, Wrapped and the API never count producers. Never touches `creditedArtists`.
- **"Show duos" toggle** (opt-in, runtime, **default OFF** — `showDuos` option in `src/lib/stats.ts`):
  since a group/duo's members already get full credit via `GROUP_MEMBERS` expansion (see "Group/duo
  attribution" above), the group's OWN name showing up as a separate leaderboard/timeline entry too is
  additional/optional context rather than new information - OFF hides the group name itself (e.g.
  "Armand Hammer", "Clipse") while its members (billy woods, E L U C I D, Pusha T, Malice, ...) keep
  their points exactly as before; ON shows the group as its own entry too, as it always did before this
  toggle existed. `Dataset.groupNames` (populated in `buildData.ts` from `Object.keys(GROUP_MEMBERS)`)
  is what lets the frontend know which `scoringArtists` entries are group names without re-deriving the
  build-time table - if you add a new entry to `GROUP_MEMBERS`, it's automatically covered by this
  toggle too, no separate list to update. Like the other runtime toggles, never touches
  `creditedArtists`.
- **"Include duplicates" toggle** (`includeDuplicates` option throughout `src/lib/stats.ts`): when off,
  a song that one person picked in more than one month counts once for that person (dedup is keyed
  by person + `trackKey`, so an all-people call still counts a song once per person who had it), toward its
  BEST-RANKED occurrence (lowest rank number = best placement) - not its first chronological
  occurrence, which is what an earlier version of this toggle incorrectly did. This matters for
  `weightByRank`: a song first picked at #20 then re-added later at #2 should score like a #2 pick,
  not a #20 - `dedupeToBestOccurrence` (the private helper `allTracks` calls) now keeps whichever
  occurrence has the lower `rank`, not whichever sorts first by month. "The same song" is still
  matched via `trackKey` (normalized title + credited-artist list), not raw title equality -
  Spotify/Exportify re-releases the same recording under multiple catalog titles (e.g. `"X - Single
  Version"` vs `"X"`, `"X - 2005 Remaster"`), and those must still collapse together or the toggle
  undercounts. `normalizeTitle` in `stats.ts` strips a known, narrow set of trailing release-tag words
  (version/edit/edition/remaster + a descriptor like year/explicit/album/single/radio/extended/
  deluxe/tv/digital/mono/stereo) — it deliberately does NOT strip "(Remix)", "- Live", or other
  suffixes that denote an actually different recording someone chose on purpose, and never touches
  "(feat. ...)". If a future CSV introduces a new re-release tag style that isn't collapsing
  correctly, extend the descriptor/noun word lists there rather than loosening the match to something
  broader (a false merge of two genuinely different songs is worse than missing an exotic tag).
  **The surviving track also carries an optional `firstMonth` field** - the song's TRUE earliest add
  month, independent of which occurrence won on rank - present only when it differs from the
  surviving track's own `month` (the best occurrence's month, kept as `month` so per-month aggregates
  like `artistMonthCounts`/cumulative series still attribute the point to the month it was actually
  scored in). Every `firstMonth`-computing person summary (`personArtistSummaries` and its genre/era/
  duration/album siblings, which feed Compare's "since <month>" labels) reads `track.firstMonth ??
  track.month` rather than `track.month` directly, specifically so "since" still reflects when a
  person truly first got into something, even though the kept occurrence's `rank`/`points` reflect
  their best-ever placement of it. `tracksForArtist`/`tracksForGenre`/`tracksForEra`/
  `tracksForDuration`/`tracksForAlbum` (Leaderboard's "show me the songs" dropdown) pass this
  `firstMonth` straight through too - the dropdown's Date column and sort key display/sort by
  `track.firstMonth ?? track.month` (the true earliest add), while the # column keeps showing
  `track.rank` (the best placement) - so with duplicates excluded, a re-added song's row correctly
  shows BOTH its original add date and its best-ever rank side by side, rather than conflating the
  two into one occurrence's values. Verified against the real dataset: delsix's "The Ringer" (first
  added 2022-07 at #20, re-added 2022-09 at #10 and 2022-10 at #14) now surfaces as `rank: 10`,
  `month: "2022-09"`, `firstMonth: "2022-07"` with duplicates excluded - the Date column shows Jul
  2022, the # column shows #10, and `personArtistSummaries`' "since" for Eminem still reads Jul 2022,
  not Sep 2022. Shared's own song list (`SharedSong.appearances`) is a completely separate data path
  (built in `songsByPresence`, not via `allTracks`) and was never affected by this - `includeDuplicates`
  has always been inert there, since a shared song already appears exactly once regardless (see that
  entry above).
- **`app/src/lib/trackDisambiguation.ts`** — the inverse problem from the above: a hand-maintained
  exception list for the rare case where two GENUINELY DIFFERENT recordings happen to share both a
  title and a credited-artist list, which `trackKey` would otherwise incorrectly treat as "the same
  song" and silently drop one of them when "include duplicates" is off. `DISTINCT_RECORDING_ISRCS` is
  a `Set<string>` of ISRCs (not title/album, since those can coincidentally repeat too, and not
  Spotify ID since a locally-matched `spotify:local:...` row has none) - any track whose ISRC is in
  this set gets that ISRC folded into its `trackKey`, so it stops colliding with the other
  same-titled/same-artist track. Deliberately a narrow, explicit exception table rather than a general
  change to `trackKey` (e.g. always matching on ISRC, or on title+artist+album) - ISRC/album aren't
  safe to use unconditionally because a genuine RE-RELEASE of the same song (what the bullet above is
  about) can legitimately get a new ISRC or move to a different album, and that case must still
  collapse together, not split apart. Only add to this table when an identical-title collision between
  two provably different recordings actually turns up, the same way `SPOTIFY_MISSPELLINGS`/
  `ARTIST_ALIASES`/`GROUP_MEMBERS` only grow when a real case is spotted. Current case: delsix's
  "Outside" by Lupe Fiasco appears twice - 2023-07 (ISRC `USVCQ2300006`, album "Outside") and 2024-07
  (ISRC `US5KD2400018`, album "Samurai") - two different songs that happen to share a title and
  artist, not a re-release of one song; verified against the real dataset that both now count under
  "include duplicates off" (previously the 2024-07 one was silently dropped as if it were a repeat of
  the 2023-07 pick).
- **`app/scripts/releaseDateCorrections.ts`** — same class of problem as `SPOTIFY_MISSPELLINGS`
  (`artistAttribution.ts`), but for a track's `Release Date` instead of artist name: Spotify's catalog
  is occasionally just wrong about when an album actually came out (e.g. crediting a later reissue
  date instead of the original release). `RELEASE_DATE_CORRECTIONS` is keyed by artist + ALBUM title
  (not per-track) since a release date is a property of the whole album - one entry corrects every
  track Spotify credits to that artist/album combo. Applied in `buildData.ts` at parse time (before
  `scoringArtists` resolution, so it's keyed on the raw first `creditedArtists` entry, same convention
  as `SPOTIFY_MISSPELLINGS`), baked into `data.json` like every other build-time correction table here
  - every consumer (Leaderboard/Timeline/Replay's Years/Decades mode, Replay's release-date card meta
  line, etc.) sees the corrected date automatically, with no runtime-side awareness needed. Only grows
  when a real case is confirmed wrong, same discipline as the other hand-maintained tables in this
  file. Current cases: Bark Psychosis's "Codename: Dustsucker" - Spotify lists 2005-04-19 (a
  later/wider reissue date), corrected here to the album's true 2004-09-01 release date; Natural Snow
  Buildings' "The Winter Ray" - Spotify lists 2024-06-04 (a streaming-upload date, decades off),
  corrected to "2004-12" - month-only precision (no day), since the exact release day isn't known;
  Black Kray's "GOTH LUV" - the two `spotify:local:...` tracks on hryash's Nov 2026 list for this
  album have no streaming match at all, so Spotify's catalog has no release date for them to even be
  wrong about (`row["Release Date"]` is empty) - corrected to the album's true 2014-01-16 release
  date, keyed on the raw local-file credit "BLACK KRAY AKA SICKBOYRARI" (not the canonical "Black
  Kray" that credit resolves to via `SPOTIFY_MISSPELLINGS`), same pre-resolution keying convention as
  the "NSB Archive" case; al.divino's "Monumentality"/"Facemelt"/"KING MIDAS" - same situation as
  "GOTH LUV" (every track on these three albums on Kazimir UH2O's Nov 2026 list is a
  `spotify:local:...` row with no streaming match, so there's no release date to be wrong about) -
  corrected to each album's true release date (Monumentality 2018-04-12, Facemelt 2020-07-18, KING
  MIDAS 2019-06-19), keyed on the raw credited spelling each album's rows actually use ("Al.Divino"
  for Monumentality/Facemelt, "al.divino" for KING MIDAS - both resolve to the same canonical
  "al.divino" via `SPOTIFY_MISSPELLINGS`, but this correction lookup runs before that resolution).
  `formatReleaseDate`/`releaseYear` (`releaseEra.ts`) both already handle a `"YYYY-MM"` value with no
  day (same lower-precision convention Spotify's own catalog uses for some releases), so this needed
  no further code changes - "Dec 2004" renders correctly and it still buckets into the "2000s" decade.

## Data layout

```
top25/csv/<person>/<YYYY>-<MM>.csv
```

e.g. `top25/csv/delsix/2024-04.csv` for the user's April 2024 top 25. One file per person per month —
this is an enforced naming convention, not something to detect. Three person folders exist today:
`delsix` (the project owner), `hryash`, and `Kazimir UH2O` (note the space in that folder name — it's
a valid person identifier, not a typo; code must not assume folder names are single tokens or lack
spaces). Code that discovers/parses these files should treat the folder name under `csv/` as an opaque
person identifier, never hardcode a specific name, and should get the month/year for a file **from its
filename**, never from any in-file "Added At"/date column — tracks get retroactively re-added (e.g.
swapping a single for the album version after it releases, or re-adding after an accidental removal),
so a track's add timestamp does not reliably reflect which month's top-25 list it belongs to. The
filename (i.e. which list it was placed in) is the source of truth for month attribution.

This convention was established by migrating from each person's original free-form export filenames
(inconsistent "Top 25 (Month Year).csv" / "Top_25_(Month_Year).csv" / "Apr25.csv" / "April_2023.csv"
styles, decorative suffixes like "_ANNIVERSARY"/"_ITS_BEEN_4_YEARS_BABY", a "Jule" typo for July, and
even Cyrillic-prefixed filenames for one person). Some of delsix's months had been exported twice by
different tools as redundant re-exports of the same 25 tracks (different columns, same songs) — those
extras were deleted, keeping one canonical file per month; hryash and Kazimir UH2O had no such
duplicates, only renames. As of now every person has a file for every month, July 2022 through
September 2025 — three of Kazimir UH2O's months (`2023-10`, `2024-04`, `2026-01`) were initially
missed on disk and added later under their original free-form names, then renamed to the convention.
Two months briefly had more than 25 tracks, both since cleaned up by the project owner (as of now
every month in the dataset has exactly 25):
Kazimir UH2O's `2022-10` had 27 - two of those (Cordae's "All Alone" and Boldy James's "Terms And
Conditions", both released well after October 2022 despite their `Added At` timestamps claiming that
month) turned out to be stray/misplaced rows rather than genuine October 2022 picks, and were removed.
delsix's `2023-04` had 26 for an unrelated reason - its #1 slot was a joke entry ("18" credited to
"Kazimir UH2O", clearly not a real pick), also removed, with every other track's rank shifting up by
one. Neither removal was this assistant inferring a fix on its own - both were the project owner's own
explicit call about their own data; don't assume a track with an odd `Added At` date, or a joke-looking
title, should be removed without that kind of explicit confirmation first. Don't assume every month
will always have a file for every person going
forward though — a gap can still be real (someone skipped a month) rather than something merely
forgotten on disk; if a month is missing, worth asking rather than assuming either way.
**New monthly files should be added directly as `YYYY-MM.csv`** to keep this consistent going forward —
don't reintroduce free-form naming for any person.

Note: filenames (and in-file `Added At` columns, where present) can carry dates in 2026 and later —
this is placeholder/test data reaching into the future, not a bug to "fix" to the current date.

### CSV schema

The canonical files are all Spotify/Exportify-style exports — header starts `Track URI,ISRC,Track
Name,Album Name,Artist Name(s),Release Date,Duration (ms),Popularity,Explicit,Added By,Added
At,Genres,Record Label,Danceability,Energy,...`. Rank/position is implicit in row order (row 1 = #1),
not a column. Multi-artist credits are **semicolon**-separated in `Artist Name(s)` (e.g.
`"Eminem;Dido"`) — parse with a real CSV parser regardless, since other fields (Genres, Track Name)
can contain commas.

- **A small number of real artist names contain a literal `;` as part of the name itself**, which
  collides with that same delimiter — `buildData.ts`'s `ARTIST_NAMES_WITH_SEMICOLON` is a
  hand-maintained exception set (same discipline as `SPOTIFY_MISSPELLINGS`/`ARTIST_ALIASES`/
  `GROUP_MEMBERS`, but checked by `splitArtists` itself, before the `;`-split, rather than after —
  this is about preventing an incorrect split, not correcting a name once one's already been
  isolated) matched against the raw `Artist Name(s)` field exactly, before splitting. Current cases:
  "Steins;Gate" and "Steins;Gate 0" (the visual novel/anime franchise and its spinoff's actual artist
  credit on their soundtracks) — without this, they silently split into two bogus artists each
  ("Steins" + "Gate", "Steins" + "Gate 0"). Only add a name here when it's confirmed to be the WHOLE
  credited string for that row (never combined with another artist in the same field) — this is an
  exact-match check, not a prefix/suffix one, so a future case where this name is credited alongside
  someone else would need a different fix. Both are classified `["Electronic"]` in `ARTIST_GENRES`
  (`artistGenres.ts`) — the OST (composer Takeshi Abo) is consistently described as electronic/techno
  with orchestral elements (e.g. Discogs files it under Electronic/Score/Soundtrack), and "Gate of
  Steiner" specifically, the one track of theirs in this dataset, is described the same way — no
  more specific subgenre here fit well enough to justify adding one over the existing "Electronic"
  major genre.
- Can contain `spotify:local:...` URI rows for locally-matched files (no streaming ISRC) — these rows
  have empty ISRC and empty audio-feature columns; handle as valid tracks with missing metadata, not
  as errors.
- Don't assume every future monthly file will match this exact header forever (different export tools
  were used historically — see migration note above). Detect the schema from the header row rather
  than hardcoding column positions, and treat an unrecognized header as a signal to fall back to a
  more lenient parser rather than crashing.
