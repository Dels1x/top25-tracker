export const WRAPPED_YEAR = 2026;

/** Hash that leaves Wrapped for the main site. */
export const MAIN_SITE_HASH = "#/";

/** Link to someone's Wrapped, or to the person picker. */
export function wrappedHash(person?: string): string {
  return person ? `#/wrapped/${encodeURIComponent(person)}` : "#/wrapped";
}

/**
 * Parses "#/wrapped" (optionally "#/wrapped/<person>"), the yearly recap's
 * route. A hash route rather than a "/wrapped" path so it works on any static
 * host without a server-side fallback to index.html.
 */
export function wrappedRoute(hash: string): { active: boolean; person: string | null } {
  const match = hash.match(/^#\/wrapped(?:\/([^/]*))?\/?$/);
  if (!match) return { active: false, person: null };
  return { active: true, person: match[1] ? decodeURIComponent(match[1]) : null };
}
