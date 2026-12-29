import { useEffect, useMemo, useRef, useState } from "react";
import type { Dataset, Track } from "../data/types";
import { sortedMonths } from "../lib/stats";
import { directGenresForArtists } from "../lib/artistGenres";
import { useMonthRange } from "../lib/useMonthRange";
import { startPositionMs, useSpotifyPlayback } from "../lib/useSpotifyPlayback";
import { usePersistedSetState, usePersistedState } from "../lib/usePersistedState";
import { ModeSwitch } from "./ModeSwitch";
import { RangePicker } from "./RangePicker";
import { SpotifyButton, SpotifyNotice } from "./SpotifyControls";
import styles from "./GuessTheSong.module.css";

interface GuessTheSongProps {
  dataset: Dataset;
}

/** Game lengths offered before starting; the highest possible score is rounds x MAX_POINTS. */
const ROUND_OPTIONS = ["5", "10", "20"] as const;
type RoundOption = (typeof ROUND_OPTIONS)[number];
const DEFAULT_ROUNDS: RoundOption = "10";
const ROUND_SECONDS = 30;
const OPTION_COUNT = 4;
/** How long to show the correct/incorrect reveal before auto-advancing. */
const REVEAL_MS = 1800;
/** Correct answer scoring: fastest possible answer scores MAX_POINTS, right
 * at the buzzer scores MIN_POINTS - linear in between. A timeout/wrong pick
 * always scores 0. */
const MIN_POINTS = 10;
const MAX_POINTS = 100;

interface PoolTrack {
  track: Track;
  person: string;
  month: string;
}

interface AnswerOption {
  key: string;
  title: string;
  artists: string;
}

interface Round {
  correct: PoolTrack;
  options: AnswerOption[];
  correctKey: string;
}

type RoundStatus = "playing" | "answered" | "timeout";

function optionKey(p: PoolTrack): string {
  return `${p.person}|${p.month}|${p.track.rank}`;
}

function shuffled<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds one round: picks a random correct track from the pool, then fills
 * 3 fake options preferring other tracks BY THE SAME ARTIST(S) first (the
 * trickiest, closest-call fakes), falling back to tracks sharing a genre
 * with the correct pick, and finally plain random tracks if both pools run
 * thin - per the project owner's own spec ("a mix of songs from the same
 * artist or from the same genre, a mix of that").
 */
function buildRound(pool: PoolTrack[]): Round | null {
  if (pool.length < OPTION_COUNT) return null;
  const correct = randomFrom(pool);
  if (!correct) return null;
  const correctKey = optionKey(correct);
  const correctArtists = new Set(correct.track.creditedArtists);
  const correctGenres = new Set(directGenresForArtists(correct.track.scoringArtists));

  const sameArtist: PoolTrack[] = [];
  const sameGenre: PoolTrack[] = [];
  const rest: PoolTrack[] = [];
  for (const p of pool) {
    if (optionKey(p) === correctKey) continue;
    // Avoid two options that are literally the same song (e.g. a duplicate
    // pick across people/months) - would make the question unanswerable.
    if (p.track.title === correct.track.title) continue;
    const isSameArtist = p.track.creditedArtists.some((a) => correctArtists.has(a));
    if (isSameArtist) {
      sameArtist.push(p);
      continue;
    }
    const genres = directGenresForArtists(p.track.scoringArtists);
    if (genres.some((g) => correctGenres.has(g))) {
      sameGenre.push(p);
    } else {
      rest.push(p);
    }
  }

  const fakes: PoolTrack[] = [];
  const seenTitles = new Set([correct.track.title]);
  function take(from: PoolTrack[]) {
    for (const candidate of shuffled(from)) {
      if (fakes.length >= OPTION_COUNT - 1) return;
      if (seenTitles.has(candidate.track.title)) continue;
      seenTitles.add(candidate.track.title);
      fakes.push(candidate);
    }
  }
  take(sameArtist);
  take(sameGenre);
  take(rest);
  if (fakes.length < OPTION_COUNT - 1) return null;

  const options = shuffled(
    [correct, ...fakes].map((p) => ({
      key: optionKey(p),
      title: p.track.title,
      artists: p.track.creditedArtists.join(", "),
    }))
  );

  return { correct, options, correctKey };
}

function randomFrom<T>(pool: T[]): T | null {
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * The correct answer's score is linear in how much of the 30s clock is left
 * when the pick is made - answering instantly scores MAX_POINTS, answering
 * right at the buzzer still scores the MIN_POINTS floor (never 0 for a
 * correct-but-slow answer; only a timeout/wrong pick scores 0).
 */
function pointsForRemaining(remainingMs: number): number {
  const frac = Math.max(0, Math.min(1, remainingMs / (ROUND_SECONDS * 1000)));
  return Math.round(MIN_POINTS + (MAX_POINTS - MIN_POINTS) * frac);
}

/** Same official Spotify track embed Replay.tsx/Top25Fight.tsx use, but
 * clipped to a short height via an overflow-hidden wrapper so only the
 * scrub-bar strip is visible - Spotify's embed UI always shows cover
 * art/title/artist and there's no param to suppress that, so hiding it is
 * done in CSS, not via the embed's own options.
 * Tried `autoplay=1` (plus the iframe's `allow="autoplay"`) to start
 * playback automatically - verified via a headless Playwright check (both
 * with and without the browser's autoplay restrictions disabled entirely)
 * that Spotify's track embed does not actually honor that param, so real
 * autoplay isn't achievable here; the fix instead is making the real play
 * button fully clickable - see .playHitArea below, which overlays a
 * full-width invisible button aligned to the embed's own play button so the
 * whole clipped strip is clickable, not just the 1px sliver of the real
 * button that peeks into the crop. */
function HiddenSpotifyEmbed({ spotifyId }: { spotifyId: string }) {
  return (
    <div className={styles.embedClip}>
      <iframe
        key={spotifyId}
        className={styles.spotifyEmbed}
        src={`https://open.spotify.com/embed/track/${spotifyId}?utm_source=generator`}
        width="100%"
        height="152"
        style={{ border: 0 }}
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
        title="Mystery track"
      />
    </div>
  );
}

export function GuessTheSong({ dataset }: GuessTheSongProps) {
  const availableMonths = useMemo(() => sortedMonths(dataset, undefined), [dataset]);
  const {
    startIndex,
    endIndex,
    lastIndex,
    rangeOptions,
    availableYears,
    handleSliderChange,
    applyPreset,
    applyYear,
  } = useMonthRange(availableMonths, "guess");

  // Which people's own picks are eligible to be drawn as the mystery track
  // (or used as a same-artist/same-genre fake option) - a plain checkmark
  // per person, defaulting to everyone selected, same
  // "everyone on by default" convention the genre filter uses. Unlike
  // Shared's 3-state PresenceFilter (which asks "did this person have this
  // SONG"), this is a simpler yes/no "is this person's pool in play at
  // all" - there's no meaningful "excluded" vs "any" distinction here, so a
  // plain checkbox set fits better than reusing the 3-state cycle control.
  const [includedPeople, setIncludedPeople] = usePersistedSetState(
    "top25tracker:guessIncludedPeople",
    () => dataset.people
  );

  function togglePerson(person: string) {
    setIncludedPeople((prev) => {
      const next = new Set(prev);
      if (next.has(person)) next.delete(person);
      else next.add(person);
      return next;
    });
  }

  const pool = useMemo(() => {
    const items: PoolTrack[] = [];
    for (const list of dataset.lists) {
      if (!includedPeople.has(list.person)) continue;
      if (rangeOptions.startMonth && list.month < rangeOptions.startMonth) continue;
      if (rangeOptions.endMonth && list.month > rangeOptions.endMonth) continue;
      for (const track of list.tracks) {
        if (track.spotifyId) items.push({ track, person: list.person, month: list.month });
      }
    }
    return items;
  }, [dataset, includedPeople, rangeOptions.startMonth, rangeOptions.endMonth]);

  const [score, setScore] = useState(0);
  const [roundNum, setRoundNum] = useState(0);
  const [round, setRound] = useState<Round | null>(null);
  const [status, setStatus] = useState<RoundStatus>("playing");
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [lastPoints, setLastPoints] = useState(0);
  const [started, setStarted] = useState(false);
  const [noRound, setNoRound] = useState(false);
  const [roundChoice, setRoundChoice] = usePersistedState<RoundOption>(
    "top25tracker:guessRounds",
    DEFAULT_ROUNDS
  );
  const selectedRounds = ROUND_OPTIONS.includes(roundChoice) ? roundChoice : DEFAULT_ROUNDS;
  // Locked in when a game starts, so the selector can't change a game in progress.
  const [totalRounds, setTotalRounds] = useState(Number(DEFAULT_ROUNDS));
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const deadlineRef = useRef<number>(0);
  const [remainingMs, setRemainingMs] = useState(ROUND_SECONDS * 1000);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clearRevealTimer() {
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }

  function drawRound(nextRoundNum: number) {
    const r = buildRound(pool);
    if (!r) {
      setRound(null);
      setNoRound(true);
      return;
    }
    setNoRound(false);
    setRound(r);
    setRoundNum(nextRoundNum);
    setStatus("playing");
    setPickedKey(null);
    deadlineRef.current = Date.now() + ROUND_SECONDS * 1000;
    setRemainingMs(ROUND_SECONDS * 1000);
  }

  function startGame() {
    clearRevealTimer();
    setScore(0);
    setCorrectCount(0);
    setFinished(false);
    setTotalRounds(Number(selectedRounds));
    setStarted(true);
    drawRound(1);
  }

  // Countdown tick, only while a round is actively being played.
  useEffect(() => {
    if (status !== "playing" || !round) return;
    const id = setInterval(() => {
      const left = deadlineRef.current - Date.now();
      if (left <= 0) {
        setRemainingMs(0);
        setStatus("timeout");
        setLastPoints(0);
      } else {
        setRemainingMs(left);
      }
    }, 100);
    return () => clearInterval(id);
  }, [status, round]);

  // After a reveal pause (whether the round ended by pick or timeout), move
  // to the next round, or to the results once the last round is done.
  useEffect(() => {
    if (status !== "answered" && status !== "timeout") return;
    clearRevealTimer();
    revealTimerRef.current = setTimeout(() => {
      if (roundNum >= totalRounds) setFinished(true);
      else drawRound(roundNum + 1);
    }, REVEAL_MS);
    return clearRevealTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  function pick(key: string) {
    if (status !== "playing" || !round) return;
    const left = Math.max(0, deadlineRef.current - Date.now());
    const correct = key === round.correctKey;
    const points = correct ? pointsForRemaining(left) : 0;
    setPickedKey(key);
    setLastPoints(points);
    setStatus("answered");
    setScore((s) => s + points);
    if (correct) setCorrectCount((c) => c + 1);
  }

  const inProgress = started && !finished;
  const mysteryTrack = inProgress && round ? round.correct.track : null;
  const spotify = useSpotifyPlayback(mysteryTrack?.spotifyId ?? null, startPositionMs(mysteryTrack?.durationMs), {
    settingKey: "top25tracker:guessSpotifyPlayback",
    pauseWhenDone: true,
  });
  // The embed stays as the player for anyone not connected, or when Spotify can't play.
  const playsInSpotify = spotify.connected && spotify.enabled && !spotify.problem;
  const pctRemaining = (remainingMs / (ROUND_SECONDS * 1000)) * 100;

  return (
    <div className={styles.wrap}>
      <div className={styles.headRow}>
        <div>
          <h2 className={styles.heading}>Guess the Song</h2>
          <p className={styles.sub}>
            Listen, then pick the right title before the clock runs out. Faster correct answers
            score more. Pick how many rounds to play, then go for the highest score.
          </p>
        </div>
      </div>

      <RangePicker
        months={availableMonths}
        startIndex={startIndex}
        endIndex={endIndex}
        lastIndex={lastIndex}
        availableYears={availableYears}
        onSliderChange={handleSliderChange}
        onPreset={applyPreset}
        onYear={applyYear}
      />

      <div className={styles.peopleRow} role="group" aria-label="Filter by whose songs are eligible">
        {dataset.people.map((person) => (
          <label key={person} className={styles.personCheckbox}>
            <input
              type="checkbox"
              checked={includedPeople.has(person)}
              onChange={() => togglePerson(person)}
            />
            {person}
          </label>
        ))}
      </div>

      {pool.length < OPTION_COUNT ? (
        <p className={styles.empty}>
          Not enough Spotify-matched songs in this time range to play - widen the range or
          include more people above.
        </p>
      ) : (
        <div className={styles.startRow}>
          {!inProgress && (
            <ModeSwitch
              value={selectedRounds}
              options={ROUND_OPTIONS.map((n) => ({ value: n, label: `${n} rounds` }))}
              onChange={setRoundChoice}
              aria-label="Number of rounds"
            />
          )}
          <button type="button" className={styles.startButton} onClick={startGame}>
            {inProgress ? "Restart" : started ? "Play again" : "Start game"}
          </button>
          {/* Connecting leaves the page, so it isn't offered mid-game. */}
          {(!inProgress || spotify.connected) && (
            <SpotifyButton playback={spotify} className={styles.spotifyButton} />
          )}
          {inProgress && <div className={styles.scoreDisplay}>Score: {score}</div>}
        </div>
      )}

      <SpotifyNotice playback={spotify} className={styles.spotifyNotice} retryClassName={styles.retryButton} />

      {started && noRound && (
        <p className={styles.empty}>
          Couldn't put together 4 distinct options from this pool - widen the time range and
          restart.
        </p>
      )}

      {started && finished && (
        <div className={styles.resultBanner}>
          <div className={styles.resultTitle}>Game over</div>
          <div className={styles.resultScore}>
            {score} points · {correctCount} of {totalRounds} correct
          </div>
        </div>
      )}

      {inProgress && round && (
        <div className={styles.game}>
          <div className={styles.timerRow}>
            <div className={styles.timerTrack}>
              <div
                className={styles.timerFill}
                style={{ width: `${pctRemaining}%` }}
                data-urgent={remainingMs < 8000}
              />
            </div>
            <div className={styles.timerLabel}>{Math.ceil(remainingMs / 1000)}s</div>
          </div>

          {!playsInSpotify && round.correct.track.spotifyId && (
            <HiddenSpotifyEmbed spotifyId={round.correct.track.spotifyId} />
          )}

          <div className={styles.optionsGrid}>
            {round.options.map((opt) => {
              const isPicked = pickedKey === opt.key;
              const isCorrect = opt.key === round.correctKey;
              const revealed = status === "answered" || status === "timeout";
              return (
                <button
                  key={opt.key}
                  type="button"
                  className={styles.optionButton}
                  disabled={status !== "playing"}
                  data-correct={revealed && isCorrect ? "true" : undefined}
                  data-wrong={revealed && isPicked && !isCorrect ? "true" : undefined}
                  onClick={() => pick(opt.key)}
                >
                  <span className={styles.optionTitle}>{opt.title}</span>
                  <span className={styles.optionArtists}>{opt.artists}</span>
                </button>
              );
            })}
          </div>

          {(status === "answered" || status === "timeout") && (
            <div className={styles.feedback}>
              {status === "timeout"
                ? "Time's up! +0"
                : pickedKey === round.correctKey
                  ? `Correct! +${lastPoints}`
                  : "Wrong! +0"}
            </div>
          )}

          <div className={styles.roundLabel}>
            Round {roundNum} of {totalRounds}
          </div>
        </div>
      )}
    </div>
  );
}
