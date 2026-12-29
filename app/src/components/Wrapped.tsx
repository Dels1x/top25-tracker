import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { animate, AnimatePresence, motion, MotionConfig } from "framer-motion";
import type { Dataset } from "../data/types";
import {
  buildWrappedData,
  monthLabel,
  monthName,
  type RankedEntry,
  type SongRef,
  type WrappedData,
} from "../lib/wrappedStats";
import { MAIN_SITE_HASH, WRAPPED_YEAR, wrappedHash } from "../lib/wrappedRoute";
import { fetchCover } from "../lib/useCoverArt";
import { formatDuration, formatTotalDurationWords } from "../lib/durationBuckets";
import { usePersistedState } from "../lib/usePersistedState";
import {
  buildTop100,
  resolveMonthRanking,
  yearMonthLists,
  type Top100Entry,
} from "../lib/wrappedTop100";
import { RankMonths } from "./WrappedRanking";
import { startPositionMs, useSpotifyPlayback } from "../lib/useSpotifyPlayback";
import { chosenStarts, songChoicesFor, type PersonSongChoices } from "../lib/wrappedSongChoices";
import { SpotifyButton, SpotifyNotice } from "./SpotifyControls";
import { Cover } from "./WrappedCover";
import styles from "./Wrapped.module.css";
import bronsonBeach from "../assets/wrapped/bronson-beach.jpg";
import bronsonBrick from "../assets/wrapped/bronson-brick.jpg";
import bronsonDuo from "../assets/wrapped/bronson-duo.jpg";
import bronsonExplosion from "../assets/wrapped/bronson-explosion.jpg";
import bronsonLaugh from "../assets/wrapped/bronson-laugh.avif";
import bronsonShades from "../assets/wrapped/bronson-shades.jpg";
import bronsonSuits from "../assets/wrapped/bronson-suits.jpg";
import bronsonWoods from "../assets/wrapped/bronson-woods.jpg";
import bronsonYard from "../assets/wrapped/bronson-yard.jpg";
import bronsonYard2 from "../assets/wrapped/bronson-yard2.jpg";
import bronsonYearbook from "../assets/wrapped/bronson-yearbook.jpg";

interface WrappedProps {
  dataset: Dataset;
  /** Person from the URL hash, or null to show the picker. */
  person: string | null;
}

/** Corner link out of Wrapped. */
function ExitLink() {
  return (
    <a className={styles.exitLink} href={MAIN_SITE_HASH} aria-label="Back to main site" title="Back to main site">
      <span aria-hidden="true">✕</span>
      <span className={styles.exitText}>Main site</span>
    </a>
  );
}

export function Wrapped({ dataset, person }: WrappedProps) {
  const valid = person && dataset.people.includes(person) ? person : null;
  usePreloadPhotos();

  useEffect(() => {
    const previous = document.title;
    document.title = valid ? `${valid}'s Top 25 Wrapped ${WRAPPED_YEAR}` : `Top 25 Wrapped ${WRAPPED_YEAR}`;
    return () => {
      document.title = previous;
    };
  }, [valid]);

  return (
    <MotionConfig reducedMotion="user">
      {valid ? (
        <WrappedShow key={valid} dataset={dataset} person={valid} />
      ) : (
        <PersonPicker people={dataset.people} />
      )}
    </MotionConfig>
  );
}

// ---------------------------------------------------------------------------
// Themes and background

type Theme = readonly [primary: string, secondary: string, base: string];

const THEMES = {
  violet: ["#8b3dff", "#ff2fb4", "#140829"],
  sunset: ["#ff6b35", "#ffc53d", "#2a0b0e"],
  ocean: ["#1fb6ff", "#4d5bff", "#06142e"],
  lime: ["#1ed760", "#c6ff3d", "#06200f"],
  rose: ["#ff4d8d", "#ff9e6d", "#2b0717"],
  mint: ["#2ff5c0", "#3d7bff", "#05211f"],
  gold: ["#ffcf3d", "#ff7a3d", "#231505"],
} satisfies Record<string, Theme>;

/** Deterministic 0..1 noise, so layouts are stable across re-renders. */
function seeded(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface Photo {
  src: string;
  /** Point the slow zoom heads toward (usually a face), as CSS percentages. */
  focus: string;
}

const PHOTOS: Photo[] = [
  { src: bronsonLaugh, focus: "48% 18%" },
  { src: bronsonYearbook, focus: "50% 38%" },
  { src: bronsonExplosion, focus: "45% 12%" },
  { src: bronsonBeach, focus: "50% 24%" },
  { src: bronsonYard, focus: "45% 18%" },
  { src: bronsonSuits, focus: "40% 25%" },
  { src: bronsonBrick, focus: "50% 32%" },
  { src: bronsonWoods, focus: "85% 28%" },
  { src: bronsonShades, focus: "45% 24%" },
  { src: bronsonDuo, focus: "28% 30%" },
  { src: bronsonYard2, focus: "45% 18%" },
];

/** Download every photo up front so a slide change never shows a half-loaded image. */
function usePreloadPhotos() {
  useEffect(() => {
    for (const photo of PHOTOS) new Image().src = photo.src;
  }, []);
}

/** Full-bleed photo that slowly zooms toward its focus point, cross-fading in on change. */
function PhotoPanel({ photo, className }: { photo: Photo; className: string }) {
  return (
    <div className={className}>
      <AnimatePresence initial={false}>
        <motion.div
          key={photo.src}
          className={styles.photoLayer}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
        >
          <img
            className={styles.photo}
            src={photo.src}
            alt=""
            draggable={false}
            style={{ objectPosition: photo.focus, transformOrigin: photo.focus }}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/**
 * Comic-poster background: a slowly zooming photo tinted with the slide's
 * theme colours under a halftone screen, plus a second diagonal panel on wide
 * screens. `seed` picks the photos, so each slide gets its own.
 */
function Backdrop({ theme, seed = 0 }: { theme: Theme; seed?: number }) {
  const [primary, secondary, base] = theme;
  const vars = { "--w-c1": primary, "--w-c2": secondary, "--w-base": base } as React.CSSProperties;
  const main = PHOTOS[seed % PHOTOS.length];
  const side = PHOTOS[(seed + 5) % PHOTOS.length];
  return (
    <div className={styles.backdrop} style={vars} aria-hidden="true">
      <PhotoPanel photo={main} className={styles.mainPanel} />
      <PhotoPanel photo={side} className={styles.sidePanel} />
      <div className={styles.tint} />
      <div className={styles.halftone} />
      <div className={styles.scrim} />
      <div className={styles.gutter} />
    </div>
  );
}

/** Pseudo-random confetti burst from the middle of the screen. */
function Confetti({ colors, delay = 0, count = 40 }: { colors: readonly string[]; delay?: number; count?: number }) {
  return (
    <div className={styles.confetti} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const angle = seeded(i + 1) * Math.PI * 2;
        const dist = 120 + seeded(i + 101) * 240;
        const x = Math.cos(angle) * dist;
        const y = Math.sin(angle) * dist * 0.7;
        return (
          <motion.span
            key={i}
            className={styles.confettiPiece}
            style={{
              background: colors[i % colors.length],
              borderRadius: i % 3 === 0 ? "50%" : 2,
              width: i % 3 === 0 ? 9 : 7,
              height: i % 3 === 0 ? 9 : 14,
            }}
            initial={{ x: 0, y: 0, opacity: 0, rotate: 0, scale: 0.4 }}
            animate={{
              x: [0, x, x * 1.1],
              y: [0, y, y + 260],
              opacity: [0, 1, 0],
              rotate: [0, seeded(i + 201) * 540 - 270, seeded(i + 301) * 720 - 360],
              scale: [0.4, 1, 0.8],
            }}
            transition={{ duration: 2.2, delay: delay + seeded(i + 401) * 0.15, times: [0, 0.3, 1], ease: "easeOut" }}
          />
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Person picker

function PersonPicker({ people }: { people: string[] }) {
  // No track: this only offers connecting (or turning playback off) before the slides start.
  const spotify = useSpotifyPlayback(null);
  return (
    <div className={styles.stage}>
      <Backdrop theme={THEMES.violet} />
      <ExitLink />
      <div className={styles.pickerScreen}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className={styles.pickerCard}
        >
          <div className={styles.eyebrow}>{WRAPPED_YEAR}</div>
          <h1 className={styles.pickerTitle}>Top 25 Wrapped</h1>
          <p className={styles.lead}>Whose year are we opening?</p>
          <div className={styles.pickerButtons}>
            {people.map((p, i) => (
              <motion.a
                key={p}
                href={wrappedHash(p)}
                className={styles.pickerButton}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.2 + i * 0.1 }}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                {p}
              </motion.a>
            ))}
          </div>
          <div className={styles.pickerSpotify}>
            <SpotifyButton playback={spotify} className={styles.navButton} />
            <SpotifyNotice playback={spotify} className={styles.spotifyNotice} retryClassName={styles.linkButton} />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Slideshow engine

/** The person's month ranking and the Top 100 built from it. */
interface Top100State {
  /** Null until the person has ranked every month of the year. */
  entries: Top100Entry[] | null;
  /** Months best first (the saved ranking, or calendar order before one exists). */
  order: string[];
  /** Months added since the ranking was saved, e.g. December landing later. */
  newMonths: string[];
}

interface SlideProps {
  data: WrappedData;
  theme: Theme;
  top100: Top100State;
  onRank: () => void;
  /** Forgets the saved month ranking, back to the "rank your months" slide. */
  onResetRanking: () => void;
}

interface SlideDef {
  id: string;
  theme: Theme;
  /** Auto-advance after this many ms; 0 = stay until the viewer moves on. */
  duration: number;
  render: (props: SlideProps) => ReactNode;
  /** Track to play in Spotify while this slide shows; none keeps the current one playing. */
  track: string | null;
}

const HOLD_TO_PAUSE_MS = 250;

function isControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button, a, [data-no-nav]") !== null;
}

function collectCoverIds(data: WrappedData): string[] {
  const ids = [
    data.firstPick?.spotifyId,
    data.lastPick?.spotifyId,
    data.oldestSong?.spotifyId,
    data.longestStreak?.coverId,
    data.oneMonthWonder?.coverId,
    ...data.topArtists.map((a) => a.coverId),
    ...data.discoveries.map((a) => a.coverId),
    ...data.topAlbums.map((a) => a.coverId),
    ...data.hallOfFame.map((s) => s.spotifyId),
    ...data.releaseMonthFavorites.map((r) => r.song?.spotifyId),
    ...data.sharedWithFriends.flatMap((s) => s.examples.map((e) => e.spotifyId)),
    ...data.sharedWithEveryone.examples.map((e) => e.spotifyId),
  ];
  return Array.from(new Set(ids.filter((id): id is string => !!id)));
}

function WrappedShow({ dataset, person }: { dataset: Dataset; person: string }) {
  const data = useMemo(() => buildWrappedData(dataset, person), [dataset, person]);
  const monthLists = useMemo(() => yearMonthLists(dataset, person), [dataset, person]);
  const [savedRanking, setSavedRanking] = usePersistedState<string[] | null>(
    `top25tracker:wrapped:monthRanking:${WRAPPED_YEAR}:${person}`,
    null
  );
  const top100 = useMemo<Top100State>(() => {
    const months = monthLists.map((l) => l.month);
    const { order, complete } = resolveMonthRanking(savedRanking, months);
    return {
      entries: complete ? buildTop100(dataset, person, order) : null,
      order,
      newMonths: savedRanking ? months.filter((m) => !savedRanking.includes(m)) : [],
    };
  }, [dataset, person, monthLists, savedRanking]);
  // Songs for slides that aren't about a particular song: each month's top 5, best-ranked first.
  const spareSongs = useMemo(
    () => monthLists.flatMap((l) => l.top).sort((a, b) => a.rank - b.rank).map((song) => song.spotifyId),
    [monthLists]
  );
  const songChoices = songChoicesFor(person);
  const slides = useMemo(
    () => buildSlides(data, top100, spareSongs, songChoices),
    [data, top100, spareSongs, songChoices]
  );
  const startTimes = useMemo(() => chosenStarts(songChoices), [songChoices]);
  const durations = useMemo(() => {
    const byId = new Map<string, number | null>();
    for (const list of dataset.lists) for (const t of list.tracks) if (t.spotifyId) byId.set(t.spotifyId, t.durationMs);
    return byId;
  }, [dataset]);
  const [ranking, setRanking] = useState(false);

  useEffect(() => {
    for (const id of collectCoverIds(data)) void fetchCover(id);
  }, [data]);

  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const elapsed = useRef(0);
  const fillRef = useRef<HTMLDivElement>(null);
  const holdStart = useRef<number | null>(null);

  const slide = slides[index];
  const isLast = index === slides.length - 1;
  const spotifyTrack = ranking ? null : slide.track;
  const spotify = useSpotifyPlayback(
    spotifyTrack,
    spotifyTrack ? (startTimes.get(spotifyTrack) ?? startPositionMs(durations.get(spotifyTrack))) : 0
  );

  // Where the colour burst for the next slide starts: the tap point, or the
  // screen edge in the direction of travel.
  const [burstOrigin, setBurstOrigin] = useState<{ x: number | string; y: number | string }>({ x: "50%", y: "50%" });

  const goTo = useCallback(
    (target: number, origin?: { x: number; y: number }) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, target));
      if (clamped === index) return;
      elapsed.current = 0;
      setDirection(clamped > index ? 1 : -1);
      setBurstOrigin(origin ?? { x: clamped > index ? "100%" : "0%", y: "50%" });
      setIndex(clamped);
    },
    [index, slides.length]
  );
  const next = useCallback((origin?: { x: number; y: number }) => goTo(index + 1, origin), [goTo, index]);
  const prev = useCallback((origin?: { x: number; y: number }) => goTo(index - 1, origin), [goTo, index]);

  // Drives the current progress segment and auto-advance without re-rendering
  // the slide on every frame.
  useEffect(() => {
    const fill = fillRef.current;
    if (!fill) return;
    if (!slide.duration) {
      fill.style.width = "100%";
      return;
    }
    fill.style.width = `${Math.min(1, elapsed.current / slide.duration) * 100}%`;
    if (paused || held) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsed.current += now - last;
      last = now;
      const progress = elapsed.current / slide.duration;
      fill.style.width = `${Math.min(1, progress) * 100}%`;
      if (progress >= 1) next();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index, slide.duration, paused, held, next, ranking]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (ranking) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === " " && !isControl(e.target)) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, ranking]);

  function onPointerDown(e: React.PointerEvent) {
    if (isControl(e.target)) return;
    holdStart.current = performance.now();
    setHeld(true);
  }
  function onPointerUp(e: React.PointerEvent) {
    if (holdStart.current === null) return;
    const holdMs = performance.now() - holdStart.current;
    holdStart.current = null;
    setHeld(false);
    if (holdMs > HOLD_TO_PAUSE_MS) return;
    const origin = { x: e.clientX, y: e.clientY };
    if (e.clientX < window.innerWidth * 0.3) prev(origin);
    else next(origin);
  }
  function cancelHold() {
    holdStart.current = null;
    setHeld(false);
  }

  if (ranking) {
    return (
      <div className={styles.stage}>
        <Backdrop theme={THEMES.gold} seed={index + 101} />
        <RankMonths
          lists={monthLists}
          initialOrder={top100.order}
          newMonths={top100.newMonths}
          onSave={(order) => {
            setSavedRanking(order);
            elapsed.current = 0;
            setRanking(false);
          }}
          onCancel={() => setRanking(false)}
        />
      </div>
    );
  }

  return (
    <div
      className={styles.stage}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
    >
      <Backdrop theme={slide.theme} seed={index + 1} />
      <ExitLink />

      {index > 0 && (
        <motion.div
          key={`burst-${slide.id}`}
          className={styles.burst}
          style={{ background: slide.theme[0], left: burstOrigin.x, top: burstOrigin.y, x: "-50%", y: "-50%" }}
          initial={{ scale: 0, opacity: 0.55 }}
          animate={{ scale: 1, opacity: 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden="true"
        />
      )}

      <div className={styles.progressRow}>
        {slides.map((s, i) => (
          <div key={s.id} className={styles.progressTrack}>
            {i < index && <div className={styles.progressFill} style={{ width: "100%" }} />}
            {i === index && <div ref={fillRef} className={styles.progressFill} />}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait" custom={direction}>
        <motion.div
          key={slide.id}
          initial={{ opacity: 0, x: direction * 60, scale: 0.94, filter: "blur(8px)" }}
          animate={{ opacity: 1, x: 0, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, x: direction * -60, scale: 1.04, filter: "blur(8px)" }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className={styles.slideWrap}
        >
          {slide.render({
            data,
            theme: slide.theme,
            top100,
            onRank: () => setRanking(true),
            onResetRanking: () => {
              if (window.confirm("Reset your month ranking? Your Top 100 is rebuilt once you rank again.")) setSavedRanking(null);
            },
          })}
        </motion.div>
      </AnimatePresence>

      <SpotifyNotice playback={spotify} className={styles.spotifyNotice} retryClassName={styles.linkButton} />

      <div className={styles.navRow}>
        <button type="button" className={styles.navButton} onClick={() => prev()} disabled={index === 0}>
          Back
        </button>
        {slide.duration > 0 && (
          <button
            type="button"
            className={styles.navButton}
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
          >
            {paused ? "Play" : "Pause"}
          </button>
        )}
        {isLast ? (
          <>
            <button type="button" className={styles.navButton} onClick={() => goTo(0)}>
              Start over
            </button>
            <a className={styles.navButton} href={wrappedHash()}>
              Someone else
            </a>
          </>
        ) : (
          <button type="button" className={styles.navButton} onClick={() => next()}>
            Next
          </button>
        )}
        <SpotifyButton playback={spotify} className={styles.navButton} />
      </div>
    </div>
  );
}

function buildSlides(
  data: WrappedData,
  top100: Top100State,
  spareSongs: Array<string | null>,
  choices: PersonSongChoices
): SlideDef[] {
  const s: SlideDef[] = [];
  // `choose` runs only for slides without a hand-picked song, so those don't use up one.
  const add = (id: string, theme: Theme, duration: number, render: SlideDef["render"], choose?: () => string | null) => {
    const fixed = Object.hasOwn(choices.slides ?? {}, id) ? choices.slides![id] : undefined;
    s.push({ id, theme, duration, render, track: fixed ? fixed.track : (choose?.() ?? null) });
  };

  const entries = top100.entries ?? [];
  const songOfTheYear = entries[0]?.spotifyId ?? null;
  // Every slide starts its own song and none plays twice: each slide takes the
  // first of its own songs (best first) that no earlier slide has used, and
  // song of the year is held back for its own slide. Slides left without one
  // then get the next unused song from `spareSongs`. `choices` (hand-picked per
  // person) can fix a slide's song or swap a song for another everywhere.
  const replace = choices.replace ?? {};
  const used = new Set<string>([
    ...(songOfTheYear ? [songOfTheYear] : []),
    ...Object.values(choices.slides ?? {}).map((c) => c.track),
  ]);
  const pick = (candidates: Array<string | null | undefined>): string | null => {
    for (const candidate of candidates) {
      if (!candidate || used.has(candidate)) continue;
      const swap = Object.hasOwn(replace, candidate) ? replace[candidate] : undefined;
      if (swap === null) continue;
      const id = swap?.track ?? candidate;
      if (used.has(id)) continue;
      used.add(candidate);
      used.add(id);
      return id;
    }
    return null;
  };
  const ids = (songs: Array<{ spotifyId: string | null } | null | undefined>) => songs.map((x) => x?.spotifyId);
  const covers = (list: Array<{ coverId: string | null }>) => list.map((x) => x.coverId);

  add("intro", THEMES.violet, 6000, IntroSlide, () => pick(ids(data.hallOfFame)));
  add("totals", THEMES.ocean, 8000, TotalsSlide);
  if (data.firstPick) add("bookends", THEMES.sunset, 8000, BookendsSlide, () => pick(ids([data.firstPick, data.lastPick])));
  if (data.topArtists.length > 0) add("topArtist", THEMES.gold, 9000, TopArtistSlide, () => pick(data.topArtistSongs));
  if (data.topArtists.length > 1) add("topArtists", THEMES.rose, 13000, TopArtistsSlide, () => pick(covers(data.topArtists.slice(1))));
  if (data.discoveries.length > 0) add("discoveries", THEMES.lime, 13000, DiscoveriesSlide, () => pick(covers(data.discoveries)));
  if (data.topAlbums.length > 0) add("albums", THEMES.ocean, 13000, AlbumsSlide, () => pick(covers(data.topAlbums)));
  if (data.topGenres.length > 0) add("genres", THEMES.violet, 9000, GenresSlide, () => pick(covers(data.topGenres)));
  if (data.topSubgenres.length > 0) add("subgenres", THEMES.mint, 11000, SubgenresSlide, () => pick(covers(data.topSubgenres)));
  if (data.decades.length > 0) add("eras", THEMES.sunset, 11000, ErasSlide, () => pick(ids([data.oldestSong])));
  if (data.releaseMonthFavorites.some((r) => r.song))
    add("releaseMonths", THEMES.rose, 15000, ReleaseMonthsSlide, () => pick(ids(data.releaseMonthFavorites.map((r) => r.song))));
  if (data.hallOfFame.length > 0) add("hallOfFame", THEMES.gold, 15000, HallOfFameSlide, () => pick(ids(data.hallOfFame)));
  if (data.discoveryMonth) add("months", THEMES.mint, 10000, MonthsSlide);
  if (data.longestStreak && data.longestStreak.length > 1)
    add("streak", THEMES.lime, 8000, StreakSlide, () => pick([data.longestStreak?.coverId]));
  if (data.oneMonthWonder) add("wonder", THEMES.violet, 8000, WonderSlide, () => pick([data.oneMonthWonder?.coverId]));
  if (data.friends.length > 0)
    add("sharedWith", THEMES.ocean, 12000, SharedWithSlide, () => pick(ids(data.sharedWithFriends.flatMap((f) => f.examples))));
  if (data.sharedWithEveryone.count > 0)
    add("sharedAll", THEMES.gold, 11000, SharedAllSlide, () => pick(ids(data.sharedWithEveryone.examples)));
  if (data.calledFirst.length > 0 || data.putOnBy.length > 0) add("calledFirst", THEMES.rose, 12000, CalledFirstSlide);
  if (data.overlap.length > 0) add("overlap", THEMES.mint, 10000, OverlapSlide);
  add("time", THEMES.sunset, 10000, ListeningTimeSlide);
  const odd = data.oddities;
  if (odd.takeover || odd.longest || odd.titleWord)
    add("oddities", THEMES.lime, 12000, OdditiesSlide, () => pick([...ids([odd.longest, odd.shortest]), odd.takeover?.coverId]));
  if (data.offTaste.length > 0)
    add("offTaste", THEMES.rose, 11000, OffTasteSlide, () => pick(ids(data.offTaste.flatMap((e) => e.songs))));
  if (top100.order.length > 0) {
    if (!top100.entries) {
      add("top100Gate", THEMES.gold, 0, Top100GateSlide);
    } else if (entries.length > 0) {
      add("top100Intro", THEMES.gold, 9000, Top100IntroSlide, () => pick(ids([...entries].reverse())));
      add("top100", THEMES.rose, 0, Top100Slide, () => pick(ids(entries.slice(1))));
      add("songOfTheYear", THEMES.violet, 10000, SongOfTheYearSlide, () => songOfTheYear);
    }
  }
  add("summary", THEMES.violet, 0, SummarySlide);
  for (const slide of s) slide.track ??= pick(spareSongs);
  return s;
}

// ---------------------------------------------------------------------------
// Building blocks

type CountFormat = "int" | "percent";

function CountUp({ value, format = "int", delay = 0.2 }: { value: number; format?: CountFormat; delay?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const render = (v: number) => (format === "percent" ? `${Math.round(v)}%` : Math.round(v).toLocaleString());
    const controls = animate(0, value, {
      duration: 1.4,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = render(v);
      },
    });
    return () => controls.stop();
  }, [value, format, delay]);
  return <span ref={ref}>{format === "percent" ? "0%" : "0"}</span>;
}

function Shell({ eyebrow, title, children }: { eyebrow: string; title?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.slide}>
      <motion.div
        className={styles.eyebrow}
        initial={{ opacity: 0, letterSpacing: "0.6em" }}
        animate={{ opacity: 1, letterSpacing: "0.25em" }}
        transition={{ duration: 0.7 }}
      >
        {eyebrow}
      </motion.div>
      {typeof title === "string" ? (
        <h2 className={styles.heading} aria-label={title}>
          <WordRise text={title} delay={0.1} />
        </h2>
      ) : (
        title && (
          <motion.h2
            className={styles.heading}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            {title}
          </motion.h2>
        )
      )}
      {children}
    </div>
  );
}

/** Each word slides up out of its own clipped line box. */
function WordRise({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <span aria-hidden="true">
      {text.split(" ").map((word, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className={styles.wordMask}>
            <motion.span
              className={styles.word}
              initial={{ y: "110%" }}
              animate={{ y: 0 }}
              transition={{ duration: 0.55, delay: delay + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
            >
              {word}
            </motion.span>
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** Big number that springs in, then counts up. */
function HugeNumber({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <motion.div
      className={styles.hugeNumber}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 180, damping: 13, delay }}
    >
      {children}
    </motion.div>
  );
}

function Reveal({ delay = 0, children, className }: { delay?: number; children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Letters drop in one by one; words stay unbroken so wrapping happens between them. */
function BigName({ children, delay = 0.2 }: { children: string; delay?: number }) {
  let letterIndex = 0;
  return (
    <div className={styles.bigName} aria-label={children}>
      {children.split(" ").map((word, w) => (
        <Fragment key={w}>
        {w > 0 && " "}
        <span className={styles.nameWord} aria-hidden="true">
          {Array.from(word).map((ch, c) => {
            const order = letterIndex++;
            return (
              <motion.span
                key={c}
                className={styles.letter}
                initial={{ opacity: 0, y: -40, rotate: -12, scale: 0.6 }}
                animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 15, delay: delay + order * 0.035 }}
              >
                {ch}
              </motion.span>
            );
          })}
        </span>
        </Fragment>
      ))}
    </div>
  );
}

function plural(n: number, word: string): string {
  return `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
}

function ListRow({
  i,
  name,
  sub,
  coverId,
  value,
  barShare,
  accent,
  badge,
  delay = 0.25 + i * 0.09,
}: {
  i: number;
  name: string;
  sub?: string;
  coverId?: string | null;
  value?: ReactNode;
  barShare?: number;
  accent: string;
  badge?: ReactNode;
  /** Seconds before the row appears; defaults to a top-down stagger. */
  delay?: number;
}) {
  return (
    <motion.li
      className={styles.row}
      initial={{ opacity: 0, x: -40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <span className={styles.rowNum}>{i + 1}</span>
      {coverId !== undefined && <Cover id={coverId} label={name} className={styles.rowCover} />}
      <div className={styles.rowBody}>
        <div className={styles.rowName}>
          {name} {badge}
        </div>
        {sub && <div className={styles.rowSub}>{sub}</div>}
        {barShare !== undefined && (
          <div className={styles.barTrack}>
            <motion.div
              className={styles.barFill}
              style={{ background: accent }}
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(barShare, 0.03) * 100}%` }}
              transition={{ duration: 0.9, delay: delay + 0.15, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        )}
      </div>
      {value !== undefined && <span className={styles.rowValue}>{value}</span>}
    </motion.li>
  );
}

function SongList({ songs, accent, showMonth }: { songs: SongRef[]; accent: string; showMonth?: boolean }) {
  return (
    <ol className={styles.list}>
      {songs.map((song, i) => (
        <ListRow
          key={`${song.month}-${song.title}`}
          i={i}
          name={song.title}
          sub={showMonth ? `${song.artists} · ${monthLabel(song.month, "short")}` : song.artists}
          coverId={song.spotifyId}
          accent={accent}
        />
      ))}
    </ol>
  );
}

/** A ranking row's value: the song count with its placement points underneath. */
function PointsAndSongs({ entry }: { entry: RankedEntry }) {
  return (
    <>
      {entry.count}
      <span className={styles.rowPoints}>{Math.round(entry.points).toLocaleString()} pts</span>
    </>
  );
}

function rankedRows(entries: RankedEntry[], accent: string, unit: string, withCovers: boolean) {
  const max = Math.max(1, ...entries.map((e) => e.count));
  return (
    <ol className={styles.list}>
      {entries.map((e, i) => (
        <ListRow
          key={e.name}
          i={i}
          name={e.name}
          coverId={withCovers ? e.coverId : undefined}
          value={<PointsAndSongs entry={e} />}
          barShare={e.count / max}
          accent={accent}
        />
      ))}
      <li className={styles.listUnit}>{unit}</li>
    </ol>
  );
}

function formatHours(ms: number): { hours: number; minutes: number } {
  const totalMinutes = Math.round(ms / 60000);
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}

// ---------------------------------------------------------------------------
// Slides

function IntroSlide({ data }: SlideProps) {
  const digits = String(WRAPPED_YEAR).split("");
  return (
    <div className={styles.slide}>
      <div className={styles.introYear} aria-label={String(WRAPPED_YEAR)}>
        {digits.map((d, i) => (
          <motion.span
            key={i}
            initial={{ opacity: 0, y: 80, rotateX: -90 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            transition={{ type: "spring", stiffness: 120, damping: 12, delay: 0.15 + i * 0.12 }}
          >
            {d}
          </motion.span>
        ))}
      </div>
      <Reveal delay={0.8}>
        <h1 className={styles.introTitle}>{data.person}, this was your year in top 25s</h1>
      </Reveal>
      <Reveal delay={1.2}>
        <p className={styles.lead}>Tap the right side to skip ahead, the left to go back, hold to pause.</p>
      </Reveal>
    </div>
  );
}

function TotalsSlide({ data }: SlideProps) {
  const { hours } = formatHours(data.totalListeningMs);
  return (
    <Shell eyebrow="THE BIG PICTURE">
      <HugeNumber>
        <CountUp value={data.totalSongs} />
      </HugeNumber>
      <Reveal delay={0.4}>
        <p className={styles.lead}>
          songs made your top 25 across {plural(data.monthsActive, "month")}
        </p>
      </Reveal>
      <Reveal delay={0.7} className={styles.tileGrid}>
        <div className={styles.tile}>
          <div className={styles.tileValue}>
            <CountUp value={data.uniqueArtists} delay={0.8} />
          </div>
          <div className={styles.tileLabel}>artists</div>
        </div>
        <div className={styles.tile}>
          <div className={styles.tileValue}>
            <CountUp value={data.uniqueAlbums} delay={0.9} />
          </div>
          <div className={styles.tileLabel}>albums</div>
        </div>
        <div className={styles.tile}>
          <div className={styles.tileValue}>
            <CountUp value={hours} delay={1} />
          </div>
          <div className={styles.tileLabel}>hours of music</div>
        </div>
      </Reveal>
    </Shell>
  );
}

function BookendsSlide({ data }: SlideProps) {
  const first = data.firstPick!;
  const last = data.lastPick;
  const yearComplete = last?.month === `${WRAPPED_YEAR}-12`;
  return (
    <Shell
      eyebrow={yearComplete ? "FIRST AND LAST" : "FIRST AND LATEST"}
      title={yearComplete ? "How your year opened, and how it closed" : "How your year opened, and where it is now"}
    >
      <div className={styles.bookends}>
        <Reveal delay={0.3} className={styles.bookend}>
          <Cover id={first.spotifyId} size={120} label={first.title} />
          <div className={styles.bookendLabel}>{monthLabel(first.month)} #1</div>
          <div className={styles.songTitle}>{first.title}</div>
          <div className={styles.songArtist}>{first.artists}</div>
        </Reveal>
        {last && last.month !== first.month && (
          <Reveal delay={0.7} className={styles.bookend}>
            <Cover id={last.spotifyId} size={120} label={last.title} />
            <div className={styles.bookendLabel}>{monthLabel(last.month)} #1</div>
            <div className={styles.songTitle}>{last.title}</div>
            <div className={styles.songArtist}>{last.artists}</div>
          </Reveal>
        )}
      </div>
    </Shell>
  );
}

function TopArtistSlide({ data, theme }: SlideProps) {
  const top = data.topArtists[0];
  const others = data.topArtistFriendCounts;
  const nobodyElse = others.length > 0 && others.every((o) => o.count === 0);
  return (
    <Shell eyebrow="YOUR #1 ARTIST">
      <motion.div
        initial={{ opacity: 0, scale: 0.5, rotate: -8 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 13, delay: 0.15 }}
        className={styles.heroCover}
      >
        <div className={styles.float}>
          <Cover id={top.coverId} size={180} label={top.name} />
        </div>
      </motion.div>
      <Confetti colors={[theme[0], theme[1], "#ffffff"]} delay={0.5} />
      <BigName delay={0.45}>{top.name}</BigName>
      <Reveal delay={0.75}>
        <p className={styles.lead}>
          <CountUp value={top.count} delay={0.8} /> songs this year
          {top.lastYearRank === null ? `, up from zero in ${WRAPPED_YEAR - 1}` : ""}
        </p>
      </Reveal>
      {others.length > 0 && (
        <Reveal delay={1.1}>
          <p className={styles.note}>
            {nobodyElse
              ? `Neither ${others.map((o) => o.person).join(" nor ")} picked them once this year. All yours.`
              : others.map((o) => `${o.person}: ${plural(o.count, "song")}`).join(" · ")}
          </p>
        </Reveal>
      )}
    </Shell>
  );
}

function Movement({ rank, lastYearRank }: { rank: number; lastYearRank: number | null }) {
  if (lastYearRank === null) return <span className={`${styles.badge} ${styles.badgeNew}`}>NEW</span>;
  const delta = lastYearRank - rank;
  if (delta === 0) return <span className={styles.badge}>=</span>;
  return (
    <span className={`${styles.badge} ${delta > 0 ? styles.badgeUp : styles.badgeDown}`}>
      {delta > 0 ? `▲${delta}` : `▼${-delta}`}
    </span>
  );
}

function TopArtistsSlide({ data, theme }: SlideProps) {
  const max = Math.max(...data.topArtists.map((a) => a.count));
  return (
    <Shell eyebrow="TOP 10 ARTISTS" title="Who you couldn't stop picking">
      <ol className={styles.list}>
        {data.topArtists.map((a, i) => (
          <ListRow
            key={a.name}
            i={i}
            name={a.name}
            coverId={a.coverId}
            value={<PointsAndSongs entry={a} />}
            barShare={a.count / max}
            accent={theme[0]}
            badge={<Movement rank={i + 1} lastYearRank={a.lastYearRank} />}
          />
        ))}
        <li className={styles.listUnit}>songs and points · arrows compare with your {WRAPPED_YEAR - 1} ranking</li>
      </ol>
    </Shell>
  );
}

function DiscoveriesSlide({ data, theme }: SlideProps) {
  const max = Math.max(...data.discoveries.map((d) => d.count));
  return (
    <Shell eyebrow="DISCOVERIES OF THE YEAR" title="Artists who arrived this year">
      <ol className={styles.list}>
        {data.discoveries.map((d, i) => (
          <ListRow
            key={d.name}
            i={i}
            name={d.name}
            sub={d.priorCount === 0 ? "brand new to you" : `only ${plural(d.priorCount, "song")} before ${WRAPPED_YEAR}`}
            coverId={d.coverId}
            value={<PointsAndSongs entry={d} />}
            barShare={d.count / max}
            accent={theme[0]}
          />
        ))}
        <li className={styles.listUnit}>songs and points this year</li>
      </ol>
    </Shell>
  );
}

function AlbumsSlide({ data, theme }: SlideProps) {
  return (
    <Shell eyebrow="TOP 10 ALBUMS" title="The records you kept coming back to">
      {rankedRows(data.topAlbums, theme[0], "songs picked from each, and their points", true)}
    </Shell>
  );
}

function GenresSlide({ data, theme }: SlideProps) {
  const top = data.topGenres[0];
  return (
    <Shell eyebrow="YOUR SOUND">
      <BigName>{top.name}</BigName>
      <Reveal delay={0.5}>
        <p className={styles.lead}>
          was in <CountUp value={Math.round((top.count / data.totalSongs) * 100)} format="percent" delay={0.6} /> of
          your picks
        </p>
      </Reveal>
      <Reveal delay={0.8} className={styles.fullWidth}>
        {rankedRows(data.topGenres, theme[0], "songs and points per genre (a song can count toward several)", false)}
      </Reveal>
    </Shell>
  );
}

function SubgenresSlide({ data, theme }: SlideProps) {
  return (
    <Shell eyebrow="TOP 10 SUBGENRES" title="Zooming in">
      {rankedRows(data.topSubgenres, theme[0], "songs and points per subgenre", false)}
    </Shell>
  );
}

function ErasSlide({ data, theme }: SlideProps) {
  const max = Math.max(...data.decades.map((d) => d.count));
  return (
    <Shell eyebrow="TIME TRAVEL" title="When your music was made">
      <div className={styles.columns}>
        {data.decades.map((d, i) => (
          <div key={d.name} className={styles.column}>
            <div className={styles.columnValue}>{d.count}</div>
            <div className={styles.columnTrack}>
              <motion.div
                className={styles.columnFill}
                style={{ background: theme[0] }}
                initial={{ height: 0 }}
                animate={{ height: d.count === 0 ? 0 : `${Math.max(d.count / max, 0.03) * 100}%` }}
                transition={{ duration: 0.9, delay: 0.3 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <div className={styles.columnLabel}>{d.name}</div>
          </div>
        ))}
      </div>
      <Reveal delay={1} className={styles.tileGrid}>
        {data.topReleaseYear && (
          <div className={styles.tile}>
            <div className={styles.tileValue}>{data.topReleaseYear.year}</div>
            <div className={styles.tileLabel}>top release year ({data.topReleaseYear.count})</div>
          </div>
        )}
        <div className={styles.tile}>
          <div className={styles.tileValue}>
            <CountUp value={data.freshShare * 100} format="percent" delay={1.1} />
          </div>
          <div className={styles.tileLabel}>released in {WRAPPED_YEAR}</div>
        </div>
      </Reveal>
      {data.oldestSong && (
        <Reveal delay={1.4}>
          <p className={styles.note}>
            Oldest pick: "{data.oldestSong.title}" by {data.oldestSong.artists}, from {data.oldestSong.year}
          </p>
        </Reveal>
      )}
    </Shell>
  );
}

function ReleaseMonthsSlide({ data }: SlideProps) {
  return (
    <Shell eyebrow={`${WRAPPED_YEAR} IN NEW RELEASES`} title="Your favorite new song from each month">
      <div className={styles.monthGrid}>
        {data.releaseMonthFavorites.map((r, i) => (
          <motion.div
            key={r.month}
            className={`${styles.monthCard} ${r.song ? "" : styles.monthCardEmpty}`}
            initial={{ opacity: 0, rotateY: 90 }}
            animate={{ opacity: 1, rotateY: 0 }}
            transition={{ duration: 0.5, delay: 0.3 + i * 0.08 }}
          >
            {r.song && <Cover id={r.song.spotifyId} size={44} label={r.song.title} />}
            <div className={styles.monthCardBody}>
              <div className={styles.monthCardMonth}>{monthName(r.month).slice(0, 3)}</div>
              <div className={styles.monthCardTitle}>{r.song ? r.song.title : "no pick"}</div>
              {r.song && <div className={styles.monthCardArtist}>{r.song.artists}</div>}
            </div>
          </motion.div>
        ))}
      </div>
      <Reveal delay={1.4}>
        <p className={styles.note}>Grouped by when the song came out, not when you picked it.</p>
      </Reveal>
    </Shell>
  );
}

function HallOfFameSlide({ data, theme }: SlideProps) {
  return (
    <Shell eyebrow="HALL OF FAME" title="Every song you put at #1">
      <SongList songs={data.hallOfFame} accent={theme[0]} showMonth />
    </Shell>
  );
}

function MonthsSlide({ data }: SlideProps) {
  const disc = data.discoveryMonth!;
  const loyal = data.loyalMonth;
  const diverse = data.diverseMonth;
  return (
    <Shell eyebrow="EXPLORER VS. LOYALIST">
      <Reveal delay={0.2} className={styles.duel}>
        <div className={styles.duelLabel}>Most adventurous</div>
        <div className={styles.duelValue}>{monthLabel(disc.month)}</div>
        <div className={styles.duelSub}>
          <CountUp value={disc.count} delay={0.4} /> artists you'd never picked before
        </div>
      </Reveal>
      {loyal && loyal.month !== disc.month && (
        <Reveal delay={0.7} className={styles.duel}>
          <div className={styles.duelLabel}>Most loyal</div>
          <div className={styles.duelValue}>{monthLabel(loyal.month)}</div>
          <div className={styles.duelSub}>
            {loyal.count === 0 ? "not a single new artist" : `only ${plural(loyal.count, "new artist")}`}
          </div>
        </Reveal>
      )}
      {diverse && (
        <Reveal delay={1.2} className={styles.duel}>
          <div className={styles.duelLabel}>Most diverse</div>
          <div className={styles.duelValue}>{monthLabel(diverse.month)}</div>
          <div className={styles.duelSub}>
            {plural(diverse.artists, "artist")}, none with more than {plural(diverse.topArtistCount, "song")}
          </div>
        </Reveal>
      )}
    </Shell>
  );
}

function StreakSlide({ data }: SlideProps) {
  const s = data.longestStreak!;
  return (
    <Shell eyebrow="LONGEST STREAK">
      <Reveal delay={0.1}>
        <Cover id={s.coverId} size={130} label={s.name} rounded />
      </Reveal>
      <BigName delay={0.35}>{s.name}</BigName>
      <Reveal delay={0.6}>
        <p className={styles.lead}>
          in your top 25 for <CountUp value={s.length} delay={0.7} /> straight months
        </p>
      </Reveal>
      <Reveal delay={0.9}>
        <p className={styles.note}>
          {monthLabel(s.start, "short")} – {monthLabel(s.end, "short")}
        </p>
      </Reveal>
    </Shell>
  );
}

function WonderSlide({ data }: SlideProps) {
  const w = data.oneMonthWonder!;
  return (
    <Shell eyebrow="ONE-MONTH WONDER">
      <Reveal delay={0.1}>
        <Cover id={w.coverId} size={130} label={w.name} rounded />
      </Reveal>
      <BigName delay={0.35}>{w.name}</BigName>
      <Reveal delay={0.6}>
        <p className={styles.lead}>
          {plural(w.count, "song")} in {monthLabel(w.month)}, then never again this year
        </p>
      </Reveal>
    </Shell>
  );
}

function SharedWithSlide({ data }: SlideProps) {
  return (
    <Shell eyebrow="TASTE IN COMMON" title="Your picks your friends also had">
      <div className={styles.sharedGrid}>
        {data.sharedWithFriends.map((f, i) => (
          <Reveal key={f.person} delay={0.3 + i * 0.4} className={styles.sharedCard}>
            <div className={styles.sharedCount}>
              <CountUp value={f.count} delay={0.4 + i * 0.4} />
            </div>
            <div className={styles.sharedLabel}>songs shared with {f.person}</div>
            <div className={styles.coverStrip}>
              {f.examples.map((e) => (
                <Cover key={`${e.month}-${e.title}`} id={e.spotifyId} size={40} label={e.title} />
              ))}
            </div>
            {f.examples[0] && (
              <div className={styles.sharedTop}>
                Top one: "{f.examples[0].title}" by {f.examples[0].artists}
              </div>
            )}
          </Reveal>
        ))}
      </div>
      <Reveal delay={1.3}>
        <p className={styles.note}>Your {WRAPPED_YEAR} picks that they had at any point, even years ago.</p>
      </Reveal>
    </Shell>
  );
}

function SharedAllSlide({ data, theme }: SlideProps) {
  const all = data.sharedWithEveryone;
  return (
    <Shell
      eyebrow="THE GROUP CHAT"
      title={
        <>
          <CountUp value={all.count} /> of your picks made all {data.friends.length + 1} of your lists
        </>
      }
    >
      <SongList songs={all.examples} accent={theme[0]} />
      {all.count > all.examples.length && (
        <p className={styles.note}>Your {all.examples.length} highest-ranked of them.</p>
      )}
    </Shell>
  );
}

function CalledFirstSlide({ data }: SlideProps) {
  const wins = data.calledFirst.slice(0, 4);
  const losses = data.putOnBy.slice(0, 3);
  return (
    <Shell eyebrow="WHO CALLED IT FIRST">
      <Reveal delay={0.2}>
        <HugeNumber delay={0.2}>
          <CountUp value={data.calledFirst.length} delay={0.3} />
        </HugeNumber>
        <p className={styles.lead}>of this year's artists you picked before anyone else did</p>
      </Reveal>
      {wins.length > 0 && (
        <Reveal delay={0.7} className={styles.factList}>
          {wins.map((w) => (
            <div key={w.artist} className={styles.fact}>
              <strong>{w.artist}</strong>: you in {monthLabel(w.yourMonth, "short")},{" "}
              {w.others.map((o) => `${o.person} in ${monthLabel(o.month, "short")}`).join(", ")}
            </div>
          ))}
        </Reveal>
      )}
      {losses.length > 0 && (
        <Reveal delay={1.2} className={styles.factList}>
          <div className={styles.factHeading}>
            And {plural(data.putOnBy.length, "artist")} your friends got to first, like
          </div>
          {losses.map((l) => (
            <div key={l.artist} className={styles.fact}>
              <strong>{l.artist}</strong>: {l.others.map((o) => `${o.person} in ${monthLabel(o.month, "short")}`).join(", ")}, you in{" "}
              {monthLabel(l.yourMonth, "short")}
            </div>
          ))}
        </Reveal>
      )}
    </Shell>
  );
}

function OverlapSlide({ data, theme }: SlideProps) {
  return (
    <Shell eyebrow="TASTE MATCH" title="How much your artists overlap">
      <div className={styles.fullWidth}>
        {data.overlap.map((o, i) => (
          <Reveal key={o.person} delay={0.3 + i * 0.4} className={styles.overlapRow}>
            <div className={styles.overlapHead}>
              <span>you + {o.person}</span>
              <span className={styles.overlapPct}>
                <CountUp value={o.percent} format="percent" delay={0.4 + i * 0.4} />
              </span>
            </div>
            <div className={styles.barTrack}>
              <motion.div
                className={styles.barFill}
                style={{ background: theme[0] }}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(o.percent, 2)}%` }}
                transition={{ duration: 1.2, delay: 0.4 + i * 0.4, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            {o.sharedArtists.length > 0 && <div className={styles.rowSub}>both into {o.sharedArtists.join(", ")}</div>}
          </Reveal>
        ))}
      </div>
      <Reveal delay={1.4}>
        <p className={styles.note}>Artists you both picked this year, out of all artists either of you picked.</p>
      </Reveal>
    </Shell>
  );
}

function ListeningTimeSlide({ data }: SlideProps) {
  const { hours, minutes } = formatHours(data.totalListeningMs);
  return (
    <Shell eyebrow="TIME WELL SPENT">
      <HugeNumber>
        <CountUp value={hours} />
        <span className={styles.unit}>h</span> <CountUp value={minutes} delay={0.5} />
        <span className={styles.unit}>m</span>
      </HugeNumber>
      <Reveal delay={0.6}>
        <p className={styles.lead}>to play every song in your {WRAPPED_YEAR} top 25s back to back, once each</p>
      </Reveal>
      {data.longestMonth && data.shortestMonth && (
        <div className={styles.duelGroup}>
          <Reveal delay={0.9} className={styles.duel}>
            <div className={styles.duelLabel}>Longest top 25</div>
            <div className={styles.duelValue}>{monthLabel(data.longestMonth.month)}</div>
            <div className={styles.duelSub}>{formatTotalDurationWords(data.longestMonth.durationMs)}</div>
          </Reveal>
          <Reveal delay={1.2} className={styles.duel}>
            <div className={styles.duelLabel}>Shortest top 25</div>
            <div className={styles.duelValue}>{monthLabel(data.shortestMonth.month)}</div>
            <div className={styles.duelSub}>{formatTotalDurationWords(data.shortestMonth.durationMs)}</div>
          </Reveal>
        </div>
      )}
    </Shell>
  );
}

function SummarySlide({ data, theme }: SlideProps) {
  const { hours } = formatHours(data.totalListeningMs);
  return (
    <>
    <Confetti colors={[theme[0], theme[1], "#ffffff", "#ffcf3d"]} delay={0.3} count={60} />
    <motion.div
      className={styles.summaryCard}
      initial={{ opacity: 0, scale: 0.85, rotate: -3 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 120, damping: 14 }}
    >
      <div className={styles.summaryHead}>
        <Cover id={data.topArtists[0]?.coverId ?? null} size={96} label={data.topArtists[0]?.name ?? "?"} />
        <div>
          <div className={styles.eyebrow}>TOP 25 WRAPPED {WRAPPED_YEAR}</div>
          <div className={styles.summaryName}>{data.person}</div>
        </div>
      </div>
      <div className={styles.summaryCols}>
        <div>
          <div className={styles.summaryLabel}>Top artists</div>
          <ol className={styles.summaryList}>
            {data.topArtists.slice(0, 5).map((a) => (
              <li key={a.name}>{a.name}</li>
            ))}
          </ol>
        </div>
        <div>
          <div className={styles.summaryLabel}>Top albums</div>
          <ol className={styles.summaryList}>
            {data.topAlbums.slice(0, 5).map((a) => (
              <li key={a.name}>{a.name}</li>
            ))}
          </ol>
        </div>
      </div>
      <div className={styles.summaryStats}>
        <div>
          <div className={styles.summaryLabel}>Songs</div>
          <div className={styles.summaryValue}>{data.totalSongs}</div>
        </div>
        <div>
          <div className={styles.summaryLabel}>Hours</div>
          <div className={styles.summaryValue}>{hours}</div>
        </div>
        <div>
          <div className={styles.summaryLabel}>Top genre</div>
          <div className={styles.summaryValue}>{data.topGenres[0]?.name ?? "—"}</div>
        </div>
        <div>
          <div className={styles.summaryLabel}>Discovery</div>
          <div className={styles.summaryValue}>{data.discoveries[0]?.name ?? "—"}</div>
        </div>
      </div>
    </motion.div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Top 100 (built from the person's month ranking; see lib/wrappedTop100.ts)

const TOP10_SIZE = 10;
/** Song titles longer than this get a plain heading instead of the letter-by-letter drop. */
const BIG_NAME_MAX_CHARS = 36;

function OdditiesSlide({ data }: SlideProps) {
  const { takeover, longest, shortest, titleWord } = data.oddities;
  return (
    <Shell eyebrow="ODDS AND ENDS" title="The weird stuff">
      {takeover && (
        <Reveal delay={0.3} className={styles.duel}>
          <div className={styles.duelLabel}>Biggest takeover</div>
          <div className={styles.duelValue}>{takeover.artist}</div>
          <div className={styles.duelSub}>
            took {takeover.count} of your 25 spots in {monthLabel(takeover.month)}
          </div>
        </Reveal>
      )}
      {longest && (
        <Reveal delay={0.6} className={styles.duel}>
          <div className={styles.duelLabel}>Marathon vs. sprint</div>
          <div className={styles.oddSong}>
            {longest.title} <span className={styles.oddTime}>{formatDuration(longest.durationMs)}</span>
          </div>
          {shortest && (
            <div className={styles.duelSub}>
              vs. {shortest.title} <span className={styles.oddTime}>{formatDuration(shortest.durationMs)}</span>
            </div>
          )}
        </Reveal>
      )}
      {titleWord && (
        <Reveal delay={0.9} className={styles.duel}>
          <div className={styles.duelLabel}>Word of the year</div>
          <div className={styles.duelValue}>“{titleWord.word}”</div>
          <div className={styles.duelSub}>shows up in {titleWord.songs.length} of your song titles:</div>
          <ul className={styles.oddWordSongs}>
            {titleWord.songs.map((song) => (
              <li title={`${song.title} · ${song.artists}`} key={`${song.month}-${song.title}`}>
                {song.title} <span className={styles.oddWordArtist}>· {song.artists}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      )}
    </Shell>
  );
}

function OffTasteSlide({ data, theme }: SlideProps) {
  return (
    <Shell eyebrow="OUTSIDE YOUR LANE" title="Not my thing, but…">
      <ol className={styles.list}>
        {data.offTaste.map((e, i) => (
          <ListRow
            key={e.artist}
            i={i}
            name={e.artist}
            sub={`${e.genre} · ${e.songs.map((song) => song.title).join(", ")}`}
            coverId={e.coverId}
            accent={theme[0]}
          />
        ))}
      </ol>
      <p className={styles.note}>Genres you'd barely touched before {WRAPPED_YEAR}, and still let in.</p>
    </Shell>
  );
}

function top100Sub(entry: Top100Entry): string {
  return `${entry.artists} · #${entry.rank} in ${monthLabel(entry.month, "short")}`;
}

function Top100GateSlide({ top100, onRank }: SlideProps) {
  const isUpdate = top100.newMonths.length > 0;
  return (
    <Shell eyebrow="YOUR TOP 100" title="One more thing">
      <Reveal delay={0.3}>
        <p className={styles.lead}>
          {isUpdate
            ? `Your ${top100.newMonths.map((m) => monthLabel(m)).join(" and ")} list is in. Update your month ranking to rebuild your Top 100.`
            : `Rank your ${plural(top100.order.length, "monthly list")} from ${WRAPPED_YEAR}, best to worst, and we'll build your Top 100 songs of the year from it.`}
        </p>
      </Reveal>
      <Reveal delay={0.6}>
        <motion.button
          type="button"
          className={styles.ctaButton}
          onClick={onRank}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
        >
          {isUpdate ? "Update my ranking" : "Rank my months"}
        </motion.button>
      </Reveal>
      <Reveal delay={0.9}>
        <p className={styles.note}>
          Takes about a minute. Your ranking is saved in this browser.
        </p>
      </Reveal>
    </Shell>
  );
}

function Top100IntroSlide({ top100, onRank, onResetRanking }: SlideProps) {
  const best = top100.order[0];
  const worst = top100.order[top100.order.length - 1];
  return (
    <Shell eyebrow="YOUR TOP 100" title="Built from your ranking">
      <Reveal delay={0.3} className={styles.duel}>
        <div className={styles.duelLabel}>Your best month</div>
        <div className={styles.duelValue}>{monthLabel(best)}</div>
      </Reveal>
      {worst !== best && (
        <Reveal delay={0.6} className={styles.duel}>
          <div className={styles.duelLabel}>Your worst month</div>
          <div className={styles.duelValue}>{monthLabel(worst)}</div>
        </Reveal>
      )}
      <Reveal delay={0.9}>
        <p className={styles.note}>
          A song ranks higher the better its month was and the higher it placed in that month.
        </p>
      </Reveal>
      <Reveal delay={1.1}>
        <div className={styles.linkRow}>
          <button type="button" className={styles.linkButton} onClick={onRank}>
            Change ranking
          </button>
          <button type="button" className={styles.linkButton} onClick={onResetRanking}>
            Reset ranking
          </button>
        </div>
      </Reveal>
    </Shell>
  );
}

/** The whole Top 100 as one scrollable countdown, #1 at the bottom; the top 10 get covers. */
function Top100Slide({ top100 }: SlideProps) {
  const entries = top100.entries!;
  const countdown = [...entries].reverse();
  return (
    <Shell eyebrow="YOUR TOP 100" title={`#${entries.length} to #1`}>
      <ol className={styles.miniList} data-no-nav>
        {countdown.map((e, i) => {
          const place = entries.length - i;
          const isTop = place <= TOP10_SIZE;
          return (
            <motion.li
              key={`${e.month}-${e.title}`}
              className={`${styles.miniRow} ${isTop ? styles.miniRowTop : ""}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.2 + Math.min(i, 20) * 0.04 }}
            >
              <span className={styles.miniNum}>{place}</span>
              {isTop && <Cover id={e.spotifyId} label={e.title} className={styles.miniCover} />}
              <span className={styles.miniBody}>
                <span className={styles.miniTitle}>{e.title}</span>
                <span className={styles.miniSub}>{top100Sub(e)}</span>
              </span>
            </motion.li>
          );
        })}
      </ol>
      <p className={styles.note}>Scroll down to count down to #1.</p>
    </Shell>
  );
}

function SongOfTheYearSlide({ top100, theme }: SlideProps) {
  const song = top100.entries![0];
  return (
    <Shell eyebrow={`YOUR SONG OF ${WRAPPED_YEAR}`}>
      <motion.div
        initial={{ opacity: 0, scale: 0.5, rotate: 8 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 13, delay: 0.15 }}
        className={styles.heroCover}
      >
        <div className={styles.float}>
          <Cover id={song.spotifyId} size={180} label={song.title} />
        </div>
      </motion.div>
      <Confetti colors={[theme[0], theme[1], "#ffffff", "#ffcf3d"]} delay={0.5} count={60} />
      {song.title.length <= BIG_NAME_MAX_CHARS ? (
        <BigName delay={0.45}>{song.title}</BigName>
      ) : (
        <Reveal delay={0.45}>
          <div className={styles.longSongTitle}>{song.title}</div>
        </Reveal>
      )}
      <Reveal delay={0.8}>
        <p className={styles.lead}>{song.artists}</p>
      </Reveal>
      <Reveal delay={1.1}>
        <p className={styles.note}>
          #{song.rank} in {monthLabel(song.month)}, {song.monthPlace === 1 ? "your best month" : `the month you ranked #${song.monthPlace}`}
        </p>
      </Reveal>
    </Shell>
  );
}
