/**
 * Genre classification by ARTIST, not by Spotify's genre tags.
 *
 * Why: Spotify's per-track genre tags (see the old genreParents.ts, now
 * replaced by this file) turned out to be unreliable for this dataset -
 * tags like "jazz rap"/"plunderphonics"/"experimental" were applied as
 * loose vibe-descriptors for ~any sample-heavy or abstract hip-hop, not
 * because the track has real jazz/electronic content. Classifying by
 * ARTIST instead is more stable: an artist's genre doesn't flicker track
 * to track the way a crowd-sourced tag does, and it's something a person
 * who actually knows the artist can just state directly.
 *
 * ARTIST_GENRES maps a canonical artist name (matched against
 * `scoringArtists` - i.e. AFTER alias/misspelling/group-member resolution,
 * so use the canonical spelling, not a raw CSV credit) to the genre(s)
 * they work in. A track's genre set is the UNION of every scoringArtist's
 * genres - so a track by a hip-hop/rock crossover artist, or a
 * collaboration between a metal artist and a rapper, naturally lands in
 * both. An artist can legitimately have more than one genre (e.g. Phil
 * Elverum -> Folk AND Rock across his two projects; Deftones -> Metal AND
 * Shoegaze) - this is NOT a mistake to clean up, it's accurate.
 *
 * A song whose genres differ from its artists' gets an entry in
 * songGenres.ts, which adds or removes genres for that song.
 *
 * This is NOT exhaustive and NOT 100% precise - deliberately so. It only
 * covers artists this dataset's own listeners actually recognize, built by
 * going through the real artist list ordered by song count (most songs
 * first) and classifying everyone confidently known, leaving genuinely
 * unknown artists unmapped (-> UNTAGGED_GENRE, same bucket as a track with
 * no classifiable artist at all) rather than guessing. Covers the
 * overwhelming majority of total song-points in the dataset by design
 * (classifying by frequency means a small artist list covers most plays).
 *
 * Maintenance: add new artists here as they're spotted, highest-song-count
 * first. If an artist isn't recognized, leave them out rather than guess -
 * ask instead. Subgenres (e.g. "Abstract Hip-Hop", "East Coast Hip-Hop")
 * are listed ADDITIVELY alongside the major genre, never instead of it -
 * an artist with a subgenre still also counts toward the plain major genre
 * (billy woods -> both "Hip-Hop" and "Abstract Hip-Hop").
 */

export const GENRES = [
  "Hip-Hop",
  "East Coast Hip-Hop",
  "West Coast Hip-Hop",
  "Southern Hip-Hop",
  "Abstract Hip-Hop",
  "Experimental Hip-Hop",
  "Trap",
  "Jazz Rap",
  "Cloud Rap",
  "Boom Bap",
  "Conscious Hip-Hop",
  "Gangsta Rap",
    "Coke Rap",
  "Pop Rap",
  "Chipmunk Soul",
  "Rock",
  "Art Rock",
  "Indie Rock",
  "Alternative Rock",
    "Grunge",
  "Emo",
  "Neo-Psychedelia",
  "Metal",
  "Alternative Metal",
  "Heavy Metal",
  "Jazz",
  "Nu Jazz",
  "R&B/Soul",
  "Folk",
  "Electronic",
  "Pop",
  "Noise Pop",
  "Dream Pop",
  "Glitch Pop",
  "Indietronica",
  "Shoegaze",
  "Slowcore",
  "Post-Rock",
  "Math Rock",
  "Hard Rock",
  "Pop Rock",
  "Post-Punk",
  "Gothic Rock",
  "Trip Hop",
  "Ambient",
  "Disco",
  "Soft Rock",
  "Experimental Rock",
  "Other",
    "Indie Folk",
    "Psychedelic Folk",
    "Slacker Rock",
  "Chamber Folk",
    "Singer-Songwriter",
    "Stoner Rock",
  "Punk",
    "Pop Punk",
  "Plunderphonics",
    "Sampledelia",
    "Hyperpop",
    "Synthpop",
    "Darkwave",
    "Indie Pop",
    "Bedroom Pop",
    "Midwest Emo",
    "Alternative Hip-Hop",
    "Lo-Fi Hip-Hop",
    "Drumless",
    "Alternative Trap",
    "Progressive Metal",
    "Noise Rock",
    "Post-Hardcore",
    "Avant-Folk",
    "IDM",
    "Witch House",
    "Downtempo",
    "Drone",
    "Plugg",
    "Chopped and Screwed",
    "Instrumental Hip-Hop",
    "Stoner Metal",
    "Folk Rock",
    "Industrial Hip-Hop",
    "Rage",
  "Country",
    "Alt-Country",
    "Country Rock",
    "Contemporary Folk",
    "Chamber Pop",
    "Crank Wave",
    "Baggy",
    "Horrorcore",
    "Twee Pop",
    "Electropop",
  "Lo-Fi",
    "Doom Metal",
    "Screamo",
    "Space Rock Revival",
    "House",
    "Power Pop",
    "Hardcore Hip-Hop",
    "Glitch Hop",
    "Nu Metal",
    "Deathrock",
    "Post-Metal",
    "Folktronica",
    "Garage Rock",
    "Blues Rock",
    "Art Rap",
    "Bitpop",
  "Sound Collage",
    "Traditional Doom Metal",
    "Ambient Pop",
  "Spoken Word",
  "Video Game Music",
  "Dub",
    "Neo-Soul",
    "Art Pop",
    "Contemporary R&B",
    "Alternative R&B",
    "Baroque Pop",
    "Alt-Pop",
    "Funk",
    "Hardcore Punk",
    "Digicore",
    "Drone Metal",
    "Neofolk",
    "Roots Rock",
    "Funk Rock",
    "Industrial Rock",
    "Math Pop",
    "Glitch",
    "Vaporwave",
    "Speed House",
    "Noise Rap",
    "Free Folk",
    "Tribal Ambient",
    "Electro-Industrial",
    "Progressive Rock",
    "Psychedelic Rock",
    "Hypnagogic Pop",
    "Chiptune",
  "Musique Concrète",
  "Post-Rap",
    "Drill",
    "Emo Rap",
    "Memphis Rap",
    "Political Hip-Hop",
    "G-Funk",
    "Vaportrap",
    "Turntablism",
    "Rap Rock",
    "Rap Metal",
    "Hip House",
    "Funky House",
    "Nu-Disco",
    "Dariacore",
    "UK Drill",
    "Detroit Trap",
    "Chicago Bop",
    "Cool Jazz",
    "Modal Jazz",
    "Hard Bop",
    "Latin Jazz",
    "Psychedelic Soul",
    "Progressive Soul",
    "Smooth Soul",
    "City Pop",
    "Sophisti-Pop",
    "Acoustic Rock",
    "Deep House",
    "Epic Collage",
    "Mafioso Rap",
    "Comedy Rap",
    "Christian Hip-Hop",
    "Country Rap",
    "Stoner Rap",
    "Frat Rap",
    "Jerk Rap",
    "Hyphy",
    "Snap",
    "Phonk",
    "Grime",
    "Tread",
    "Sample Drill",
    "Hip-Hop Soul",
    "Ethereal Wave",
    "Proto-Punk",
    "Post-Punk Revival",
    "Britpop",
    "Dance-Rock",
    "Yacht Rock",
    "Psychedelic Pop",
    "Dark Cabaret",
    "J-Pop",
    "Chanson",
    "Loner Folk",
    "Breakbeat",
    "Post-Bop",
    "Jazz Fusion",
    "Jazz-Funk",
    "Spiritual Jazz",
    "Reggae",
    "Pop Reggae",
    "Dancehall",
    "New Age",
    "Neoclassical New Age",
    "Classical",
    "Chamber Music",
    "Cinematic Classical",
] as const;

export type Genre = (typeof GENRES)[number];

/**
 * Every subgenre automatically also counts toward its parent genre(s) - an
 * artist listed under "Dream Pop" should also show up under "Pop", an artist
 * listed under "Abstract Hip-Hop" should also show up under "Hip-Hop", etc.
 * This is applied automatically in genresForArtists, so an ARTIST_GENRES
 * entry only needs to list the MOST SPECIFIC genre(s) that apply - never
 * list a genre's ancestors by hand (e.g. just ["Dream Pop"], not
 * ["Dream Pop", "Pop"] - the parent, and ITS parent, and so on, are all
 * added for you). Keep this map in sync whenever a new subgenre is added
 * below.
 *
 * This chain can be MORE than one level deep - a genre's "parent" can itself
 * be a subgenre of something else (e.g. "Pop Punk" -> "Punk" -> "Rock": Punk
 * is Rock's subgenre, Pop Punk is Punk's), and genresForArtists walks the
 * full ancestor chain transitively, not just one hop - crediting an artist
 * with "Pop Punk" alone also credits "Punk" AND "Rock". Same for
 * GENRE_HIERARCHY below, which nests to whatever depth PARENT_GENRE implies
 * rather than assuming exactly two levels - the Leaderboard's genre filter
 * UI (GenreFilter.tsx) renders that nesting recursively, so a 3rd (or
 * deeper) level just works without any UI changes, as long as this map is
 * correct.
 */
const PARENT_GENRE: Record<string, Genre[]> = {
  "East Coast Hip-Hop": ["Hip-Hop"],
  "West Coast Hip-Hop": ["Hip-Hop"],
  "Southern Hip-Hop": ["Hip-Hop"],
  "Abstract Hip-Hop": ["Alternative Hip-Hop"],
  "Experimental Hip-Hop": ["Alternative Hip-Hop"],
  "Trap": ["Hip-Hop"],
  "Jazz Rap": ["Alternative Hip-Hop"],
  "Cloud Rap": ["Alternative Hip-Hop"],
  "Boom Bap": ["Hip-Hop"],
  "Conscious Hip-Hop": ["Hip-Hop"],
  "Gangsta Rap": ["Hip-Hop"],
  "Pop Rap": ["Hip-Hop"],
  "Coke Rap": ["Gangsta Rap"],
  "Chipmunk Soul": ["Hip-Hop"],
  "Metal": ["Rock"],
  "Alternative Rock": ["Rock"],
  "Art Rock": ["Rock"],
  Grunge: ["Alternative Rock"],
  Emo: ["Rock"],
  "Neo-Psychedelia": ["Alternative Rock"],
  Shoegaze: ["Alternative Rock", "Indie Rock"],
  "Post-Rock": ["Rock"],
  "Math Rock": ["Rock"],
  "Indie Rock": ["Alternative Rock"],
  "Hard Rock": ["Rock"],
  "Pop Rock": ["Rock"],
  "Soft Rock": ["Rock"],
  Slowcore: ["Alternative Rock", "Indie Rock"],
  "Post-Punk": ["Punk"],
  "Gothic Rock": ["Rock"],
  "Experimental Rock": ["Rock"],
  "Trip Hop": ["Electronic"],
  Ambient: ["Electronic"],
  "Noise Pop": ["Pop"],
  "Dream Pop": ["Pop"],
  "Glitch Pop": ["Pop"],
  Indietronica: ["Electronic", "Pop"],
  "Alternative Metal": ["Metal"],
  "Heavy Metal": ["Metal"],
  "Nu Jazz": ["Jazz"],
  "Disco": ["R&B/Soul"],
  "Indie Folk": ["Folk"],
  "Psychedelic Folk": ["Folk"],
  "Slacker Rock": ["Alternative Rock"],
  "Chamber Folk": ["Folk"],
  "Stoner Rock": ["Rock"],
  Punk: ["Rock"],
  "Pop Punk": ["Punk"],
  "Plunderphonics": ["Electronic"],
  "Sampledelia": ["Electronic", "Hip-Hop"],
  "Hyperpop": ["Pop", "Electronic"],
  "Synthpop": ["Pop", "Electronic"],
  "Darkwave": ["Rock"],
  "Indie Pop": ["Pop"],
  "Bedroom Pop": ["Indie Pop"],
  "Midwest Emo": ["Emo"],
  "Alternative Hip-Hop": ["Hip-Hop"],
  "Lo-Fi Hip-Hop": ["Alternative Hip-Hop"],
  "Drumless": ["Hip-Hop"],
  "Alternative Trap": ["Alternative Hip-Hop", "Trap"],
  "Progressive Metal": ["Metal"],
  "Post-Hardcore": ["Rock"],
  "Noise Rock": ["Alternative Rock"],
  "Avant-Folk": ["Folk"],
  "IDM": ["Electronic"],
  "Witch House": ["Electronic"],
  "Downtempo": ["Electronic"],
  "Drone": ["Electronic"],
  "Plugg": ["Trap"],
  "Chopped and Screwed": ["Hip-Hop"],
  "Instrumental Hip-Hop": ["Hip-Hop"],
  "Stoner Metal": ["Metal"],
  "Folk Rock": ["Rock"],
  "Industrial Hip-Hop": ["Alternative Hip-Hop"],
  "Rage": ["Trap"],
  "Alt-Country": ["Country"],
  "Country Rock": ["Country", "Rock"],
  "Contemporary Folk": ["Folk"],
  "Chamber Pop": ["Pop"],
  "Crank Wave": ["Post-Punk"],
  "Baggy": ["Indie Rock"],
  "Horrorcore": ["Hip-Hop"],
  "Twee Pop": ["Indie Pop"],
  "Electropop": ["Pop"],
  "Doom Metal": ["Metal"],
  "Screamo": ["Emo"],
  "Space Rock Revival": ["Alternative Rock"],
  "House": ["Electronic"],
  "Power Pop": ["Pop"],
  "Hardcore Hip-Hop": ["Hip-Hop"],
  "Glitch Hop": ["Electronic", "Hip-Hop"],
  "Nu Metal": ["Alternative Metal"],
  "Deathrock": ["Gothic Rock"],
  "Post-Metal": ["Metal"],
  "Folktronica": ["Electronic", "Folk"],
  "Garage Rock": ["Rock"],
  "Blues Rock": ["Rock"],
  "Art Rap": ["Alternative Hip-Hop"],
  "Bitpop": ["Pop", "Electronic"],
  "Traditional Doom Metal": ["Doom Metal"],
  "Ambient Pop": ["Pop"],
  "Neo-Soul": ["R&B/Soul"],
  "Art Pop": ["Pop"],
  "Contemporary R&B": ["R&B/Soul"],
  "Alternative R&B": ["R&B/Soul"],
  "Baroque Pop": ["Pop"],
  "Alt-Pop": ["Pop"],
  "Funk": ["R&B/Soul"],
  "Hardcore Punk": ["Punk"],
  "Digicore": ["Pop", "Electronic"],
  "Drone Metal": ["Metal"],
  "Neofolk": ["Folk"],
  "Roots Rock": ["Rock"],
  "Funk Rock": ["Rock"],
  "Industrial Rock": ["Rock"],
  "Math Pop": ["Math Rock"],
  "Glitch": ["Electronic"],
  "Vaporwave": ["Electronic"],
  "Speed House": ["House"],
  "Noise Rap": ["Experimental Hip-Hop"],
  "Free Folk": ["Avant-Folk"],
  "Tribal Ambient": ["Ambient"],
  "Electro-Industrial": ["Electronic"],
  "Progressive Rock": ["Rock"],
  "Psychedelic Rock": ["Rock"],
  "Hypnagogic Pop": ["Pop"],
  "Chiptune": ["Electronic"],
  "Post-Rap": ["Experimental Hip-Hop"],
  "Drill": ["Hip-Hop"],
  "Emo Rap": ["Hip-Hop"],
  "Memphis Rap": ["Hip-Hop"],
  "Political Hip-Hop": ["Conscious Hip-Hop"],
  "G-Funk": ["Gangsta Rap"],
  "Vaportrap": ["Cloud Rap"],
  "Turntablism": ["Hip-Hop"],
  "Rap Rock": ["Rock", "Hip-Hop"],
  "Rap Metal": ["Metal", "Hip-Hop"],
  "Hip House": ["House", "Hip-Hop"],
  "Funky House": ["House"],
  "Nu-Disco": ["Disco"],
  "Dariacore": ["Hyperpop"],
  "UK Drill": ["Drill"],
  "Detroit Trap": ["Trap"],
  "Chicago Bop": ["Hip-Hop"],
  "Cool Jazz": ["Jazz"],
  "Modal Jazz": ["Jazz"],
  "Hard Bop": ["Jazz"],
  "Latin Jazz": ["Jazz"],
  "Psychedelic Soul": ["R&B/Soul"],
  "Progressive Soul": ["R&B/Soul"],
  "Smooth Soul": ["R&B/Soul"],
  "City Pop": ["Pop"],
  "Sophisti-Pop": ["Pop"],
  "Acoustic Rock": ["Rock"],
  "Deep House": ["House"],
  "Epic Collage": ["Sound Collage"],
  "Mafioso Rap": ["Gangsta Rap"],
  "Comedy Rap": ["Hip-Hop"],
  "Christian Hip-Hop": ["Hip-Hop"],
  "Country Rap": ["Hip-Hop", "Country"],
  "Stoner Rap": ["Hip-Hop"],
  "Frat Rap": ["Pop Rap"],
  "Jerk Rap": ["Hip-Hop"],
  "Hyphy": ["Hip-Hop"],
  "Snap": ["Hip-Hop"],
  "Phonk": ["Hip-Hop"],
  "Grime": ["Hip-Hop"],
  "Tread": ["Trap"],
  "Sample Drill": ["Drill"],
  "Hip-Hop Soul": ["R&B/Soul"],
  "Ethereal Wave": ["Darkwave"],
  "Proto-Punk": ["Rock"],
  "Post-Punk Revival": ["Post-Punk"],
  "Britpop": ["Alternative Rock"],
  "Dance-Rock": ["Rock"],
  "Yacht Rock": ["Soft Rock"],
  "Psychedelic Pop": ["Pop"],
  "Dark Cabaret": ["Pop"],
  "J-Pop": ["Pop"],
  "Chanson": ["Pop"],
  "Loner Folk": ["Contemporary Folk"],
  "Breakbeat": ["Electronic"],
  "Post-Bop": ["Jazz"],
  "Jazz Fusion": ["Jazz"],
  "Jazz-Funk": ["Jazz", "Funk"],
  "Spiritual Jazz": ["Jazz"],
  "Pop Reggae": ["Reggae", "Pop"],
  "Dancehall": ["Reggae"],
  "Neoclassical New Age": ["New Age"],
  "Chamber Music": ["Classical"],
  "Cinematic Classical": ["Classical"],
};

/** Shown for a track with no artist we can classify at all. */
export const UNTAGGED_GENRE = "Unknown/Untagged";

/** One node in the genre tree - a genre plus its own direct children, recursively. */
export interface GenreNode {
  genre: string;
  subgenres: GenreNode[];
  /** A filter-only heading, not a genre: no song counts toward it. */
  isGroup?: boolean;
}

/**
 * Genres with no parent that the filter shows under a "Misc" heading. Misc is
 * not in GENRES or PARENT_GENRE, so each of these still counts as its own
 * main genre everywhere else.
 */
const MISC_GENRES: Genre[] = ["Sound Collage", "Spoken Word", "Video Game Music", "Dub", "Musique Concrète"];

/**
 * The full genre tree, built from PARENT_GENRE, nested to WHATEVER DEPTH the
 * data implies - not hardcoded to two levels. A genre is top-level if it has
 * no parent of its own (not a key in PARENT_GENRE).
 *
 * A genre with MORE THAN ONE parent (e.g. "Indietronica" -> both "Electronic"
 * and "Pop"; "Shoegaze" -> both "Alternative Rock" and "Indie Rock") is
 * nested under its FIRST-LISTED parent only, here in the TREE - not every
 * parent. Scoring (genresForArtists, below) still credits every listed
 * parent transitively, same as always; this only affects where the genre
 * shows up as a checkbox in GenreFilter.tsx. Rendering it under every parent
 * (an earlier version of this did that) put the SAME genre on screen twice as
 * independent checkboxes with no indication they were the same thing -
 * confusing, not merely redundant, since checking one didn't check the
 * other. Picking one canonical parent keeps "every genre appears exactly
 * once in the filter" instead. List the most natural/primary parent FIRST
 * in PARENT_GENRE's array for a multi-parent genre - that ordering is what
 * decides which branch it's filed under in the UI, so it's a real editorial
 * choice, not an arbitrary tiebreak.
 *
 * "Punk" -> "Rock" with its own children "Pop Punk"/"Post-Punk" -> "Punk" is
 * the first 3-level example: Rock > Punk > {Pop Punk, Post-Punk}. Powers the
 * Leaderboard's genre filter UI (GenreFilter.tsx), which renders this
 * recursively - one checkbox per node, a disclosure arrow only when
 * `subgenres.length > 0`, and a nested node can have its own disclosure
 * arrow for ITS children, so a deeper chain just works without any UI
 * changes. A genre with no subgenres (Jazz, Metal, R&B/Soul, Other, ...)
 * just has an empty array - no disclosure arrow needed.
 */
export const GENRE_HIERARCHY: GenreNode[] = (() => {
  const childrenByParent = new Map<Genre, Genre[]>();
  for (const [sub, parents] of Object.entries(PARENT_GENRE) as Array<[Genre, Genre[]]>) {
    const primaryParent = parents[0];
    const list = childrenByParent.get(primaryParent) ?? [];
    list.push(sub);
    childrenByParent.set(primaryParent, list);
  }
  function buildNode(g: Genre | typeof UNTAGGED_GENRE): GenreNode {
    const children = childrenByParent.get(g as Genre) ?? [];
    return { genre: g, subgenres: children.map(buildNode) };
  }
  const isSubgenre = new Set(Object.keys(PARENT_GENRE));
  const topLevel = GENRES.filter((g) => !isSubgenre.has(g) && !MISC_GENRES.includes(g)).map(buildNode);
  const misc: GenreNode = { genre: "Misc", subgenres: MISC_GENRES.map(buildNode), isGroup: true };
  // Unknown/Untagged isn't a real Genre (it's a separate fallback bucket for
  // tracks with no classifiable artist), but it's included here too so the
  // Leaderboard's genre filter can show/hide untagged artists the same way
  // as any other top-level genre, with no subgenres of its own.
  return [...topLevel, misc, buildNode(UNTAGGED_GENRE)];
})();

/**
 * The genre names the Leaderboard's "Hide subgenres" toggle keeps visible -
 * every genre with no parent in PARENT_GENRE (i.e. GENRE_HIERARCHY's own
 * top-level set) plus UNTAGGED_GENRE, PLUS "Metal" as a deliberate, explicit
 * exception: technically a Rock subgenre per PARENT_GENRE (Black Sabbath/
 * TOOL/Deftones's metal output should still roll up into "Rock" totals), but
 * big enough on its own in this dataset that collapsing it away under "Hide
 * subgenres" would hide a genre people actually want to see at a glance - a
 * product call, not a correction to PARENT_GENRE's own scoring hierarchy
 * (genresForArtists/PARENT_GENRE are untouched; this set only controls which
 * rows the Leaderboard displays when the toggle is on). "Singer-Songwriter" is
 * left out although it has no parent: it describes the artist, not a sound.
 * Wrapped's top genres use this set too.
 */
export const MAIN_GENRES: Set<string> = (() => {
  const isSubgenre = new Set(Object.keys(PARENT_GENRE));
  const topLevel = GENRES.filter((g) => !isSubgenre.has(g) && g !== "Singer-Songwriter");
  return new Set<string>([...topLevel, UNTAGGED_GENRE, "Metal"]);
})();

export const ARTIST_GENRES: Record<string, Genre[]> = {
  // ===== Hip-Hop (general / production-forward, no strong regional lean) =====
  "The Alchemist": ["West Coast Hip-Hop"],
  "Freddie Gibbs": ["Southern Hip-Hop", "Coke Rap", "Boom Bap", "Jazz Rap"],
  Madlib: ["Jazz Rap", "West Coast Hip-Hop"],
  "Kill Bill: The Rapper": ["Hip-Hop", "Jazz Rap", "Abstract Hip-Hop", "Lo-Fi Hip-Hop"],
  "Nicholas Craven": ["Hip-Hop"],
  "Kenny Segal": ["Abstract Hip-Hop", "West Coast Hip-Hop"],
  Nujabes: ["Instrumental Hip-Hop", "Jazz Rap"],
  "MF DOOM": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop"],
  Madvillain: ["Abstract Hip-Hop", "East Coast Hip-Hop", "West Coast Hip-Hop"],
  Quasimoto: ["Abstract Hip-Hop", "West Coast Hip-Hop"],
  "DJ Premier": ["East Coast Hip-Hop", "Boom Bap"],
  "Statik Selektah": ["East Coast Hip-Hop"],
  "Cookin Soul": ["Hip-Hop"],
  "Hit-Boy": ["West Coast Hip-Hop"],
  "Kenny Beats": ["Hip-Hop"],
  "No ID": ["Hip-Hop"],
  "Conductor Williams": ["East Coast Hip-Hop"],
  "Real Bad Man": ["West Coast Hip-Hop"],
  Evidence: ["West Coast Hip-Hop", "Abstract Hip-Hop"],
  "Black Milk": ["Abstract Hip-Hop"],
  "Swizz Beatz": ["East Coast Hip-Hop"],
  "DJ Muggs": ["West Coast Hip-Hop"],
  "Metro Boomin": ["Southern Hip-Hop"],
  "DJ Shadow": ["Trip Hop", "West Coast Hip-Hop"],
  Blockhead: ["Abstract Hip-Hop", "East Coast Hip-Hop"],
  "Danger Mouse": ["Hip-Hop"],
  "J Dilla": ["Abstract Hip-Hop"],
  Futurewave: ["Hip-Hop"], // producer

  // ===== East Coast Hip-Hop =====
  "billy woods": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop", "Jazz Rap"],
  "E L U C I D": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop"],
  "Armand Hammer": ["Abstract Hip-Hop", "East Coast Hip-Hop"],
  "Boldy James": ["East Coast Hip-Hop", "Jazz Rap", "Gangsta Rap", "Drumless"],
  "Roc Marciano": ["East Coast Hip-Hop", "Coke Rap", "Drumless"],
  Ka: ["East Coast Hip-Hop", "Abstract Hip-Hop", "Abstract Hip-Hop", "Drumless"],
  JPEGMAFIA: ["Experimental Hip-Hop", "East Coast Hip-Hop"],
  "Westside Gunn": ["East Coast Hip-Hop", "Coke Rap", "Drumless"],
  "Mach-Hommy": ["East Coast Hip-Hop", "Abstract Hip-Hop", "Jazz Rap", "Drumless"],
  "Joey Bada$$": ["East Coast Hip-Hop", "Jazz Rap", "Boom Bap"],
  "Rome Streetz": ["East Coast Hip-Hop", "Coke Rap", "Drumless"],
  "Benny The Butcher": ["East Coast Hip-Hop", "Coke Rap"],
  "Conway the Machine": ["East Coast Hip-Hop", "Coke Rap"],
  Griselda: ["East Coast Hip-Hop", "Coke Rap"],
  "R.A.P. Ferreira": ["Abstract Hip-Hop", "Experimental Hip-Hop", "Jazz Rap"],
  "Aesop Rock": ["Abstract Hip-Hop", "East Coast Hip-Hop"],
  "El-P": ["Abstract Hip-Hop", "East Coast Hip-Hop", "Experimental Hip-Hop"],
  "Run The Jewels": ["East Coast Hip-Hop"],
  "Killer Mike": ["Southern Hip-Hop"],
  MIKE: ["Abstract Hip-Hop", "East Coast Hip-Hop", "Jazz Rap", "Drumless"],
  "Open Mike Eagle": ["Abstract Hip-Hop", "Jazz Rap", "West Coast Hip-Hop"],
  "AKAI SOLO": ["Abstract Hip-Hop", "East Coast Hip-Hop", "Drumless"],
  "Navy Blue": ["Abstract Hip-Hop", "East Coast Hip-Hop", "Jazz Rap", "Drumless"],
  "Mos Def": ["East Coast Hip-Hop"],
  "Yasiin Bey": ["East Coast Hip-Hop"],
  "Talib Kweli": ["East Coast Hip-Hop"],
  "Black Star": ["East Coast Hip-Hop"],
  "A Tribe Called Quest": ["East Coast Hip-Hop", "Jazz Rap"],
  "Q-Tip": ["East Coast Hip-Hop", "Jazz Rap"],
  Shing02: ["Jazz Rap"],
  "Phife Dawg": ["East Coast Hip-Hop"],
  Raekwon: ["East Coast Hip-Hop", "Boom Bap"],
  "Ghostface Killah": ["East Coast Hip-Hop", "Boom Bap"],
  "Wu-Tang Clan": ["East Coast Hip-Hop", "Boom Bap"],
  RZA: ["East Coast Hip-Hop", "Boom Bap"],
  GZA: ["East Coast Hip-Hop", "Boom Bap"],
  Cappadonna: ["East Coast Hip-Hop"],
  "Killah Priest": ["East Coast Hip-Hop"],
  CZARFACE: ["East Coast Hip-Hop"],
  "Method Man": ["East Coast Hip-Hop"],
  Redman: ["East Coast Hip-Hop"],
  EPMD: ["East Coast Hip-Hop"],
  "Da$h": ["East Coast Hip-Hop", "Gangsta Rap", "Cloud Rap", "Jazz Rap"],
  "Mobb Deep": ["East Coast Hip-Hop", "Boom Bap"],
  Prodigy: ["East Coast Hip-Hop", "Boom Bap"],
  Havoc: ["East Coast Hip-Hop", "Boom Bap"],
  "Big Noyd": ["East Coast Hip-Hop", "Boom Bap"],
  "Big L": ["East Coast Hip-Hop", "Boom Bap"],
  "Shabazz Palaces": ["Abstract Hip-Hop", "Experimental Hip-Hop", "West Coast Hip-Hop"],
  "Sean Price": ["Boom Bap", "East Coast Hip-Hop"],
  "Gang Starr": ["East Coast Hip-Hop", "Boom Bap"],
  Guru: ["East Coast Hip-Hop", "Boom Bap"],
  "Black Thought": ["East Coast Hip-Hop", "Conscious Hip-Hop", "Jazz Rap"],
  "The Roots": ["East Coast Hip-Hop", "Jazz Rap"],
  "The Notorious B.I.G.": ["East Coast Hip-Hop", "Boom Bap", "Gangsta Rap"],
  AZ: ["East Coast Hip-Hop"],
  "Big Pun": ["East Coast Hip-Hop", "Boom Bap"],
  Nas: ["East Coast Hip-Hop", "Boom Bap", "Pop Rap"],
  "JAŸ-Z": ["East Coast Hip-Hop", "Coke Rap"],
  "Slick Rick": ["East Coast Hip-Hop", "Boom Bap"],
  "Your Old Droog": ["East Coast Hip-Hop"],
  "Fly Anakin": ["East Coast Hip-Hop", "Abstract Hip-Hop", "Drumless"],
  "Estee Nack": ["East Coast Hip-Hop", "Experimental Hip-Hop", "Gangsta Rap", "Drumless"],
  "Dr. Yen Lo": ["East Coast Hip-Hop", "Abstract Hip-Hop"],
  PremRock: ["East Coast Hip-Hop", "Abstract Hip-Hop"],
  ShrapKnel: ["East Coast Hip-Hop", "Abstract Hip-Hop"],
  "38 Spesh": ["East Coast Hip-Hop", "Gangsta Rap"],
  "Tha God Fahim": ["East Coast Hip-Hop", "Drumless"],
  "Stove God Cooks": ["East Coast Hip-Hop", "Coke Rap"],
  "Tee Grizzley": ["Hip-Hop", "Trap", "Gangsta Rap"],
  "Playboi Carti": ["Southern Hip-Hop", "Trap", "Cloud Rap", "Plugg", "Rage"],
  "Lil Uzi Vert": ["Trap", "Pop Rap", "East Coast Hip-Hop"],
  "Main Attrakionz": ["Cloud Rap", "West Coast Hip-Hop"],
  "King Von": ["Hip-Hop", "Trap", "Gangsta Rap"],
  "Lil Durk": ["Hip-Hop", "Trap", "Gangsta Rap"],
  "Teller Bank$": ["Experimental Hip-Hop", "Abstract Hip-Hop", "Jazz Rap"],
  "Kirk Knight": ["East Coast Hip-Hop"],
  "Nightmargin": ["Ambient", "IDM", "Downtempo"],
  "what is your name?": ["Shoegaze", "Post-Rock", "Indie Rock"],
  "Kamaal Williams": ["Nu Jazz"],
  "CJ Fly": ["East Coast Hip-Hop"],
  "Chuck Strangers": ["East Coast Hip-Hop"],
  "Dyemond Lewis": ["East Coast Hip-Hop"],
  "T'nah Apex": ["East Coast Hip-Hop"],
  "A-F-R-O": ["Boom Bap", "West Coast Hip-Hop"],
  "Ashley Johnson": ["Folk"],
  "John michel": ["Jazz Rap", "Conscious Hip-Hop", "Chipmunk Soul"],
  "Aaron May": ["Jazz Rap", "Southern Hip-Hop"],
  "Boards of Canada": ["Ambient", "IDM", "Downtempo"],
  "Joey Valence & Brae": ["East Coast Hip-Hop"],
  "Force Of Nature": ["Jazz Rap"],
  "Ghais Guevara": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop"],
  "Roland Johnson": ["Hip-Hop"],
  Despot: ["East Coast Hip-Hop"],
  "Homeboy Sandman": ["Abstract Hip-Hop", "East Coast Hip-Hop"],
  Wiki: ["East Coast Hip-Hop", "Abstract Hip-Hop"],
  "Quelle Chris": ["Abstract Hip-Hop"],
  Jadakiss: ["East Coast Hip-Hop"],
  "Fat Joe": ["East Coast Hip-Hop"],
  "Young Dolph": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "Key Glock": ["Southern Hip-Hop", "Trap"],
  Lukah: ["Abstract Hip-Hop", "Southern Hip-Hop"],
  "Little Brother": ["East Coast Hip-Hop", "Boom Bap"],
  Phonte: ["East Coast Hip-Hop", "R&B/Soul"],
  "9th Wonder": ["East Coast Hip-Hop"],
  "Pete Rock": ["East Coast Hip-Hop", "Jazz Rap", "Boom Bap"],
  "Count Bass D": ["East Coast Hip-Hop"],
  "Black Moon": ["East Coast Hip-Hop", "Boom Bap"],
  "Smif-N-Wessun": ["East Coast Hip-Hop", "Boom Bap"],
  "MC Eiht": ["West Coast Hip-Hop", "Gangsta Rap"],
  Maxo: ["Abstract Hip-Hop", "Lo-Fi Hip-Hop", "West Coast Hip-Hop"],
  Cavalier: ["Abstract Hip-Hop", "East Coast Hip-Hop"],
  "Moor Mother": ["Abstract Hip-Hop", "East Coast Hip-Hop"],
  "Mike Ladd": ["Abstract Hip-Hop", "East Coast Hip-Hop"],
  "Pink Siifu": ["Abstract Hip-Hop", "Drumless", "Jazz Rap", "Experimental Hip-Hop"],
  "al.divino": ["East Coast Hip-Hop", "Abstract Hip-Hop", "Experimental Hip-Hop", "Gangsta Rap", "Drumless"],
  "Gabe 'Nandez": ["East Coast Hip-Hop", "Abstract Hip-Hop"],
  Preservation: ["Abstract Hip-Hop", "East Coast Hip-Hop"],
  "Hermit and the Recluse": ["East Coast Hip-Hop", "Abstract Hip-Hop"],
  Ransom: ["East Coast Hip-Hop", "Gangsta Rap", "Jazz Rap", "Boom Bap", "Drumless"],
  "Big Ghost Ltd": ["East Coast Hip-Hop", "Gangsta Rap"],
  "Willie The Kid": ["East Coast Hip-Hop"],
  Clipse: ["East Coast Hip-Hop", "Coke Rap"],
  "Pusha T": ["East Coast Hip-Hop", "Coke Rap"],
  Malice: ["East Coast Hip-Hop", "Coke Rap"],
  "Planet Asia": ["West Coast Hip-Hop", "Drumless", "Gangsta Rap"],
  "Durag Dynasty": ["West Coast Hip-Hop"],
  Tristate: ["West Coast Hip-Hop"],
  "Killer Ben": ["West Coast Hip-Hop"],

  // ===== West Coast Hip-Hop =====
  "Kendrick Lamar": ["West Coast Hip-Hop", "Jazz Rap", "Conscious Hip-Hop"],
  "Dr. Dre": ["West Coast Hip-Hop", "Gangsta Rap"],
  Xzibit: ["West Coast Hip-Hop", "Gangsta Rap"],
  "Snoop Dogg": ["West Coast Hip-Hop", "Gangsta Rap"],
  "Kanye West": ["Chipmunk Soul", "Pop Rap"],
  "Kid Cudi": ["Hip-Hop", "Pop Rap"],
  "KIDS SEE GHOSTS": ["Hip-Hop"], // duo: Kanye West + Kid Cudi
  "A$AP Rocky": ["Cloud Rap", "East Coast Hip-Hop"],
  "ScHoolboy Q": ["West Coast Hip-Hop", "Trap", "Gangsta Rap"],
  "Vince Staples": ["West Coast Hip-Hop", "Jazz Rap"],
  "Earl Sweatshirt": ["Abstract Hip-Hop", "Jazz Rap", "Experimental Hip-Hop", "Drumless", "West Coast Hip-Hop"],
  "Tyler, The Creator": ["Hip-Hop", "West Coast Hip-Hop", "Pop Rap"],
  Logic: ["Jazz Rap", "Pop Rap", "East Coast Hip-Hop"],
  "Domo Genesis": ["West Coast Hip-Hop"],
  "Denzel Curry": ["Southern Hip-Hop", "Alternative Trap"],
  "Curly Castro": ["East Coast Hip-Hop", "Abstract Hip-Hop", "Experimental Hip-Hop"],
  "Mac Miller": ["Jazz Rap", "Pop Rap", "East Coast Hip-Hop"],
  "Jay Rock": ["West Coast Hip-Hop"],
  "Ab-Soul": ["West Coast Hip-Hop"],
  "Isaiah Rashad": ["Southern Hip-Hop", "Jazz Rap"],
  "Baby Keem": ["West Coast Hip-Hop", "Pop Rap"],
  "Jay Worthy": ["West Coast Hip-Hop", "Gangsta Rap"],
  MED: ["West Coast Hip-Hop", "Abstract Hip-Hop"],
  Blu: ["West Coast Hip-Hop", "Abstract Hip-Hop", "Jazz Rap"],
  Exile: ["West Coast Hip-Hop", "Abstract Hip-Hop", "Jazz Rap"],
  "Blu & Exile": ["West Coast Hip-Hop", "Abstract Hip-Hop", "Jazz Rap"],
  "2Pac": ["West Coast Hip-Hop", "Gangsta Rap"],
  "Oh No": ["West Coast Hip-Hop", "Abstract Hip-Hop"],
  "Travis Scott": ["Southern Hip-Hop", "Trap", "Pop Rap"],
  Problem: ["West Coast Hip-Hop"],

  // ===== Southern Hip-Hop =====
  Outkast: ["Southern Hip-Hop", "Jazz Rap"],
  "Big Boi": ["Southern Hip-Hop"],
  "André 3000": ["Southern Hip-Hop", "Jazz Rap", "Pop Rap"],
  "J. Cole": ["Conscious Hip-Hop", "Pop Rap", "Southern Hip-Hop"],
  "Lupe Fiasco": ["Abstract Hip-Hop", "Jazz Rap"],
  "Big K.R.I.T.": ["Southern Hip-Hop"],
  "Curren$y": ["Southern Hip-Hop", "Jazz Rap", "Gangsta Rap", "Drumless"],
  "Larry June": ["West Coast Hip-Hop", "Jazz Rap", "Trap", "Gangsta Rap", "Drumless"],
  "Action Bronson": ["East Coast Hip-Hop", "Drumless", "Jazz Rap"],
  "EST Gee": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "Big Sean": ["Hip-Hop"],
  "Future": ["Southern Hip-Hop", "Trap"],
  "Gucci Mane": ["Southern Hip-Hop", "Trap"],
  "Young Thug": ["Southern Hip-Hop", "Trap"],
  "Juicy J": ["Southern Hip-Hop", "Trap"],
  "Polo G": ["Hip-Hop", "Trap", "Gangsta Rap"],
  "Pooh Shiesty": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "Booka600": ["Southern Hip-Hop", "Trap"],
  "Lil Yachty": ["Southern Hip-Hop", "Trap"],
  "Doodie Lo": ["Southern Hip-Hop", "Trap"],
  "Only The Family": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "21 Savage": ["Southern Hip-Hop", "Trap"],
  Bas: ["East Coast Hip-Hop"],
  EARTHGANG: ["Southern Hip-Hop", "Trap"],
  "Young Dro": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "BIG30": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "King Chip": ["Southern Hip-Hop"],
  "Rick Ross": ["Southern Hip-Hop", "Coke Rap"],
  "Lil Baby": ["Southern Hip-Hop", "Trap"],
  "Lil Wayne": ["Southern Hip-Hop", "Trap", "Pop Rap"],
  "T.I.": ["Southern Hip-Hop"],
  "Hotboii": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "NLE Choppa": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "Moneybagg Yo": ["Southern Hip-Hop", "Trap", "Gangsta Rap"],
  "Chief Keef": ["Hip-Hop", "Trap"],
  "Lil Reese": ["Hip-Hop", "Trap"],
  "BigWalkDog": ["Southern Hip-Hop", "Trap"],
  "Sheck Wes": ["Trap", "East Coast Hip-Hop"],
  "DJ Khaled": ["Southern Hip-Hop"],
  "Wiz Khalifa": ["East Coast Hip-Hop"],
  "Marshmello": ["Electronic"],
  "50 Cent": ["East Coast Hip-Hop"],
  "Lloyd Banks": ["East Coast Hip-Hop"],
  "B.o.B": ["Southern Hip-Hop"],

  // ===== Abstract / experimental hip-hop (no strong region) =====
  "clipping.": ["Abstract Hip-Hop", "Experimental Hip-Hop", "Industrial Hip-Hop", "West Coast Hip-Hop"],
  "Daveed Diggs": ["Abstract Hip-Hop", "West Coast Hip-Hop"],
  "Death Grips": ["Abstract Hip-Hop", "Experimental Hip-Hop", "West Coast Hip-Hop"],
  BUSDRIVER: ["Abstract Hip-Hop", "Experimental Hip-Hop", "West Coast Hip-Hop"],
  "Moka Only": ["Abstract Hip-Hop"],
  "Serengeti": ["Abstract Hip-Hop", "Experimental Hip-Hop"],
  cropscropscrops: ["Abstract Hip-Hop", "Experimental Hip-Hop"],
  Vaygrnt: ["Abstract Hip-Hop", "Experimental Hip-Hop"],
  "Niontay": ["Abstract Hip-Hop"],
  "redveil": ["Jazz Rap", "East Coast Hip-Hop", "Conscious Hip-Hop"],
  "McKinley Dixon": ["Conscious Hip-Hop", "Jazz Rap", "Southern Hip-Hop"],
  "Sampha": ["R&B/Soul", "Electronic"],
  "Quadeca": ["Indietronica"],
  "IDK": ["Trap", "Alternative Trap", "East Coast Hip-Hop"],
  "MAVI": ["Abstract Hip-Hop", "Jazz Rap", "Southern Hip-Hop"],
  "Saba": ["Jazz Rap"],
  "Smino": ["Hip-Hop", "R&B/Soul", "Pop Rap"],
  "Lute": ["Southern Hip-Hop"],
  "Spillage Village": ["Southern Hip-Hop"],
  "Little Simz": ["Conscious Hip-Hop"],
  "slowthai": ["Hip-Hop"],
  "Dreamville": ["Southern Hip-Hop"],

  "dälek": ["Experimental Hip-Hop", "Industrial Hip-Hop", "Abstract Hip-Hop", "East Coast Hip-Hop"],

  // ===== Rap/metal/rock crossover acts (own entry, not major-genre inferred) =====
  "JID": ["Southern Hip-Hop", "Alternative Trap"],
  "Joyner Lucas": ["East Coast Hip-Hop"],
  "LUCKI": ["Cloud Rap", "Trap", "Plugg"],
  "Eminem": ["East Coast Hip-Hop", "Pop Rap"],
  "Bad Meets Evil": ["East Coast Hip-Hop"],
  "Royce Da 5'9\"": ["Hip-Hop", "East Coast Hip-Hop"],
  "Danny Brown": ["Abstract Hip-Hop", "Experimental Hip-Hop"],
  "Cities Aviv": ["Abstract Hip-Hop", "Experimental Hip-Hop", "Cloud Rap", "Drumless", "Southern Hip-Hop"],
  "Injury Reserve": ["Abstract Hip-Hop", "Experimental Hip-Hop"],
  heavensouls: ["Abstract Hip-Hop", "Experimental Hip-Hop"],
  Stickerbush: ["Abstract Hip-Hop", "Experimental Hip-Hop"],
  "Yelawolf": ["Southern Hip-Hop"],
  "Cordae": ["East Coast Hip-Hop"],
  "Drake": ["Hip-Hop", "Trap", "Pop Rap"],
  "Common": ["East Coast Hip-Hop", "Jazz Rap"],
  "2 Chainz": ["Southern Hip-Hop", "Trap"],
  "Pharrell Williams": ["Hip-Hop", "R&B/Soul"],
  "Busta Rhymes": ["East Coast Hip-Hop"],
  "A$AP Ferg": ["East Coast Hip-Hop"],
  "Lil B": ["West Coast Hip-Hop", "Cloud Rap"],
  "Slum Village": ["Abstract Hip-Hop", "Jazz Rap"],
  "The Pharcyde": ["West Coast Hip-Hop", "Abstract Hip-Hop", "Jazz Rap"],
  "De La Soul": ["East Coast Hip-Hop", "Jazz Rap"],
  "B-Real": ["West Coast Hip-Hop"],
  Eve: ["East Coast Hip-Hop"],
  "Central Cee": ["Hip-Hop", "Trap"],
  "Capital Steez": ["East Coast Hip-Hop"],
  Oxxxymiron: ["Conscious Hip-Hop"],
  Rav: ["Abstract Hip-Hop", "Jazz Rap", "Lo-Fi Hip-Hop"], // "lo-fi hip-hop" per user, same bucket as Kill Bill: The Rapper
  "Airospace": ["Abstract Hip-Hop", "Lo-Fi Hip-Hop", "Experimental Hip-Hop", "Cloud Rap"],
  Scuare: ["Abstract Hip-Hop", "Jazz Rap", "Lo-Fi Hip-Hop"], // same as Rav per user
  "Charles Hamilton": ["Chipmunk Soul", "Pop Rap", "East Coast Hip-Hop"],
  "Jonathan Snipes": ["Abstract Hip-Hop", "West Coast Hip-Hop"],
  "Slava KPSS": ["Abstract Hip-Hop"],
  Blackchai: ["Abstract Hip-Hop"],
  "Ba Pace": ["Abstract Hip-Hop"],
  "Messiah Musik": ["Hip-Hop"], // producer
  "Controller 7": ["Hip-Hop"], // producer
  "William Hutson": ["Abstract Hip-Hop", "West Coast Hip-Hop"],
  "Nickelus F": ["Boom Bap", "Abstract Hip-Hop", "Southern Hip-Hop"],
  "jev.": ["East Coast Hip-Hop", "Boom Bap"],
  "BabyTron": ["Trap"],
  "SpaceGhostPurrp": ["Cloud Rap", "Southern Hip-Hop", "Trap", "Chopped and Screwed"],
  "SALEM": ["Witch House"],
  "Chris Travis": ["Cloud Rap", "Trap", "Southern Hip-Hop"],
  "Black Kray": ["Cloud Rap", "Southern Hip-Hop", "Trap", "Experimental Hip-Hop"],
  "Jane Remover": [
    "Experimental Hip-Hop",
    "Noise Pop",
    "Indietronica",
    "Dream Pop",
    "Glitch Pop",
  ],

  // ===== Jazz =====
  "Robert Glasper": ["Jazz", "R&B/Soul"],
  "Miles Davis": ["Jazz"],
  "Yusef Lateef": ["Jazz"],
  "John Coltrane": ["Jazz"],
  "Bill Evans": ["Jazz"],
  "Ryo Fukui": ["Jazz"],
  "Thundercat": ["Jazz", "R&B/Soul", "Electronic"],
  "Shabaka Hutchings": ["Jazz"],
  "Uyama Hiroto": ["Jazz Rap", "Instrumental Hip-Hop"],
  "Sterling Toles": ["Jazz Rap", "Abstract Hip-Hop"],
  "Oliver Crosby": ["Nu Jazz"],
  "Takero Ogata": ["Nu Jazz"],

  // ===== R&B / Soul =====
  "Erykah Badu": ["R&B/Soul"],
  "Jill Scott": ["R&B/Soul"],
  "John Legend": ["R&B/Soul"],
  "Marvin Gaye": ["R&B/Soul"],
  "Dwele": ["R&B/Soul"],
  "Anderson .Paak": ["R&B/Soul", "West Coast Hip-Hop"],
  "SZA": ["R&B/Soul"],
  "Kelela": ["R&B/Soul", "Electronic"],
  "Kali Uchis": ["R&B/Soul", "Pop"],
  "Bilal": ["R&B/Soul"],
  "BJ The Chicago Kid": ["R&B/Soul"],
  "Chrisette Michele": ["R&B/Soul"],
  "Ms. Lauryn Hill": ["R&B/Soul", "East Coast Hip-Hop"],
  "Goapele": ["R&B/Soul"],
  MINMI: ["R&B/Soul"],
  "Free Nationals": ["R&B/Soul", "West Coast Hip-Hop"],
  "6LACK": ["R&B/Soul"],
  "Esthero": ["R&B/Soul", "Trip Hop"],
  "Ari Lennox": ["R&B/Soul"],
  "Anna Wise": ["R&B/Soul"],
  "Bee Gees": ["Disco", "Pop", "Soft Rock"],

  // ===== Rock =====
  "Bark Psychosis": ["Post-Rock", "Art Rock"],
  "Queens of the Stone Age": ["Art Rock", "Alternative Rock", "Stoner Rock", "Hard Rock"],
  "Radiohead": ["Alternative Rock", "Art Rock"],
  Failure: ["Grunge"],
  "The Rolling Stones": ["Rock"],
  "Paramore": ["Alternative Rock", "Pop Punk"],
  "The Doors": ["Rock"],
  "U2": ["Rock"],
  "Elton John": ["Rock", "Pop"],
  "Frank Ocean": ["R&B/Soul"],
  "Phoebe Bridgers": ["Indie Folk", "Singer-Songwriter", "Indie Rock"],
  "Rex Orange County": ["Pop", "R&B/Soul"],
  "Bon Iver": ["Folk", "Rock"],
  "Jack White": ["Rock"],
  "Benjamin Booker": ["Art Rock"],
  "kessoku band": ["Rock"], // j-rock, per user
  "Ichiko Aoba": ["Folk", "Chamber Folk", "Singer-Songwriter"],
  "Taeko Onuki": ["Pop"],
  "Queen": ["Hard Rock", "Pop Rock"],
  "Carissa's Wierd": ["Slowcore", "Indie Folk"],

  "Black Country, New Road": ["Experimental Rock", "Post-Rock", "Crank Wave", "Art Rock", "Chamber Pop"],
  "Dev Lemons": ["Baggy", "Neo-Psychedelia"],

  // ===== Metal =====
  "Black Sabbath": ["Metal", "Rock", "Heavy Metal"],
  "TOOL": ["Alternative Metal", "Progressive Metal"],
  Deftones: ["Metal", "Shoegaze", "Alternative Metal"],
  "Loathe": ["Metal", "Shoegaze", "Alternative Metal"],
  "Team Sleep": ["Metal", "Shoegaze"],
  "Swans": ["Post-Rock", "Gothic Rock", "Post-Punk", "Experimental Rock"],
  "Robin Callaway": ["Shoegaze", "Post-Rock"],
  "Foals": ["Indie Rock"],
  "bôa": ["Alternative Rock", "Indie Rock"],
  "Kyuss": ["Stoner Rock", "Stoner Metal"],

  // ===== Shoegaze / Slowcore / Post-Rock / Ambient family =====
  "The Microphones": ["Indie Folk", "Psychedelic Folk", "Slacker Rock", "Singer-Songwriter", "Avant-Folk", "Post-Rock"],
  "Mount Eerie": ["Indie Folk", "Slacker Rock", "Singer-Songwriter", "Avant-Folk", "Post-Rock"],
  "Phil Elverum": ["Indie Folk", "Psychedelic Folk", "Slacker Rock", "Singer-Songwriter", "Avant-Folk", "Post-Rock"],
  Slowdive: ["Shoegaze", "Dream Pop"],
  "my bloody valentine": ["Shoegaze", "Noise Pop"],
  "Beach House": ["Dream Pop", "Indie Pop", "Neo-Psychedelia"],
  Panchiko: ["Shoegaze", "Indie Rock"],
  "Red House Painters": ["Slowcore", "Folk Rock"],
  "Sun Kil Moon": ["Singer-Songwriter", "Folk Rock"],
  "Tacoma Radar": ["Slowcore", "Dream Pop"],
  "Have A Nice Life": ["Shoegaze", "Post-Rock", "Post-Punk", "Gothic Rock"],
  Slint: ["Post-Rock", "Math Rock", "Post-Hardcore"],
  "Unwound": ["Post-Rock", "Indie Rock", "Post-Hardcore", "Noise Rock", "Emo"],
  "Godspeed You Black Emperor!": ["Post-Rock" ],
  "Natural Snow Buildings": ["Ambient", "Folk", "Electronic", "Post-Rock", "Avant-Folk", "Drone", "Psychedelic Folk"],
  "Sweet Trip": ["Dream Pop", "Electronic"],
  "Della Zyr": ["Shoegaze", "Dream Pop"],
  Fishmans: ["Neo-Psychedelia", "Dream Pop", "Post-Rock"],
  "Newfound Interest in Connecticut": ["Midwest Emo", "Post-Rock"],
  "On The Might Of Princes": ["Midwest Emo", "Post-Rock"],

  "Songs: Ohia": ["Slowcore", "Contemporary Folk", "Singer-Songwriter", "Alt-Country", "Country Rock"],
  "Jason Molina": ["Slowcore", "Contemporary Folk", "Singer-Songwriter", "Alt-Country", "Country Rock"],
  "Sea Power": ["Post-Rock", "Ambient", "Trip Hop"],
  "Akira Yamaoka": ["Ambient", "Trip Hop", "Alternative Rock"],

  // ===== Trip Hop / downtempo / electronic =====
  "Massive Attack": ["Trip Hop"],
  Portishead: ["Trip Hop"],
  "Flying Lotus": ["Electronic", "West Coast Hip-Hop"],
  KAYTRANADA: ["Electronic", "R&B/Soul"],
  "The Avalanches": ["Sampledelia", "Plunderphonics"],
  "100 gecs": ["Electronic", "Pop", "Hyperpop"],
  "underscores": ["Electronic", "Pop"],
  "Kero Kero Bonito": ["Synthpop", "Indietronica", "Noise Pop", "Indie Pop"],
  "Magdalena Bay": ["Synthpop", "Neo-Psychedelia"],
  "Depeche Mode": ["Synthpop", "Darkwave"],
  "Steins;Gate": ["Electronic"],
  "Steins;Gate 0": ["Electronic"],

  // ===== Pop / misc =====
  "Billie Essco": ["Boom Bap", "Gangsta Rap"],
  "Norah Jones": ["Jazz", "Pop"],
  "Michael Kiwanuka": ["Folk", "R&B/Soul"],
  "Lucy Rose": ["Folk", "Pop"],
  "M.I.A.": ["Pop", "Hip-Hop"],
  "Chris Brown": ["R&B/Soul"],
  "Nate Dogg": ["R&B/Soul", "West Coast Hip-Hop"],

  // ===== Only the region is known =====
  "Meyhem Lauren": ["East Coast Hip-Hop"],
  "Knowledge the Pirate": ["East Coast Hip-Hop"],
  "ANKHLEJOHN": ["East Coast Hip-Hop"],
  "El Cousteau": ["East Coast Hip-Hop"],
  "Breeze Brewin": ["East Coast Hip-Hop"],
  "Ab-Liva": ["East Coast Hip-Hop"],
  "Dice Raw": ["East Coast Hip-Hop"],
  "Truck North": ["East Coast Hip-Hop"],
  "Greg Porn": ["East Coast Hip-Hop"],
  "GoldLink": ["East Coast Hip-Hop"],
  "$NOT": ["Southern Hip-Hop"],
  "Mike Dimes": ["Southern Hip-Hop"],
  "Gunna": ["Southern Hip-Hop"],
  "Gunplay": ["Southern Hip-Hop"],
  "Kenny Mason": ["Southern Hip-Hop"],
  "Takeoff": ["Southern Hip-Hop"],
  "DaBaby": ["Southern Hip-Hop"],
  "Young Nudy": ["Southern Hip-Hop"],
  "Southside": ["Southern Hip-Hop"],
  "DJ Drama": ["Southern Hip-Hop"],
};

/**
 * Walks every ancestor of `genre` per PARENT_GENRE, transitively (not just
 * one hop) - e.g. "Pop Punk" -> "Punk" -> "Rock" all get added, not just the
 * direct parent "Punk". A genre with more than one parent (e.g.
 * "Indietronica" -> "Electronic" AND "Pop") walks every branch. Adds into
 * `into` directly rather than returning a new Set each call, since this is
 * called once per genre per artist per track across the whole dataset.
 */
function addAncestors(genre: string, into: Set<string>): void {
  const parents = PARENT_GENRE[genre];
  if (!parents) return;
  for (const p of parents) {
    if (!into.has(p)) {
      into.add(p);
      addAncestors(p, into);
    }
  }
}

/**
 * Given a track's resolved scoringArtists, returns every genre any of them
 * are classified under, PLUS every ANCESTOR genre implied by PARENT_GENRE,
 * walked transitively up the whole chain (deduplicated) - so an
 * ARTIST_GENRES entry only ever needs to list the most specific genre(s),
 * never any of its ancestors too; tagging an artist with just "Pop Punk"
 * also credits "Punk" and "Rock" automatically, however many levels deep
 * the chain goes. Returns [UNTAGGED_GENRE] if none of the credited/scoring
 * artists are in ARTIST_GENRES at all.
 */
export function genresForArtists(scoringArtists: string[]): string[] {
  const result = new Set<string>();
  for (const artist of scoringArtists) {
    for (const g of artistGenreClosure(artist)) result.add(g);
  }
  if (result.size === 0) return [UNTAGGED_GENRE];
  return Array.from(result);
}

/** The given genres plus every ancestor PARENT_GENRE implies for them. */
export function withParentGenres(genres: readonly string[]): string[] {
  const result = new Set<string>();
  for (const g of genres) {
    result.add(g);
    addAncestors(g, result);
  }
  return Array.from(result);
}

/** ARTIST_GENRES entry for a name, guarding against inherited Object keys. */
function listedGenres(artist: string): Genre[] | undefined {
  return Object.hasOwn(ARTIST_GENRES, artist) ? ARTIST_GENRES[artist] : undefined;
}

/**
 * One artist's genres plus all their ancestors, cached - the stats functions
 * ask for this per artist per track on every filter change, and the tables
 * never change at runtime.
 */
const closureCache = new Map<string, readonly string[]>();
function artistGenreClosure(artist: string): readonly string[] {
  let closure = closureCache.get(artist);
  if (!closure) {
    closure = withParentGenres(listedGenres(artist) ?? []);
    closureCache.set(artist, closure);
  }
  return closure;
}

/**
 * Same artist->genre lookup as genresForArtists, but WITHOUT the ancestor
 * walk - just the most-specific tag(s) ARTIST_GENRES actually lists for each
 * artist (e.g. "Pop Punk" alone, not "Pop Punk"/"Punk"/"Rock"). Bucketing
 * (genreTotals etc.) needs the full ancestor closure so a "Rock" filter
 * catches a Pop Punk track too, but a per-track DISPLAY chip (Replay's own
 * card) showing every ancestor alongside the specific tag would just be
 * redundant noise - "Pop Punk" already implies "Rock" to anyone reading it.
 * Returns [UNTAGGED_GENRE] under the same "nobody recognized" condition.
 */
export function directGenresForArtists(scoringArtists: string[]): string[] {
  const result = new Set<string>();
  for (const artist of scoringArtists) {
    for (const g of listedGenres(artist) ?? []) result.add(g);
  }
  if (result.size === 0) return [UNTAGGED_GENRE];
  return Array.from(result);
}

/** Genres that describe the artist (where they're from, writing their own songs), not how a song sounds. */
const ARTIST_WIDE_GENRES: ReadonlySet<string> = new Set<Genre>([
  "East Coast Hip-Hop",
  "West Coast Hip-Hop",
  "Southern Hip-Hop",
  "Singer-Songwriter",
]);

/** The artist-wide genres of everyone in the list. */
export function artistWideGenresFor(scoringArtists: string[]): string[] {
  return directGenresForArtists(scoringArtists).filter((g) => ARTIST_WIDE_GENRES.has(g));
}
