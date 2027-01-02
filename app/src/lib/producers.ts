/**
 * Credited names that only produce, and don't rap or sing. They never count as
 * artists, only as producers, because Spotify credits them on some of their
 * songs and not on others. Maintained by hand.
 *
 * Producers who are also the only credited artist on their own music (J Dilla,
 * Nujabes, DJ Shadow) or who also rap or sing (El-P, RZA, Pharrell Williams)
 * don't belong here: they count as both.
 */
export const KNOWN_PRODUCERS: ReadonlySet<string> = new Set([
  "Kenny Segal",
  "The Alchemist",
  "Madlib",
  "DJ Premier",
  "Metro Boomin",
  "Pete Rock",
  "9th Wonder",
  "Hit-Boy",
  "Oh No",
  "BADBADNOTGOOD",
  "Flying Lotus",
  "Statik Selektah",
  "Zaytoven",
  "Southside",
  "Tay Keith",
  "Nicholas Craven",
  "Messiah Musik",
  "Sterling Toles",
  "Danger Mouse",
  "Controller 7",
  "Kenny Beats",
  "Daringer",
  "Conductor Williams",
  "Preservation",
  "No ID",
  "Blockhead",
  "Clams Casino",
  "Willie Green",
  "Exile",
  "August Fanon",
  "Real Bad Man",
  "KAYTRANADA",
  "Cookin Soul",
  "DJ Muggs",
  "Knxwledge",
  "Nascent",
  "Jeff Markey",
  "Steel Tipped Dove",
  "Sebb Bash",
  "Futurewave",
  "Salaam Remi",
  "Key Wane",
  "Big Ghost Ltd",
  "Apollo Brown",
  "Grubby Pawz",
  "Karriem Riggins",
  "Damu The Fudgemunk",
  "The Purist",
  "J.PERIOD",
  "Mark Ronson",
  "Machinedrum",
  "Marshmello",
  "DJ Khaled",
  "Eomac",
  "Saint Abdullah",
  "Toy Light",
  "Sean House",
  "Camoflauge Monk",
]);

const PRODUCER_SUFFIX = " (producer)";

/**
 * The name someone's producer credits count under, separate from their artist
 * credits: "Kanye West (producer)" next to "Kanye West".
 */
export function producerCredit(name: string): string {
  return name + PRODUCER_SUFFIX;
}

export function isProducerCredit(name: string): boolean {
  return name.endsWith(PRODUCER_SUFFIX);
}

/** "Kanye West (producer)" -> "Kanye West". */
export function producerName(credit: string): string {
  return credit.slice(0, -PRODUCER_SUFFIX.length);
}

/** "404 artists", or "404 artists, 557 producers" when some rows are producer credits. */
export function artistCountLabel(names: string[]): string {
  const producers = names.filter(isProducerCredit).length;
  const artists = `${names.length - producers} artists`;
  return producers > 0 ? `${artists}, ${producers} producers` : artists;
}

/**
 * Who performs a song and who produced it, as plain names, for showing them
 * apart. A song credited only to producers keeps them as its artists.
 */
export function songCredits(song: { creditedArtists: string[]; producers: string[] }): {
  artists: string[];
  producers: string[];
} {
  const { artists, producers } = splitProducers(song.creditedArtists, song.producers);
  return {
    artists: artists.length > 0 ? artists : song.creditedArtists,
    producers: producers.map(producerName),
  };
}

/**
 * Splits a track's credits into artists and producers. Names in
 * KNOWN_PRODUCERS never count as artists, only as producers, whether Spotify
 * credits them on the track or not.
 */
export function splitProducers(
  names: string[],
  trackProducers: string[] = []
): { artists: string[]; producers: string[] } {
  const producers = [...trackProducers, ...names.filter((name) => KNOWN_PRODUCERS.has(name))];
  return {
    artists: names.filter((name) => !KNOWN_PRODUCERS.has(name)),
    producers: [...new Set(producers)].map(producerCredit),
  };
}
