# "Top25 Wrapped" — 2026 year-end feature plan

Status: **v1 built** (2026-12-09), at `/#/wrapped` (hidden, not in the nav) — code in
`app/src/lib/wrappedStats.ts` and `app/src/components/Wrapped.tsx`. Numbers update by
themselves once December's CSVs land.

Built: top/discovery/album/genre/subgenre/decade stats, #1 hall of fame, favorite song per
release month, adventurous vs. loyal month, longest streak, one-month wonder, shared with
each friend + with everyone, who called it first, taste overlap %, summary card, and the
auto-generated Top 100 (see below).

Not built: "vs last year" for genres (artists only), biggest rank swing, the Top25Fight
nod. The Top 100 is per person only; a combined all-3 Top 100 is not built.

Decided: "shared with" = this person's 2026 picks that the friend had at ANY point, not
only in 2026. Linked artists ON (Mount Eerie/The Microphones count as Phil Elverum),
band members OFF, producers and duos OFF.

Top 100 as built (`app/src/lib/wrappedTop100.ts`, `WrappedRanking.tsx`): the person ranks
their monthly lists best to worst (one ordering of ~12 lists, not every song), saved in
localStorage per person and year. Score = month weight (1.0 for the best month, linear
down to 0.5 for the worst) x `rankPoints(rank)`; a song picked in several months keeps its
best score. A month added after the ranking was saved (December) asks for a re-rank.

The rest of this file is the original plan, kept for reference.

## Concept

A Spotify-Wrapped-style year-end reveal, per person, built entirely from existing
`data.json`/`stats.ts` — no new data collection needed, just new aggregations + a
presentation layer. Reuse `Replay.tsx`'s card/animation language for the reveal
(it's already tuned for "show one thing at a time").

## Known numbers so far (computed 2026-12-02, partial year)

- delsix: 275 unique songs in 2026
- hryash: 273 unique songs in 2026
- Kazimir UH2O: 245 unique songs in 2026
- Songs shared by **all 3** people at some point in 2026: **8**
  1. "Demons" — A$AP Rocky
  2. "The Giver" — MAVI
  3. "Can I Have You for Myself?" — By Storm, Injury Reserve
  4. "Stay Sane" — Pink Siifu
  5. "Upper Room" — Akai Solo, Armand Hammer
  6. "She Swear I'm Colorblind (feat. Billy Woods)" — billy woods, Kenny Segal, Open Mike Eagle
  7. "Standing By The 260" — Cities Aviv
  8. "Trying to Remember What I Aimed At" — Kenny Segal, Open Mike Eagle

These will shift as more of December's lists come in — recompute on the day, don't reuse
these exact numbers/lists as final.

Decision: present this as a highlight/garnish stat ("only 8 of ~300 picks made every
list"), not the centerpiece. Pair it with a looser "shared by any 2 of 3"
(`PresenceFilter`'s `any` presence level via `songsByPresence`) for a bigger, more
browsable shared-songs list alongside the rare "all 3" one.

## Stat list

### Per-person (core tier)
- Top artist / genre / song of the year (via `artistTotals`/`genreTotals` scoped to
  `startMonth`/`endMonth` = the year)
- "vs last year" delta for top artist/genre rank — **needs a new helper**: run
  `artistTotals`/`genreTotals` for this year and last year separately, diff rank
  positions
- Total songs picked, unique artists (trivial from existing per-person year-scoped data)
- Most "loyal" month vs. most "adventurous" month — fewest vs. most new-to-them artists
  that month — **needs a new helper**: track running artist-seen-set per month, count
  first-time artists per month
- Rank-#1 songs across the year, listed as a mini hall-of-fame (`tracksForArtist`-style
  filter on `rank === 1`, trivial)
- "Earliest adopter" — artist this person picked before either friend did this year —
  **needs a new helper**: compare each person's first-appearance month for a shared
  artist across people
- Longest streak — consecutive months with the same artist present in top 25 — **needs a
  new helper**, not in `stats.ts` yet
- Biggest rank swing — artist's largest jump in `rank` between two consecutive months
  they appeared — **needs a new helper**
- "One-hit wonder" artists — appeared in exactly one month all year — easy from existing
  per-artist per-month data

### Cross-person tier (the part Spotify can't do)
- All-3 shared songs this year (done above, see numbers)
- Any-2-of-3 shared songs this year (`songsByPresence` with one person set to `any`)
- "Who called it first" — for every shared artist, who had them earliest — **needs new
  helper**, same first-appearance-month comparison as "earliest adopter" above but
  cross-person framed
- Taste overlap % per pair — shared artist pool / combined unique artist pool, per pair
  of people — **needs new helper**
- "Most contrarian" — person whose top artist of the year appears on nobody else's list
  at all — derivable once per-person top artist + cross-person artist sets exist
- Fun non-serious nod to Top25Fight: "if your top artists fought" — low priority, cute
  not essential

### "Favorite song of each month" (per-person, 12-card reveal) — new, requested 2026-12-03

For each calendar month of the year, find the best-ranked song THAT WAS RELEASED IN THAT
MONTH, among everything the person picked at any point in the year (not just picked that
same month — a March release could get picked in July and still count as March's
entry). "Best-ranked" = lowest `rank` number across all its appearances in the person's
year, same "best occurrence wins" convention `includeDuplicates`-off already uses.

- Needs a new `stats.ts` helper, e.g. `favoriteSongByReleaseMonth(dataset, person, year)`
  → `Record<"01"..."12", Track | null>`.
- Implementation: take the person's year-scoped `allTracks` (dedup to best occurrence),
  group by `releaseYear(track.releaseDate) === year ? releaseMonth(track.releaseDate) :
  skip`, keep the min-rank track per bucket.
- A month with no releases the person picked at all is a real possibility (sparse months,
  especially for less mainstream picks) — render as "no pick this month" rather than
  omitting the card, so the 12-card reveal stays a consistent calendar strip.
- `releaseEra.ts` already has month-precision parsing groundwork (via
  `yearBucketForTrack`/`decadeBucketForTrack`) but no month-of-year bucket yet — will need
  a small new `releaseMonth(dateStr)` export there (same 3-precision handling as
  `formatReleaseDate`: full `YYYY-MM-DD`, `YYYY-MM`, bare `YYYY` → unknown month).
- Good fit for a 12-card Replay-style reveal, one per calendar month, Jan → Dec.

### "Auto-generated Top 100 of the year" (ranked worst→best input) — new, requested 2026-12-03

Idea: instead of (or alongside) the usual "pick your top 25," ask each person to rank
their OWN top 25 of the year worst → best (i.e. confirm/reorder #25 down to #1 within
their already-chosen list, or across the year's monthly lists combined). Weight each
month's list by some measure of "how good was this month's top 25 overall," then combine
every month's weighted, position-ranked songs into one site-generated Top 100 of the
year.

- Two distinct inputs this needs, both new:
  1. A per-month "quality weight" — requested as an explicit user action ("rank your
     top 25 worst to best") rather than derived — this is a per-MONTH weight, separate
     from a song's own `rank` within that month.
  2. The existing per-song `rank` (1-25) within each month, already in the data.
- Combination formula (sketch, needs tuning once built): a song's score = f(month
  weight, 26 - rank) — higher month weight AND better (lower-numbered) rank both push a
  song up the combined Top 100. Something like `score = monthWeight * (26 - rank)` is
  the simplest version; may want non-linear weighting on rank (mirroring
  `rankPoints`/`weightByRank`'s existing exponential-decay curve in `stats.ts`, rather
  than a flat linear one) so a #1 song doesn't just barely edge out a #5 from the same
  month.
- This needs new UI, not just a new stats function: a ranking/reordering interaction
  for the person to actually rank their 12 months (or their full 300ish songs) worst to
  best — out of scope for `stats.ts` alone, this is the first Wrapped feature that needs
  real new input collection, not just new aggregation over existing CSV data.
- Scope question for later: does this run per-person (each person gets their own
  auto-generated Top 100) or does it combine all 3 people's weighted rankings into one
  shared Top 100? Both are plausible Wrapped deliverables — decide when building.
- Open question: is "rank worst to best" literally re-ordering all 25 songs in each of
  12 months (300 drag-reorders), or something lighter, like just rating each MONTH
  overall (1 input per month, 12 total) and keeping each song's existing in-month rank
  as the fine-grained tiebreak? The lighter version is far more buildable and probably
  what's actually wanted — confirm before implementing.

### "Shared songs, not just all-3" per-person framing — extends the all-3/any-2 idea above, requested 2026-12-03

For the Shared tab/Wrapped reveal, when a song didn't make all 3 people's lists, still
surface it — framed from one person's perspective as "you shared this with delsix" /
"you shared this with hryash" (i.e. which OTHER specific person(s) also had it), not just
a flat "shared by 2 of 3" count with no names attached.

- This is largely already buildable today, not just at Wrapped time —
  `PresenceFilter`/`songsByPresence` (`Shared.tsx`/`stats.ts`) already support arbitrary
  per-person `required`/`any`/`excluded` combinations, so "songs delsix shared with
  hryash but NOT Kazimir UH2O" is already expressible by setting delsix+hryash to
  `required` and Kazimir UH2O to `excluded`. What's missing is a per-person-FRAMED
  summary view: for a given person, bucket every song they ever picked by exactly WHICH
  of the other two people also had it (with-X-only / with-Y-only / with-both / with-
  neither), rather than requiring the viewer to manually drive 3 toggle buttons per
  combination.
- Needs a new `stats.ts` helper, e.g. `sharedWithBreakdown(dataset, person)` → for each
  of the person's songs, which other people (0, 1, or 2 of them) also have it, keyed by
  name not just count — reusable by both a Wrapped card ("Songs you and hryash both
  loved this year: N") and potentially a `Shared.tsx` UI improvement outside Wrapped too.
  For year-scoping, this is just `startMonth`/`endMonth` like every other per-person
  Wrapped stat — the underlying presence match itself isn't year-bound in `stats.ts`
  today (a song's prior-year appearance by another person would still count as "shared"
  unless this is explicitly scoped), so decide: does "shared in 2026" mean the SONG's
  qualifying appearances all have to fall in 2026 for everyone, or just that the target
  person's own 2026 pick is what's being framed (even if the other person had it back in
  2023)? Worth asking the project owner — likely the latter (frame from this person's
  2026 pick, regardless of when the other person first had it), but confirm.
- Fits naturally as a Wrapped card per person: "Songs you shared with each friend this
  year" — one row per other person (not just the all-3 rare-highlight stat already
  planned above), each with its own count and a few example songs.

### "Discovery of the Year" (per-person top 5/10) — new, requested 2026-12-02

English name for "открытие года": **"Discovery of the Year"** (or "Breakout Artist of
the Year").

Goal: list artists the person got heavily into in 2026, favoring genuinely new artists
but NOT punishing an artist just because they had a handful of songs before 2026 — a
jump from 1-3 songs pre-2026 to 20-30 in 2026 should score just as "discovered" as an
artist with zero prior songs. Only a real prior history (meaning they were already a
established favorite, not a fluke/one-off) should disqualify someone from this list.

Proposed scoring (needs a new `stats.ts` helper, e.g. `discoveryOfTheYear(dataset,
person, year)`):
- For each artist (via `scoringArtists`, same identity resolution as the rest of the
  app): `priorCount` = song-count in all months before the target year, `yearCount` =
  song-count within the target year.
- Minimum floor: `yearCount >= 5` (tune this number later) — otherwise a single fluke
  pick with 0 prior would top the list from sheer ratio alone with no real signal behind
  it.
- Score: `yearCount / (priorCount + 1)` — descending sort. This gives the desired
  behavior directly:
  - 0 prior, 20 this year → score 20 (huge — true discovery)
  - 2 prior, 25 this year → score ~8.3 (still huge — barely penalized, matches the
    "shouldn't be punished for a couple old picks" requirement)
  - 10 prior, 12 this year → score ~1.1 (low — this is a returning favorite, not a
    breakout, correctly excluded)
- Take top 5 or top 10 by this score as the person's "Discovery of the Year" list.
- Exact floor value and whether to show top 5 vs top 10 are tunable — decide when
  building, test against real numbers for all three people before finalizing.

## Implementation notes (for when we actually build it)

- All new aggregation logic belongs in `app/src/lib/stats.ts` (or a new
  `app/src/lib/wrapped.ts` if it gets large — keep `stats.ts` from becoming a dump),
  following the existing per-function pattern (pure functions over `Dataset` +
  `StatsOptions`).
- Presentation: likely a new `Wrapped.tsx` view/tab, reusing `Replay.tsx`'s card reveal
  animation and `colors.ts`'s stable color assignment, not a dashboard of tiles.
- Needs the full year's CSVs in before computing anything "final" — don't ship real
  numbers until December's files exist for all three people.
- End each person's reveal on a shareable summary card (screenshot-able), the thing
  people actually post — worth designing deliberately, not an afterthought tile.

## Open questions for the project owner (ask when picking this back up)

- Exact scope for this first pass — all stats above, or a smaller v1?
- Does "year" mean calendar year (Jan–Dec 2026) or something else given some data already
  reaches into future placeholder months?
- Any specific stats from this list that are must-haves vs. nice-to-haves?
- Auto-generated Top 100: per-month quality rating (12 inputs) or full worst→best
  reorder of every song (~300 inputs)? Per-person Top 100 or one combined across all 3?
- "Shared with" per-person framing: should the match be year-scoped on BOTH people's
  sides, or just framed from the target person's current-year pick regardless of when
  the other person had it?
