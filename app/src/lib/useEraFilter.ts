import { usePersistedSetState } from "./usePersistedState";

/**
 * Selection state for a release-year/decade EraFilter pair - the same
 * Year/Decade narrowing filters AllSongs.tsx already has, now reusable by
 * Leaderboard/Timeline/Shared too. Persisted per storageKey (same
 * per-tab-per-person convention useGenreFilter/useRankFilter already use).
 *
 * Starts EMPTY (no filter, show everyone) - the inverse of useGenreFilter's
 * "everything selected" default, since this is a search-to-narrow picker
 * like ArtistFilter, not a pre-populated "everything on, uncheck what you
 * don't want" list.
 */
export function useEraFilter(storageKey: string) {
  const [selectedYears, setSelectedYears] = usePersistedSetState(
    `top25tracker:yearFilter:${storageKey}`,
    () => []
  );
  const [selectedDecades, setSelectedDecades] = usePersistedSetState(
    `top25tracker:decadeFilter:${storageKey}`,
    () => []
  );

  function toggleYear(bucket: string) {
    setSelectedYears((prev) => {
      const next = new Set(prev);
      if (next.has(bucket)) next.delete(bucket);
      else next.add(bucket);
      return next;
    });
  }

  function toggleDecade(bucket: string) {
    setSelectedDecades((prev) => {
      const next = new Set(prev);
      if (next.has(bucket)) next.delete(bucket);
      else next.add(bucket);
      return next;
    });
  }

  return {
    selectedYears,
    setSelectedYears,
    toggleYear,
    selectedDecades,
    setSelectedDecades,
    toggleDecade,
  };
}
