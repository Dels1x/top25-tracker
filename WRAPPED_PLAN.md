# "Top25 Wrapped" — 2026 year-end feature plan

Status: **not started**. Revisit around 2026-12-31 once the year's data is complete.
This file is a planning note, not implemented code — nothing below exists yet.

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
