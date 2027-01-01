import type { Track } from "../data/types";
import {
  directGenresForArtists,
  genresForArtists,
  UNTAGGED_GENRE,
  withParentGenres,
  type Genre,
} from "./artistGenres";
import { normalizeTitle } from "./normalizeTitle";

/** How one song's genres differ from its artists' ARTIST_GENRES. */
export interface SongGenreChange {
  /** Genres the song has on top of its artists'. */
  include?: Genre[];
  /**
   * Artist genres that don't fit this song. Excluding a genre also excludes
   * its subgenres: without "Hip-Hop", "Boom Bap" goes too. `include` is
   * applied afterwards, so it can bring a genre back.
   */
  exclude?: Genre[];
}

/** A song's complete genre list, used instead of its artists' genres. */
export type SongGenreList = [Genre, ...Genre[]];

export type SongGenreEntry = SongGenreList | SongGenreChange;

/**
 * Genres for individual songs: artist -> song title -> entry. A song not
 * listed here just has its artists' genres. An entry is either:
 *
 * - a full list, main genre first, which replaces the artists' genres: ["Shoegaze"]
 * - a change to the artists' genres: { include: ["Shoegaze"], exclude: ["Metal"] }
 *
 * - Artist: any one artist credited on the song, spelled as in the song lists.
 *   The entry applies to every artist on the song.
 * - Title: as in the song lists, including any "(feat. ...)". Upper/lower case
 *   and release tags ("- 2005 Remaster") don't matter.
 * - Genres: only the most specific ones, as in ARTIST_GENRES. Parent genres
 *   are added automatically.
 *
 * A full list also replaces regional genres ("East Coast Hip-Hop"), so repeat
 * them where they apply.
 *
 * An entry applies to the song in everyone's lists, in every month.
 * `npm run build:api` warns about entries that match no song.
 */
export const SONG_GENRES: Record<string, Record<string, SongGenreEntry>> = {
  // Natural Snow Buildings, as credited on Spotify.
  "Laurie Bird": {
    "Go Away, Disappear": ["Psychedelic Folk", "Free Folk"],
    "Dead Horses": ["Post-Rock", "Drone", "Ambient"],
    "I Was Always Cold": ["Ambient", "Drone", "Post-Rock"],
    "Away, My Ghosts": ["Psychedelic Folk", "Free Folk"],
    "Bloody Snow": ["Psychedelic Folk", "Lo-Fi"],
    "John Carpenter": ["Post-Rock", "Drone", "Psychedelic Folk"],
    "Carved Heart": ["Avant-Folk", "Ambient"],
    "Interstate Roads": ["Psychedelic Folk", "Ambient"],
    "Wisconsin": ["Post-Rock", "Drone"],
    "Felt Presence, Ghostly Humming": ["Drone", "Ambient", "Post-Rock"],
    "Breaking Waters": ["Psychedelic Folk", "Ambient"],
    "The Cover-Up": ["Singer-Songwriter", "Psychedelic Folk"],
  },
  "Songs: Ohia": {
    "Blue Factory Flame": ["Slowcore", "Alt-Country", "Contemporary Folk"],
  },
  "Sun Kil Moon": {
    "Duk Koo Kim": ["Slowcore", "Folk Rock"],
    "Carry Me Ohio": ["Folk Rock", "Singer-Songwriter", "Slowcore", "Alt-Country"],
  },
  "Red House Painters": {
    "24": ["Slowcore", "Dream Pop"],
    "Strawberry Hill": ["Slowcore", "Dream Pop"],
    "Dragonflies": ["Slowcore", "Folk Rock", "Dream Pop"],
    "Smokey": ["Slowcore", "Folk Rock"],
    "Japanese to English": ["Slowcore"],
    "Mistress": ["Shoegaze", "Slowcore"],
    "Grace Cathedral Park": ["Folk Rock", "Slowcore"],
    "Funhouse": ["Slowcore"],
    "Things Mean A Lot": ["Slowcore"],
    "Katy Song": ["Slowcore", "Folk Rock"],
    "Medicine Bottle": ["Slowcore", "Post-Rock"],
  },
  "Carissa's Wierd": {
    "September Come Take This Heart Away": ["Slowcore", "Chamber Pop", "Indie Folk"],
    "So You Wanna Be A Superhero": ["Slowcore", "Chamber Pop", "Indie Folk"],
    "Lazy Eyelids": ["Slowcore", "Lo-Fi"],
    "They'll Only Miss You When You Leave": ["Slowcore", "Chamber Pop"],
    "Farewell to All These Rotten Teeth": ["Slowcore", "Chamber Pop", "Indie Folk"],
    "Silently Leaving the Room": ["Slowcore", "Indie Folk"],
    "Sofisticated Fuck Princess Please Leave Me Alone": ["Slowcore", "Chamber Pop"],
    "Ignorant Piece of Shit": ["Slowcore", "Chamber Pop", "Indie Folk"],
    "You Should Be Hated Here": ["Slowcore", "Chamber Pop", "Indie Folk"],
  },
  "Tacoma Radar": {
    "Falling Dead Stars": ["Slowcore", "Dream Pop", "Shoegaze"],
  },
  "The Microphones": {
    "I. The Sun": ["Avant-Folk", "Post-Rock", "Tribal Ambient"],
    "II. Solar System": ["Psychedelic Folk", "Indie Folk", "Lo-Fi"],
    "III. Universe": ["Psychedelic Folk", "Avant-Folk"],
    "IV. Mount Eerie": ["Avant-Folk", "Psychedelic Folk", "Sound Collage", "Tribal Ambient", "Musique Concrète"],
    "The Glow": ["Drone", "Noise Rock", "Psychedelic Folk"],
    "The Pull": ["Indie Folk", "Psychedelic Folk"],
    "The Breeze": ["Indie Folk", "Psychedelic Folk"],
    "I Felt My Size": ["Slacker Rock", "Indie Folk", "Lo-Fi"],
    "The Gleam, Pt. 2": ["Indie Folk", "Psychedelic Folk"],
    "Samurai Sword": ["Noise Rock", "Slacker Rock"],
    "I Felt Your Shape": ["Indie Folk", "Lo-Fi"],
    "The Glow, Pt. 2": ["Slacker Rock", "Noise Rock"],
    "The Moon": ["Slacker Rock"],
    "I Want Wind to Blow": ["Indie Folk", "Slacker Rock"],
    "Map": ["Noise Rock", "Slacker Rock"],
    "Headless Horseman": ["Indie Folk", "Psychedelic Folk"],
    "My Roots Are Strong and Deep": ["Psychedelic Folk", "Indie Folk"],
    "You'll Be in the Air": ["Indie Folk", "Psychedelic Folk"],
    "I Want to Be Cold": ["Indie Folk", "Lo-Fi"],
    "I Am Bored": ["Indie Folk", "Lo-Fi"],
  },
  "Slint": {
    "Nosferatu Man": ["Post-Hardcore", "Math Rock", "Post-Rock"],
    "Washer": ["Slowcore", "Post-Rock"],
    "Good Morning, Captain": ["Post-Hardcore", "Post-Rock"],
    "Breadcrumb Trail": ["Post-Hardcore", "Post-Rock"],
    "Glenn": ["Post-Rock", "Math Rock"],
    "Don, Aman": ["Post-Rock", "Spoken Word", "Slowcore"],
  },
  "Unwound": {
    "Lady Elect": ["Indie Rock", "Post-Hardcore"],
    "For Your Entertainment": ["Post-Hardcore", "Noise Rock"],
    "Below the Salt": ["Post-Rock", "Experimental Rock"],
    "October All Over": ["Indie Rock", "Post-Rock", "Post-Hardcore"],
  },
  "On The Might Of Princes": {
    "And the Hat Stays On": ["Midwest Emo", "Post-Hardcore", "Post-Rock"],
    "For Meg": ["Screamo", "Midwest Emo", "Post-Rock"],
  },
  "TOOL": {
    "The Patient": ["Progressive Metal", "Alternative Metal"],
    "Parabola": ["Alternative Metal", "Progressive Metal", "Progressive Rock"],
    "Stinkfist": ["Alternative Metal", "Progressive Metal", "Progressive Rock"],
    "Forty Six & 2": ["Progressive Metal", "Alternative Metal"],
  },
  "Black Country, New Road": {
    "Athens, France": ["Post-Rock", "Crank Wave", "Math Rock", "Spoken Word"],
    "Science Fair": ["Crank Wave", "Experimental Rock", "Noise Rock"],
  },
  "Dev Lemons": {
    "another word you say": ["Post-Hardcore", "Shoegaze"],
    "let you": ["Baggy", "Neo-Psychedelia", "Alt-Pop"],
  },
  "Kero Kero Bonito": {
    "You Know How It Is": ["Noise Pop", "Power Pop", "Twee Pop"],
    "Only Acting": ["Noise Pop", "Power Pop", "Indie Pop"],
    "Break": ["Electropop", "Pop Rap"],
    "The Princess and the Clock": ["Electropop", "Synthpop", "Bitpop"],
    "Visiting Hours": ["Twee Pop", "Noise Pop"],
    "Well Rested": ["House", "Synthpop"],
    "Swimming": ["Dream Pop", "Indie Pop"],
    "Make Believe": ["Synthpop", "Twee Pop", "Hypnagogic Pop"],
  },
  "dälek": {
    "Spiritual Healing": ["Industrial Hip-Hop", "Noise Rap", "Experimental Hip-Hop"],
    "Speak Volumes": ["Abstract Hip-Hop", "Industrial Hip-Hop"],
  },
  "clipping.": {
    "Say the Name": ["Horrorcore", "Industrial Hip-Hop", "Electro-Industrial", "Experimental Hip-Hop"],
    "Story 2": ["Experimental Hip-Hop", "Industrial Hip-Hop", "Hardcore Hip-Hop", "Abstract Hip-Hop"],
  },
  "E L U C I D": {
    "She'd Rather Be a Cyborg Than a Goddess": ["Experimental Hip-Hop", "Industrial Hip-Hop", "Sound Collage", "Abstract Hip-Hop", "East Coast Hip-Hop"],
    "Spellling": ["Experimental Hip-Hop", "Abstract Hip-Hop", "East Coast Hip-Hop"],
    "anatomy angels": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop"],
    "Equiano (feat. Shabaka Hutchings)": ["Jazz Rap", "Abstract Hip-Hop", "East Coast Hip-Hop"],
  },
  "Aesop Rock": {
    "Buffering": ["Abstract Hip-Hop", "Boom Bap", "East Coast Hip-Hop"],
    "One Thing": ["Jazz Rap", "Abstract Hip-Hop", "Art Rap", "East Coast Hip-Hop", "West Coast Hip-Hop"],
    "Church Key": ["Cloud Rap", "Abstract Hip-Hop", "East Coast Hip-Hop"],
    "Coyote Summer": ["Boom Bap", "Jazz Rap", "Abstract Hip-Hop", "East Coast Hip-Hop"],
    "Black List": ["Glitch Hop", "Abstract Hip-Hop", "East Coast Hip-Hop"],
    "Black Plums": ["Abstract Hip-Hop", "Funk", "East Coast Hip-Hop"],
  },
  "R.A.P. Ferreira": {
    "redguard snipers": ["Abstract Hip-Hop", "Jazz Rap", "Art Rap"],
    "RO TALK": ["Jazz Rap", "Abstract Hip-Hop"],
    "NO STARVING ARTISTS": ["Jazz Rap", "Abstract Hip-Hop"],
    "Sound of Horns": ["Abstract Hip-Hop", "Jazz Rap"],
    "CYCLES": ["Abstract Hip-Hop", "Jazz Rap"],
    "Dead Cars": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop"],
    "LAUNDRY": ["Jazz Rap", "Abstract Hip-Hop"],
    "DOLDRUMS": ["Jazz Rap", "Abstract Hip-Hop"],
    "LEAVING HELL": ["Jazz Rap", "Abstract Hip-Hop"],
    "MYTHICAL": ["Jazz Rap", "Abstract Hip-Hop"],
    "spicer and I": ["Jazz Rap", "Abstract Hip-Hop"],
  },
  "Open Mike Eagle": {
    "Legendary Iron Hood": ["Conscious Hip-Hop", "Abstract Hip-Hop", "West Coast Hip-Hop"],
    "Sadface Penance Raps": ["Abstract Hip-Hop", "Art Rap", "West Coast Hip-Hop"],
    "Big Pretty Bridges (3 Days Off In Alburquerque)": ["Abstract Hip-Hop", "Art Rap", "West Coast Hip-Hop"],
    "Trying to Remember What I Aimed At": ["Abstract Hip-Hop", "Art Rap", "West Coast Hip-Hop"],
    "Brick Body Complex": ["Conscious Hip-Hop", "Abstract Hip-Hop", "West Coast Hip-Hop"],
    "She Swear I'm Colorblind (feat. billy woods)": ["Jazz Rap", "Abstract Hip-Hop", "East Coast Hip-Hop", "West Coast Hip-Hop"],
    "Raps For When Its Just You And The Abyss": ["Abstract Hip-Hop", "Art Rap", "West Coast Hip-Hop"],
    "Hymnal": ["Art Rap", "Conscious Hip-Hop", "West Coast Hip-Hop"],
    "Unfinished Concrete Initials (feat. Hemlock Ernst)": ["Abstract Hip-Hop", "Art Rap", "West Coast Hip-Hop"],
    "Multi-Game Arcade Cabinet": ["Abstract Hip-Hop", "Art Rap", "Jazz Rap", "West Coast Hip-Hop"],
    "(How Could Anybody) Feel at Home": ["Abstract Hip-Hop", "Conscious Hip-Hop", "West Coast Hip-Hop"],
    "Dark Comedy Morning Show": ["Abstract Hip-Hop", "Art Rap", "West Coast Hip-Hop"],
    "contraband (the plug has bags of me)": ["Conscious Hip-Hop", "Abstract Hip-Hop", "Lo-Fi Hip-Hop", "West Coast Hip-Hop"],
    "woke up knowing everything (opening theme)": ["Abstract Hip-Hop", "Jazz Rap", "Conscious Hip-Hop", "West Coast Hip-Hop"],
  },
  "Airospace": {
    "sunshine etrnl_we're better as friends (prod. matatabi)": ["Lo-Fi Hip-Hop", "Jazz Rap", "Abstract Hip-Hop"],
  },
  "Bark Psychosis": {
    "Shapeshifting": ["Post-Rock", "Experimental Rock", "Psychedelic Rock"],
    "The Black Meat": ["Post-Rock", "Trip Hop", "Art Rock"],
    "From What Is Said to When It's Read": ["Post-Rock", "Ambient Pop", "Art Rock"],
    "Absent Friend": ["Post-Rock", "Slowcore"],
    "A Street Scene": ["Post-Rock", "Art Rock"],
  },
  "Fishmans": {
    "LONG SEASON - Live": ["Neo-Psychedelia", "Dub", "Dream Pop"],
  },
  "Black Sabbath": {
    "Black Sabbath": ["Traditional Doom Metal", "Heavy Metal"],
    "War Pigs": ["Heavy Metal", "Hard Rock"],
    "N.I.B.": ["Heavy Metal", "Hard Rock"],
  },
  "Godspeed You Black Emperor!": {
    "Moya": ["Post-Rock"],
    "'The Dead Flag Blues' (The Dead Flag Blues (Intro); Slow Moving Trains; The Cowboy...; (;outro)+ # ')": ["Post-Rock", "Spoken Word"],
    "'East Hastings' (''...Nothing's Alrite In Our Life''/Deadflagblues (Reprise); The Sad Mafioso...; Drugs In Tokyo/Black Helicopter)": ["Post-Rock"],
    "'Providence' (Divorce&Fever...; Dead Metheny..; Kicking Horse On Brokenhill; String Loop Manufactured During Downpour...; (no audio); J.L.H. Outro)": ["Post-Rock", "Experimental Rock"],
  },
  "Teller Bank$": {
    "40 Nights ($$$$$$$)": ["Abstract Hip-Hop", "Experimental Hip-Hop"],
  },
  "Kill Bill: the Rapper": {
    "Pork [Remix]": ["Lo-Fi Hip-Hop", "Jazz Rap", "Abstract Hip-Hop"],
  },
  "Milo": {
    "zen scientist": ["Abstract Hip-Hop", "Jazz Rap", "Art Rap"],
    "just us (a reprise for Robert who will never be forgotten)": ["Abstract Hip-Hop", "Glitch Hop"],
    "true nen": ["Abstract Hip-Hop", "Jazz Rap", "West Coast Hip-Hop"],
    "Worlds to Run": ["Experimental Hip-Hop", "Neo-Soul"],
    "rapper": ["Jazz Rap", "Experimental Hip-Hop"],
    "Monologion": ["Abstract Hip-Hop", "Art Rap"],
    "yomilo": ["Abstract Hip-Hop", "Jazz Rap"],
    "an encyclopedia": ["Conscious Hip-Hop", "Abstract Hip-Hop", "Jazz Rap"],
    "Folk-Metaphysics": ["Abstract Hip-Hop", "Art Rap"],
    "song about a raygunn (an ode to Driver)": ["Abstract Hip-Hop", "Jazz Rap"],
  },
  "Cities Aviv": {
    "Power Approaches": ["Experimental Hip-Hop", "Sound Collage", "Plunderphonics", "Ambient"],
    "Standing by the 260": ["Experimental Hip-Hop", "Abstract Hip-Hop", "Cloud Rap", "Drumless"],
    "(I Seen You) Shine": ["Experimental Hip-Hop", "Abstract Hip-Hop", "Drumless"],
    "World Made of Marble": ["Drumless", "Abstract Hip-Hop", "Cloud Rap"],
    "Still": ["Experimental Hip-Hop", "Cloud Rap", "Abstract Hip-Hop"],
    "Voyeurs": ["Cloud Rap", "Experimental Hip-Hop", "Abstract Hip-Hop"],
    "Fool": ["Experimental Hip-Hop", "Cloud Rap", "Abstract Hip-Hop"],
    "FOREVER (2012)": ["Experimental Hip-Hop", "Cloud Rap", "Abstract Hip-Hop"],
    "Dissolve": ["Experimental Hip-Hop", "Cloud Rap", "Abstract Hip-Hop"],
    "Worlds of Pressure": ["Experimental Hip-Hop", "Cloud Rap", "Abstract Hip-Hop"],
    "Operation 8": ["Experimental Hip-Hop", "Ambient", "Abstract Hip-Hop"],
    "the élan vital": ["Abstract Hip-Hop", "Experimental Hip-Hop"],
    "Accompanied by a Blazing Solo": ["Drumless", "Experimental Hip-Hop", "Abstract Hip-Hop"],
  },
  "Newfound Interest in Connecticut": {
    "The Arctic Circle": ["Post-Rock", "Midwest Emo"],
    "The Computers Stopped Exchanging Information": ["Post-Rock", "Midwest Emo", "Math Rock"],
    "And Started Sharing Stories": ["Midwest Emo", "Math Rock"],
    "On My Back Watching The Northern Lights Recede": ["Post-Rock", "Midwest Emo"],
    "I Can See Your Breath Rising In The Air": ["Midwest Emo", "Post-Rock"],
    "Five Years Of Work And We Built That Song": ["Midwest Emo", "Post-Rock"],
    "And It Sings For Itself": ["Midwest Emo", "Post-Rock"],
    "I Can Hear Your Footsteps Just Outside Camp - Sah, Sah, Sah…": ["Post-Rock", "Midwest Emo"],
    "Okay, You Can Be Tigers, But No Crashing": ["Midwest Emo", "Math Rock", "Post-Rock"],
  },
  "Nightmargin": {
    "On Little Cat Feet": ["Video Game Music", "Chiptune", "Downtempo", "Ambient"],
    "Phosphor": ["Video Game Music", "Ambient", "Downtempo"],
  },
  "underscores": {
    "Uncanny long arms (with Jane Remover)": ["Noise Pop", "Indietronica", "Glitch Pop"],
  },
  "billy woods": {
    "Checkpoints": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop"],
    "Red Dust": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop"],
    "Spongebob": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop"],
    "Frozen Sunlight": ["Abstract Hip-Hop", "Hardcore Hip-Hop", "Jazz Rap", "East Coast Hip-Hop", "West Coast Hip-Hop"],
    "A Day in a Week in a Year": ["Abstract Hip-Hop", "East Coast Hip-Hop"],
    "Fool's Gold": ["Abstract Hip-Hop", "Experimental Hip-Hop", "East Coast Hip-Hop", "West Coast Hip-Hop"],
    "Western Education is Forbidden": ["Abstract Hip-Hop", "Art Pop", "East Coast Hip-Hop"],
    "Bardo": ["Abstract Hip-Hop", "East Coast Hip-Hop"],
    "Blue Dream": ["Experimental Hip-Hop", "Abstract Hip-Hop", "Cloud Rap", "East Coast Hip-Hop"],
    "Receipts": ["Drumless", "Abstract Hip-Hop", "East Coast Hip-Hop"],
    "The Wake": ["Abstract Hip-Hop", "Hardcore Hip-Hop", "East Coast Hip-Hop"],
  },
  "Failure": {
    "Another Space Song": ["Space Rock Revival", "Alternative Rock"],
  },
  "Della Zyr": {
    "여름: 모호함 속의 너 / 2악장 / 놓아줄 때가 되면 놓아주기 (Concerto)": ["Shoegaze", "Dream Pop", "Post-Rock"],
    "Autumn: Nebulous You / 겨울: 대나무꽃": ["Dream Pop", "Shoegaze", "Post-Rock", "Ambient Pop"],
    "봄: 별은 노래한다 (Constellation’s Song)": ["Shoegaze", "Dream Pop"],
  },
  "Deftones": {
    "Mascara": ["Alternative Metal", "Shoegaze"],
    "Sextape": ["Dream Pop", "Alternative Rock"],
    "Feiticeira": ["Alternative Metal", "Post-Hardcore"],
    "Kimdracula": ["Alternative Metal", "Post-Hardcore"],
    "milk of the madonna": ["Alternative Metal", "Post-Hardcore", "Shoegaze"],
    "Rosemary": ["Alternative Metal", "Post-Metal", "Shoegaze"],
    "Entombed": ["Dream Pop", "Alternative Metal", "Shoegaze"],
    "Cherry Waves": ["Shoegaze", "Dream Pop", "Alternative Metal"],
    "Beauty School": ["Alternative Rock", "Shoegaze", "Dream Pop"],
    "Beware": ["Alternative Metal"],
    "Street Carp": ["Alternative Metal", "Nu Metal", "Post-Hardcore"],
    "Xerces": ["Alternative Rock", "Shoegaze", "Dream Pop"],
    "Be Quiet and Drive (Far Away)": ["Alternative Metal", "Shoegaze", "Post-Hardcore"],
    "Change (In the House of Flies)": ["Alternative Metal", "Alternative Rock", "Shoegaze"],
    "Pink Maggit": ["Post-Metal", "Alternative Metal"],
    "Digital Bath": ["Alternative Rock", "Alternative Metal", "Shoegaze", "Trip Hop"],
    "Passenger": ["Alternative Metal"],
    "Knife Prty": ["Alternative Metal"],
    "My Own Summer (Shove It)": ["Nu Metal", "Alternative Metal", "Post-Hardcore"],
    "Rx Queen": ["Alternative Metal", "Trip Hop"],
  },
  "Rav": {
    "Dead End": ["Abstract Hip-Hop", "Lo-Fi Hip-Hop", "Jazz Rap"],
    "Abyssal Lessons": ["Abstract Hip-Hop", "Lo-Fi Hip-Hop"],
    "Save Face As...": ["Abstract Hip-Hop", "Jazz Rap"],
    "Eterna": ["Abstract Hip-Hop", "Lo-Fi Hip-Hop"],
    "Channel F": ["Abstract Hip-Hop", "Lo-Fi Hip-Hop", "Jazz Rap"],
    "Prosthetic Self-Love": ["Abstract Hip-Hop", "Lo-Fi Hip-Hop", "Jazz Rap"],
    "To My Future Self": ["Abstract Hip-Hop", "Lo-Fi Hip-Hop", "Jazz Rap"],
    "Celadon": ["Jazz Rap", "Abstract Hip-Hop", "Lo-Fi Hip-Hop"],
  },
  "Roc Marciano": {
    "Power": ["East Coast Hip-Hop", "Drumless", "Coke Rap"],
    "PEPPERS": ["Jazz Rap", "Drumless", "East Coast Hip-Hop"],
  },
  "Charles Hamilton": {
    "In Case I Actually Get Her": ["Chipmunk Soul", "Pop Rap"],
    "Re-Anna": ["Chipmunk Soul", "Pop Rap"],
    "Frustration and Failed Suicide Attempts": ["Pop Rap", "Chipmunk Soul"],
    "Two Left Feet (Swaggerless Swag)": ["Pop Rap", "Chipmunk Soul"],
    "Enter The Hedgehog": ["Cloud Rap", "Pop Rap", "Chipmunk Soul"],
  },
  "Ka": {
    "Mourn at Night": ["Conscious Hip-Hop", "Drumless", "Abstract Hip-Hop", "East Coast Hip-Hop"],
    "We Hurting": ["East Coast Hip-Hop", "Drumless"],
  },
  "Danny Brown": {
    "Party All the Time": ["Conscious Hip-Hop", "Abstract Hip-Hop"],
  },
  "Kill Bill: The Rapper": {
    "THE BUILDING WITH THE BLUE BUTTERFLY": ["Lo-Fi Hip-Hop", "Cloud Rap", "Jazz Rap"],
    "Toonami": ["Lo-Fi Hip-Hop", "Jazz Rap", "Abstract Hip-Hop"],
    "BLUE GENDER": ["Jazz Rap", "Lo-Fi Hip-Hop", "Abstract Hip-Hop"],
    "PATIENCE": ["Jazz Rap", "Lo-Fi Hip-Hop", "Abstract Hip-Hop"],
    "About Last Night...": ["Jazz Rap", "Lo-Fi Hip-Hop", "Abstract Hip-Hop"],
    "PARKER'S FERRY": ["Jazz Rap", "Lo-Fi Hip-Hop", "Abstract Hip-Hop"],
    "ANIMIDNIGHT": ["Jazz Rap", "Lo-Fi Hip-Hop", "Abstract Hip-Hop"],
    "VIDEO2": ["Jazz Rap", "Lo-Fi Hip-Hop", "Abstract Hip-Hop"],
  },
  "Mount Eerie": {
    "With My Hands Out": ["Indie Folk", "Singer-Songwriter"],
    "Ravens": ["Singer-Songwriter", "Indie Folk"],
    "Real Death": ["Singer-Songwriter", "Indie Folk"],
    "Swims": ["Singer-Songwriter", "Indie Folk"],
    "Seaweed": ["Singer-Songwriter", "Indie Folk"],
    "Soria Moria": ["Singer-Songwriter", "Indie Folk"],
    "Toothbrush / Trash": ["Singer-Songwriter", "Indie Folk"],
    "I Spoke With A Fish": ["Indie Rock", "Singer-Songwriter", "Slacker Rock"],
    "Don't Smoke": ["Slacker Rock", "Indie Folk", "Lo-Fi"],
    "I Need New Eyes": ["Post-Rock", "Indie Folk", "Singer-Songwriter"],
    "& Sun": ["Slacker Rock", "Indie Folk", "Avant-Folk"],
    "Wind & Fog, Pt. 2": ["Ambient Pop", "Slacker Rock", "Indie Folk"],
    "Empty Paper Towel Roll": ["Indie Rock", "Slacker Rock", "Punk"],
    "Broom of Wind": ["Baroque Pop", "Indie Rock", "Slacker Rock"],
    "I Walk": ["Slacker Rock", "Post-Rock", "Folktronica"],
    "Huge Fire": ["Slacker Rock"],
    "Appetite": ["Slacker Rock", "Noise Rock", "Hardcore Punk"],
    "In Moonlight": ["Noise Rock", "Slacker Rock", "Hardcore Punk"],
    "the Gleam, Pt. 3": ["Avant-Folk"],
    "Stop Singing": ["Noise Rock", "Slacker Rock"],
    "Moon Sequel": ["Indie Folk", "Singer-Songwriter"],
  },
  "klwn cat": {
    "SEA OF CHAOS // REDIRCTED": ["Abstract Hip-Hop", "Drumless"],
  },
  "Denzel Curry": {
    "GONE FISHING": ["Southern Hip-Hop", "Experimental Hip-Hop"],
  },
  "Freddie Gibbs": {
    "Nobody": ["Jazz Rap", "Chipmunk Soul", "Boom Bap", "Southern Hip-Hop"],
  },
  "Esthero": {
    "Country Livin' (The World I Know)": ["Trip Hop", "Contemporary R&B"],
    "Heaven Sent": ["Trip Hop", "Alternative Rock"],
  },
  "AKAI SOLO": {
    "Upper Room": ["Abstract Hip-Hop", "Drumless", "East Coast Hip-Hop"],
  },
  "Serengeti": {
    "Ajai Finale": ["Abstract Hip-Hop", "Jazz Rap"],
  },
  "Action Bronson": {
    "OLYMPIC VINCE CARTER": ["Jazz Rap", "Drumless", "East Coast Hip-Hop"],
  },
  "Team Sleep": {
    "Blvd. Nights": ["Alternative Rock", "Alternative Metal", "Shoegaze"],
    "Live from the Stage - Live": ["Alternative Rock", "Shoegaze", "Post-Rock"],
  },
  "Robin Callaway": {
    "skytamer": ["Shoegaze", "Post-Rock"],
    "wingsong": ["Shoegaze", "Post-Rock"],
    "seraphim ii": ["Shoegaze", "Post-Rock"],
  },
  "Loathe": {
    "Is It Really You?": ["Shoegaze", "Alternative Metal", "Dream Pop"],
  },
  "Pink Siifu": {
    "stay sane": ["Abstract Hip-Hop", "Drumless", "Jazz Rap"],
  },
  "Portishead": {
    "Roads": ["Trip Hop"],
  },
  "Injury Reserve": {
    "Outside": ["Electronic", "Experimental Hip-Hop", "Spoken Word"],
    "Top Picks for You": ["Experimental Hip-Hop", "Glitch Hop", "Spoken Word"],
    "Superman That": ["Glitch Hop", "Experimental Hip-Hop", "Abstract Hip-Hop"],
    "In My Town": ["Folktronica", "Experimental Hip-Hop", "Neo-Psychedelia"],
    "And I Dance": ["Experimental Hip-Hop", "Neo-Psychedelia", "Alternative R&B"],
    "Zig Zag": ["Experimental Hip-Hop", "Glitch", "Neo-Psychedelia"],
    "Can I Have You For Myself?": ["Neo-Psychedelia", "Experimental Hip-Hop", "Glitch"],
    "GGG": ["Experimental Hip-Hop", "Glitch", "Vaporwave"],
  },
  "Jane Remover": {
    "movies for guys": ["Indietronica", "Glitch Pop", "Noise Pop"],
    "Magic I Want U": ["Glitch Pop", "Alternative R&B", "Alt-Pop"],
    "Dream Sequence": ["Dream Pop", "Shoegaze", "Indietronica"],
    "Psychoboost": ["Speed House", "Experimental Hip-Hop", "Digicore"],
  },
  "100 gecs": {
    "757": ["Hyperpop"],
    "money machine": ["Hyperpop", "Pop Rap", "Digicore"],
    "Dumbest Girl Alive": ["Hyperpop", "Pop Rap", "Nu Metal"],
  },
  "redveil": {
    "buzzerbeater / black christmas": ["Jazz Rap", "Conscious Hip-Hop", "East Coast Hip-Hop"],
    "mini me": ["Neo-Soul", "Jazz Rap", "East Coast Hip-Hop"],
  },
  "Swans": {
    "Killing for Company": ["Gothic Rock", "Post-Punk"],
  },
  "kessoku band": {
    "あのバンド": ["Indie Rock", "Post-Hardcore"],
    "ギターと孤独と蒼い惑星": ["Indie Rock", "Post-Hardcore", "Math Pop"],
    "星座になれたら": ["Indie Rock", "Funk Rock"],
    "青春コンプレックス": ["Indie Rock", "Pop Rock"],
  },
  "Have A Nice Life": {
    "Guggenheim Wax Museum": ["Shoegaze", "Post-Punk"],
    "Defenestration Song": ["Shoegaze", "Deathrock", "Industrial Rock"],
    "Waiting for Black Metal Records to Come in the Mail": ["Deathrock", "Post-Punk"],
    "There Is No Food": ["Drone Metal", "Ambient"],
    "Who Would Leave Their Son out in the Sun?": ["Neofolk", "Indie Folk", "Slowcore", "Post-Rock"],
    "Earthmover": ["Post-Rock", "Shoegaze", "Post-Metal"],
    "Bloodhail": ["Gothic Rock", "Post-Punk"],
    "I Don't Love": ["Shoegaze", "Noise Rock"],
    "A Quick One Before the Eternal Worm Devours Connecticut": ["Ambient", "Drone"],
    "Deep, Deep": ["Deathrock", "Post-Punk"],
    "Hunter": ["Gothic Rock", "Post-Punk"],
    "Holy Fucking Shit: 40,000": ["Gothic Rock", "Industrial Rock", "Shoegaze"],
    "The Big Gloom": ["Shoegaze", "Post-Rock"],
    "Telephony": ["Gothic Rock", "Post-Punk"],
  },
  "what is your name?": {
    "you can't turn back time": ["Shoegaze", "Post-Rock", "Indie Rock"],
    "the now now and never": ["Post-Rock", "Shoegaze", "Indie Rock"],
    "youthful days": ["Neo-Psychedelia", "Post-Rock", "Midwest Emo"],
  },
  "Armand Hammer": {
    "Microdose": ["Abstract Hip-Hop", "Experimental Hip-Hop", "Hardcore Hip-Hop", "East Coast Hip-Hop"],
  },
  "Lil B": {
    "I'm God": ["Cloud Rap", "Abstract Hip-Hop", "Conscious Hip-Hop", "West Coast Hip-Hop"],
  },
  "Slowdive": {
    "Souvlaki Space Station": ["Shoegaze", "Dream Pop", "Space Rock Revival"],
    "Alison": ["Dream Pop", "Shoegaze"],
    "Machine Gun": ["Shoegaze", "Dream Pop"],
    "40 Days": ["Shoegaze", "Dream Pop"],
  },
  "Queens of the Stone Age": {
    "Gonna Leave You": ["Alternative Rock", "Stoner Rock", "Hard Rock"],
    "Song For The Deaf": ["Stoner Rock", "Alternative Rock", "Hard Rock"],
    "Little Sister": ["Stoner Rock", "Alternative Rock", "Hard Rock"],
  },
  "Magdalena Bay": {
    "You Lose!": ["Noise Pop", "Pop Rock", "Indietronica"],
  },
  "A$AP Rocky": {
    "Demons": ["Cloud Rap"],
  },
  "Royce Da 5'9\"": {
    "Boom": ["Hardcore Hip-Hop", "Boom Bap", "Jazz Rap", "East Coast Hip-Hop"],
  },
  "The Rolling Stones": {
    "Jumpin' Jack Flash": ["Garage Rock", "Roots Rock", "Blues Rock"],
  },
  "MAVI": {
    "the giver": ["Conscious Hip-Hop", "Abstract Hip-Hop", "Jazz Rap"],
  },
};

type SongIdentity = Pick<Track, "title" | "creditedArtists">;
type SongWithArtists = SongIdentity & Pick<Track, "scoringArtists">;

function songKey(artist: string, title: string): string {
  return `${artist.trim().toLowerCase()}\u0000${normalizeTitle(title).toLowerCase()}`;
}

const ENTRY_BY_SONG = new Map<string, SongGenreEntry>(
  Object.entries(SONG_GENRES).flatMap(([artist, songs]) =>
    Object.entries(songs).map(([title, entry]) => [songKey(artist, title), entry] as const)
  )
);

function entryFor(song: SongIdentity): SongGenreEntry | undefined {
  for (const artist of song.creditedArtists) {
    const entry = ENTRY_BY_SONG.get(songKey(artist, song.title));
    if (entry) return entry;
  }
  return undefined;
}

function applyEntry(song: SongWithArtists, entry: SongGenreEntry): string[] {
  if (Array.isArray(entry)) return entry;
  const { include = [], exclude = [] } = entry;
  const excluded = new Set<string>(exclude);
  const kept = directGenresForArtists(song.scoringArtists).filter(
    (g) => g !== UNTAGGED_GENRE && !withParentGenres([g]).some((x) => excluded.has(x))
  );
  const genres = Array.from(new Set([...kept, ...include]));
  return genres.length > 0 ? genres : [UNTAGGED_GENRE];
}

/**
 * Every genre a song counts toward, parent genres included. [UNTAGGED_GENRE] if none are known.
 * With useSongGenres false, SONG_GENRES is ignored and only the artists' genres count.
 */
export function genresForSong(song: SongWithArtists, useSongGenres = true): string[] {
  const entry = useSongGenres ? entryFor(song) : undefined;
  return entry ? withParentGenres(applyEntry(song, entry)) : genresForArtists(song.scoringArtists);
}

/** Same as genresForSong without the parent genres, for display. */
export function directGenresForSong(song: SongWithArtists, useSongGenres = true): string[] {
  const entry = useSongGenres ? entryFor(song) : undefined;
  return entry ? applyEntry(song, entry) : directGenresForArtists(song.scoringArtists);
}

/** One artist's genres on one song, for the per-artist genre filters. */
export function genresOfArtistOnSong(artist: string, song: SongIdentity, useSongGenres = true): string[] {
  return genresForSong({ ...song, scoringArtists: [artist] }, useSongGenres);
}

/** SONG_GENRES entries that match none of the given songs, as "Artist - Title". */
export function unmatchedSongGenres(songs: SongIdentity[]): string[] {
  const known = new Set(songs.flatMap((s) => s.creditedArtists.map((a) => songKey(a, s.title))));
  return Object.entries(SONG_GENRES).flatMap(([artist, titles]) =>
    Object.keys(titles)
      .filter((title) => !known.has(songKey(artist, title)))
      .map((title) => `${artist} - ${title}`)
  );
}
