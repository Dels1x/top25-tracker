/**
 * Opt-in artist-identity tables, applied at runtime behind two checkboxes.
 * Softer cousins of the always-on build-time rules in
 * scripts/artistAttribution.ts (misspellings, aliases, group expansion),
 * which are certainties; these are judgment calls a viewer can turn off.
 *
 * - LINKED_ARTISTS ("Show linked artists"): one person's own music released
 *   under different project names. MERGES: each project name is replaced by
 *   the person's name, so the person shows as one row and the project rows
 *   disappear while the checkbox is on.
 * - BAND_MEMBERS ("Show band members"): a key member of one or more bands.
 *   ADDS: the person gets an extra credit on the band's tracks, and the bands
 *   keep their own rows.
 */

export const LINKED_ARTISTS: Record<string, string[]> = {
  // His main recording project, renamed partway through his career.
  "Phil Elverum": ["Mount Eerie", "The Microphones"],
};

export const BAND_MEMBERS: Record<string, string[]> = {
  // Singer-songwriter and primary voice of both bands, one after the other.
  "Mark Kozelek": ["Red House Painters", "Sun Kil Moon"],
  // Deftones' frontman; Team Sleep is his side project.
  "Chino Moreno": ["Deftones", "Team Sleep"],
  // Paramore's lead singer, so her features outside the band roll up with it.
  "Hayley Williams": ["Paramore"],
  // Founded/fronts Queens of the Stone Age; guitarist in Kyuss before that.
  "Josh Homme": ["Queens of the Stone Age", "Kyuss"],
  // Drummer in both. Team Sleep also belongs to Chino Moreno; a Team Sleep
  // track credits both people.
  "Zach Hill": ["Team Sleep", "Death Grips"],
};

const LINKED_NAME_BY_PROJECT = new Map(
  Object.entries(LINKED_ARTISTS).flatMap(([person, projects]) =>
    projects.map((project) => [project, person] as const)
  )
);

const MEMBERS_BY_BAND = new Map<string, string[]>();
for (const [person, bands] of Object.entries(BAND_MEMBERS)) {
  for (const band of bands) {
    MEMBERS_BY_BAND.set(band, [...(MEMBERS_BY_BAND.get(band) ?? []), person]);
  }
}

/** The person name a credited project merges into, or the name unchanged. */
export function linkedArtistFor(name: string): string {
  return LINKED_NAME_BY_PROJECT.get(name) ?? name;
}

/** The band member(s) who get an extra credit on this band's tracks. */
export function bandMembersFor(name: string): string[] {
  return MEMBERS_BY_BAND.get(name) ?? [];
}
