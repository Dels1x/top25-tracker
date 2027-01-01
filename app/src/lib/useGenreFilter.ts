import { useCallback, useMemo } from "react";
import { GENRE_HIERARCHY, GENRES, UNTAGGED_GENRE, type GenreNode } from "./artistGenres";
import { usePersistedSetState } from "./usePersistedState";

const ALL_TOP_LEVEL = [...GENRES, UNTAGGED_GENRE];

export type GenreFilterState = "included" | "excluded" | "unchecked";

/** A node's checkbox state. A group has none of its own: it takes its genres' state if they all agree, else "unchecked". */
export function genreNodeState(
  node: GenreNode,
  selected: Set<string>,
  excluded: Set<string>
): GenreFilterState {
  const genres = node.isGroup ? node.subgenres.map((n) => n.genre) : [node.genre];
  if (genres.every((g) => selected.has(g))) return "included";
  if (genres.every((g) => excluded.has(g))) return "excluded";
  return "unchecked";
}

/**
 * Selection state for the Leaderboard's genre filter checkboxes. Persisted
 * per person (key includes person) since each person's relevant genres
 * could differ. Starts with EVERY genre (including Unknown/Untagged)
 * selected (included) - no filtering, matches today's unfiltered
 * leaderboard - rather than empty.
 *
 * Each genre node is in exactly one of three states: included (`selected`),
 * excluded (`excluded`), or neither ("unchecked" - present in neither set).
 * Included is the ordinary genre filter (see StatsOptions.genreFilter):
 * drops a single scoringArtist from a track if none of THEIR OWN genres are
 * included, same per-artist cut as before this 3-state filter existed.
 * Excluded is a stronger, whole-TRACK cut (StatsOptions.genreExcludeFilter):
 * if ANY credited artist on a track belongs to an excluded genre, the
 * entire track is dropped, even for a co-artist whose own genre is
 * included - e.g. marking "Rock" excluded drops a Hip-Hop/Rock collab
 * entirely, not just the Rock artist's share of it. "Unchecked" (neither
 * set) behaves like excluded genres never existed - the artist's own genre
 * doesn't qualify them in, but their presence doesn't nuke the track either
 * (today's original unchecked behavior, which "included" vs "unchecked"
 * already distinguished before excluded existed).
 *
 * Clicking a checkbox cycles include -> unchecked -> exclude -> include.
 * Checking/unchecking/excluding ANY node (top-level genre or a subgenre at
 * any depth) cascades to its ENTIRE descendant subtree, however deep it
 * goes - cycling "Rock" to exclude also excludes "Punk" and, through it,
 * "Pop Punk"/"Post-Punk" too; cycling "Punk" on its own only cycles its own
 * children without touching "Rock" or "Rock"'s other subgenres. A node can
 * still be cycled independently of its siblings/parent once the ancestor
 * chain above it has been set - excluding just "Pop Punk" doesn't touch
 * "Punk" or "Rock".
 */
export function useGenreFilter(storageKey: string) {
  const [selected, setSelected] = usePersistedSetState(
    `top25tracker:genreFilter:${storageKey}`,
    () => ALL_TOP_LEVEL
  );
  const [excluded, setExcluded] = usePersistedSetState(
    `top25tracker:genreExcludeFilter:${storageKey}`,
    () => []
  );

  // Every genre's FULL (transitive) descendant list, not just its direct
  // children - so cycling "Rock" cascades through "Punk" down to
  // "Pop Punk"/"Post-Punk" too, however many levels deep the tree goes.
  const nodesByGenre = useMemo(() => {
    const map = new Map<string, { node: GenreNode; descendants: string[] }>();
    function walk(node: GenreNode): string[] {
      const childLists = node.subgenres.map(walk);
      const all = node.subgenres.map((c) => c.genre).concat(...childLists);
      map.set(node.genre, { node, descendants: all });
      return all;
    }
    for (const node of GENRE_HIERARCHY) walk(node);
    return map;
  }, []);

  /** Cycle any node (top-level or nested at any depth): include -> unchecked -> exclude -> include. Cascades to its whole subtree. */
  const toggleNode = useCallback(
    (genre: string) => {
      const entry = nodesByGenre.get(genre);
      if (!entry) return;
      const { node, descendants } = entry;
      const ids = node.isGroup ? descendants : [genre, ...descendants];
      const state = genreNodeState(node, selected, excluded);

      const nextSelected = new Set(selected);
      const nextExcluded = new Set(excluded);
      if (state === "included") {
        // include -> unchecked
        for (const id of ids) {
          nextSelected.delete(id);
          nextExcluded.delete(id);
        }
      } else if (state === "excluded") {
        // exclude -> include
        for (const id of ids) {
          nextExcluded.delete(id);
          nextSelected.add(id);
        }
      } else {
        // unchecked -> exclude
        for (const id of ids) {
          nextSelected.delete(id);
          nextExcluded.add(id);
        }
      }
      setSelected(nextSelected);
      setExcluded(nextExcluded);
    },
    [nodesByGenre, selected, excluded, setSelected, setExcluded]
  );

  function selectAll() {
    setSelected(new Set(ALL_TOP_LEVEL));
    setExcluded(new Set());
  }

  function selectNone() {
    setSelected(new Set());
    setExcluded(new Set());
  }

  return { selected, excluded, toggleNode, selectAll, selectNone };
}
