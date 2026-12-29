/**
 * Hand-picked Wrapped soundtrack choices per person, on top of the automatic
 * "each slide plays the song it's about" rule in `Wrapped.tsx`. Keyed by
 * Spotify track ID (the part after /track/ in an open.spotify.com link).
 * Times are "m:ss" into the song.
 */

export interface SongChoice {
  track: string;
  /** "m:ss"; omitted, the song starts at the usual point (startPositionMs). */
  start?: string;
}

export interface PersonSongChoices {
  /** Slide id -> the song that slide plays, whatever it would have picked. */
  slides?: Record<string, SongChoice>;
  /** Song -> the song to play in its place, or null to never play it. */
  replace?: Record<string, SongChoice | null>;
  /** Song -> where to start it. */
  start?: Record<string, string>;
}

export const WRAPPED_SONG_CHOICES: Record<string, PersonSongChoices> = {
  delsix: {
    slides: {
      bookends: { track: "2yebN9Tq5EreCAYQ4oKsY5", start: "0:31" },
      months: { track: "1zegQf2IjsYYJGBgJMsbNk", start: "0:39" }, // Red House Painters - Katy Song
      subgenres: { track: "1BNZMXjqqULiV0DmFU1B8S", start: "6:40" }, // Slint - Good Morning, Captain
      wonder: { track: "7dJUyCOPIBSFYZja7BHNNW", start: "3:44" }, // Bark Psychosis - Shapeshifting
      // Have A Nice Life - Waiting for Black Metal Records to Come in the Mail
      oddities: { track: "3uIA46kBcrbOII0DEXFfkI", start: "2:21" },
      calledFirst: { track: "3dT2RKV6s4JEDf9l5TRiln" }, // Mount Eerie - I Need New Eyes
      offTaste: { track: "1TTdSQ41KQo8EexOrV0tGT", start: "1:10" }, // Kero Kero Bonito - Only Acting
      overlap: { track: "0ZTOTyYZp650bn0vM796nw", start: "0:44" }, // Open Mike Eagle - She Swear I'm Colorblind
      time: { track: "4FEr6dIdH6EqLKR0jB560J", start: "1:42" }, // Deftones - Rosemary
      summary: { track: "00g0GvhNxHFcGKLJsDSx9J", start: "2:39" }, // Red House Painters - Smokey
    },
    replace: {
      // Newfound Interest in Connecticut - The Arctic Circle -> Sun Kil Moon - Duk Koo Kim
      "75AacXzNaHreQemVPhiW8P": { track: "5LlfYiHiK7xYMuP6NYaR5w", start: "3:23" },
      "228GcDvINSeUpeoiZ46eB0": null, // The Microphones - I Felt My Size
      "61QOvLPX4kjn3TQ7OJV2dL": null, // Fishmans - LONG SEASON
      // By Storm, Injury Reserve - In My Town -> Aesop Rock, Blockhead - Church Key
      "1wlYr1YDvk1Y7NBYdIdi6N": { track: "7q7dJX3okagNXDdUgjxKl1", start: "1:38" },
    },
    start: {
      "1nZNKfiT6XILv1LNb6oRSd": "0:27", // Lil B - I'm God
      "7AFzpZBgZUXK4rZOcSq90S": "2:19", // Mount Eerie - I Walk
      "47T4t4ljQwKpjJd425Qx13": "2:11", // R.A.P. Ferreira - CYCLES
      "51c94ac31swyDQj9B3Lzs3": "3:36", // Deftones - Change (In the House of Flies)
      "6ul6WX5JLACYp8tenNV0LC": "2:28", // Swans - Killing for Company
      "1uBsu3PbD2909UBIfEMLvK": "0:35", // The Rolling Stones - Jumpin' Jack Flash
      "7xDAU9IAMyWjl7ia3hRxs7": "2:16", // Team Sleep - Blvd. Nights
      "06RKqktximm0kH8NVvxTyN": "0:58", // Deftones - Cherry Waves
      "5VlNOYN5NBdd67quEPeTsW": "1:54", // Rav, Kill Bill the Rapper - Save Face As...
      "3oNP9Gh1NY4sjqaVUaNjTQ": "6:48", // Slint - Washer
      "5YQ1Lx8xVaRST3wAAF8p4J": "0:50", // Kill Bill: The Rapper - BLUE GENDER
      "2N9DSzHxPdD3g1eZi2s8Zk": "4:51", // Mount Eerie - Ravens
      "4Uiw0Sl9yskBaC6P4DcdVD": "3:55", // Deftones - Be Quiet and Drive (Far Away)
    },
  },
};

/** Shared so callers can memoize on it: a fresh {} per call would never be equal. */
const NO_CHOICES: PersonSongChoices = {};

export function songChoicesFor(person: string): PersonSongChoices {
  return Object.hasOwn(WRAPPED_SONG_CHOICES, person) ? WRAPPED_SONG_CHOICES[person] : NO_CHOICES;
}

function parseTime(time: string): number {
  const [minutes, seconds] = time.split(":").map(Number);
  return (minutes * 60 + seconds) * 1000;
}

/** Every hand-picked start time for this person, in ms, by track ID. */
export function chosenStarts(choices: PersonSongChoices): Map<string, number> {
  const starts = new Map<string, number>();
  for (const [track, time] of Object.entries(choices.start ?? {})) starts.set(track, parseTime(time));
  for (const choice of [...Object.values(choices.replace ?? {}), ...Object.values(choices.slides ?? {})]) {
    if (choice?.start) starts.set(choice.track, parseTime(choice.start));
  }
  return starts;
}
