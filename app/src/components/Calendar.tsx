import { useMemo, useState } from "react";
import type { Dataset } from "../data/types";
import { buildArtistColorMap } from "../lib/colors";
import { formatMonthLong, formatMonthShort } from "../lib/monthFormat";
import {
  countByPerson,
  groupByAlbum,
  indexByPeriod,
  releasedSongs,
  songsOfPeople,
  type ReleasedAlbum,
  type ReleasedSong,
} from "../lib/releaseCalendar";
import { formatReleaseDate } from "../lib/releaseEra";
import { usePersistedState } from "../lib/usePersistedState";
import { AlbumArt } from "./AlbumArt";
import { ModeSwitch } from "./ModeSwitch";
import { PlayButton } from "./PlayButton";
import styles from "./Calendar.module.css";

type Mode = "days" | "months" | "years";

const MODES: Array<{ value: Mode; label: string }> = [
  { value: "days", label: "Days" },
  { value: "months", label: "Months" },
  { value: "years", label: "Years" },
];
const ALBUM_PAGE_SIZE = 20;
const NO_SONGS: ReleasedSong[] = [];

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function albumArtists(album: ReleasedAlbum): string {
  return album.artists.join(", ") || "Various artists";
}

/** Whether the title has the artist's name as a whole ("feat. Ka", not "Karma"). */
function titleNames(title: string, artist: string): boolean {
  const name = artist.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${name}(?![\\p{L}\\p{N}])`, "iu").test(title);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** "2016-05" moved by `delta` months. */
function shiftMonth(month: string, delta: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** "2016" -> "2016", "2016-05" -> "May 2016", "2016-05-06" -> "May 6, 2016". */
function periodLabel(period: string): string {
  return period.length === 7 ? formatMonthLong(period) : (formatReleaseDate(period) ?? period);
}

function monthName(monthNum: number, style: "long" | "short" = "long"): string {
  return new Date(2024, monthNum - 1, 1).toLocaleDateString(undefined, { month: style });
}

/** Monday first. 2024-01-01 was a Monday. */
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Date(2024, 0, i + 1).toLocaleDateString(undefined, { weekday: "short" })
);

interface PeriodCellProps {
  period: string;
  label: string;
  songs: ReleasedSong[];
  people: string[];
  colors: Map<string, string>;
  selected: boolean;
  onSelect: (period: string) => void;
}

/** A day, month or year: what came out, and whose songs they were. */
function PeriodCell({ period, label, songs, people, colors, selected, onSelect }: PeriodCellProps) {
  const albums = useMemo(() => groupByAlbum(songs), [songs]);
  if (songs.length === 0) {
    return (
      <div className={styles.cell} data-empty="true">
        <span className={styles.cellLabel}>{label}</span>
      </div>
    );
  }
  const counts = countByPerson(songs, people);
  const top = albums[0];
  const summary = counts.map((c) => `${c.person} ${c.count}`).join(", ");
  return (
    <button
      type="button"
      className={styles.cell}
      aria-pressed={selected}
      aria-label={`${periodLabel(period)}: ${plural(songs.length, "song")} (${summary})`}
      title={summary}
      onClick={() => onSelect(period)}
    >
      <span className={styles.cellHead}>
        <span className={styles.cellLabel}>{label}</span>
        <span className={styles.cellCount}>{songs.length}</span>
      </span>
      <span className={styles.cellAlbum}>
        <AlbumArt spotifyId={top.spotifyId} alt="" className={styles.cellArt} />
        <span className={styles.cellText}>
          <span className={styles.cellAlbumName}>{top.album || top.songs[0].track.title}</span>
          <span className={styles.cellMore}>
            {albums.length > 1 ? `+${plural(albums.length - 1, "album")}` : albumArtists(top)}
          </span>
        </span>
      </span>
      <span className={styles.strip}>
        {counts.map((c) => (
          <span key={c.person} style={{ flexGrow: c.count, background: colors.get(c.person) }} />
        ))}
      </span>
    </button>
  );
}

interface AlbumBlockProps {
  album: ReleasedAlbum;
  showDate: boolean;
  people: string[];
  colors: Map<string, string>;
}

function AlbumBlock({ album, showDate, people, colors }: AlbumBlockProps) {
  return (
    <li className={styles.album}>
      <AlbumArt spotifyId={album.spotifyId} alt="" className={styles.albumArt} />
      <div className={styles.albumBody}>
        <h4 className={styles.albumName}>{album.album || "Unknown album"}</h4>
        <p className={styles.albumMeta}>
          {albumArtists(album)}
          {showDate && ` · ${formatReleaseDate(album.date)}`}
        </p>
        <ul className={styles.songs}>
          {album.songs.map((song) => {
            // Titles usually name the featured artists already.
            const others = song.track.creditedArtists.filter(
              (a) => !album.artists.includes(a) && !titleNames(song.track.title, a)
            );
            return (
              <li key={song.key} className={styles.song}>
                <PlayButton song={song.track} className={styles.playButton} />
                <span className={styles.songTitle}>
                  {song.track.title}
                  {others.length > 0 && <span className={styles.songArtists}> {others.join(", ")}</span>}
                  {song.date !== album.date && (
                    <span className={styles.songArtists}> ({formatReleaseDate(song.date)})</span>
                  )}
                </span>
                <span className={`${styles.picks} ${styles.songPicks}`}>
                  {people.map((person) => {
                    const picks = song.picks.filter((p) => p.person === person);
                    if (picks.length === 0) return null;
                    return (
                      <span key={person} className={styles.pick}>
                        <span className={styles.dot} style={{ background: colors.get(person) }} />
                        <span className={styles.pickPerson}>{person}</span>
                        {picks.map((p) => `#${p.rank} in ${formatMonthShort(p.month)}`).join(", ")}
                      </span>
                    );
                  })}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
}

interface PeriodDetailsProps {
  period: string;
  songs: ReleasedSong[];
  people: string[];
  colors: Map<string, string>;
  /** Opens the period one level deeper (a year's months, a month's days). */
  drill?: { label: string; onClick: () => void };
}

/** Every album and song of the chosen period. Keyed by period, so paging starts over. */
function PeriodDetails({ period, songs, people, colors, drill }: PeriodDetailsProps) {
  const [limit, setLimit] = useState(ALBUM_PAGE_SIZE);
  const albums = useMemo(() => groupByAlbum(songs), [songs]);
  return (
    <section className={styles.details} aria-label={periodLabel(period)}>
      <div className={styles.detailsHead}>
        <div>
          <h3 className={styles.detailsTitle}>{periodLabel(period)}</h3>
          <p className={styles.detailsSub}>
            {plural(songs.length, "song")} from {plural(albums.length, "album")}
          </p>
        </div>
        {drill && songs.length > 0 && (
          <button type="button" className={styles.button} onClick={drill.onClick}>
            {drill.label}
          </button>
        )}
      </div>
      <p className={styles.picks}>
        {countByPerson(songs, people).map((c) => (
          <span key={c.person} className={styles.pick}>
            <span className={styles.dot} style={{ background: colors.get(c.person) }} />
            <span className={styles.pickPerson}>{c.person}</span>
            {plural(c.count, "song")}
          </span>
        ))}
      </p>
      <ul className={styles.albums}>
        {albums.slice(0, limit).map((album) => (
          <AlbumBlock
            key={album.key}
            album={album}
            showDate={period.length < 10}
            people={people}
            colors={colors}
          />
        ))}
      </ul>
      {albums.length > limit && (
        <button
          type="button"
          className={`${styles.button} ${styles.showMore}`}
          onClick={() => setLimit((n) => n + ALBUM_PAGE_SIZE)}
        >
          Show more ({albums.length - limit} left)
        </button>
      )}
    </section>
  );
}

interface CalendarProps {
  dataset: Dataset;
}

/**
 * Songs from the top 25s, laid out by the date they came out (not the month
 * they were picked). Spans everyone, like Shared and Compare; the person
 * buttons choose whose songs count.
 */
export function Calendar({ dataset }: CalendarProps) {
  const { people } = dataset;
  const colors = useMemo(() => buildArtistColorMap(people), [people]);
  const all = useMemo(() => releasedSongs(dataset), [dataset]);

  // Every year from the newest to the oldest anyone has a song from, including
  // years without songs. Hidden people count, so the range doesn't move when
  // one is switched off.
  const years = useMemo(() => {
    const withSongs = all.songs.map((s) => Number(s.date.slice(0, 4)));
    const newest = Math.max(...withSongs);
    return Array.from({ length: newest - Math.min(...withSongs) + 1 }, (_, i) => String(newest - i));
  }, [all]);
  const newestMonth = useMemo(
    () => all.songs.reduce((max, s) => (s.date.length > 4 && s.date > max ? s.date : max), "").slice(0, 7),
    [all]
  );
  const firstYear = years[years.length - 1];
  const lastYear = years[0];

  const [mode, setMode] = usePersistedState<Mode>("top25tracker:calendarMode", "days");
  const [hidden, setHidden] = usePersistedState<string[]>("top25tracker:calendarHidden", []);
  // Empty until a month is chosen, so the calendar keeps opening on the newest one.
  const [storedMonth, setStoredMonth] = usePersistedState("top25tracker:calendarMonth", "");
  const [clicked, setClicked] = useState<string | null>(null);

  // A stored value can be from an older build or dataset.
  const activeMode = MODES.some((m) => m.value === mode) ? mode : "days";
  const month =
    /^\d{4}-(0[1-9]|1[0-2])$/.test(storedMonth) &&
    storedMonth.slice(0, 4) >= firstYear &&
    storedMonth.slice(0, 4) <= lastYear
      ? storedMonth
      : newestMonth;
  const year = month.slice(0, 4);

  const shown = useMemo(() => new Set(people.filter((p) => !hidden.includes(p))), [people, hidden]);
  const index = useMemo(() => indexByPeriod(songsOfPeople(all.songs, shown)), [all, shown]);
  const undated = useMemo(() => songsOfPeople(all.undated, shown).length, [all, shown]);
  const songsIn = (period: string) => index.get(period) ?? NO_SONGS;

  // Switching a person off can leave the clicked cell without songs.
  const selected = clicked && index.has(clicked) ? clicked : null;
  // With nothing clicked, the list below covers the whole calendar page.
  const pagePeriod = activeMode === "days" ? month : activeMode === "months" ? year : null;
  const period = selected ?? pagePeriod;
  const periodSongs = period ? songsIn(period) : NO_SONGS;

  function goTo(nextMode: Mode, nextMonth: string) {
    setMode(nextMode);
    setStoredMonth(nextMonth === newestMonth ? "" : nextMonth);
    setClicked(null);
  }
  /** Switches view, staying at whatever is selected. */
  function switchMode(nextMode: Mode) {
    if (!selected) goTo(nextMode, month);
    else goTo(nextMode, selected.length === 4 ? `${selected}-01` : selected.slice(0, 7));
  }
  function toggleSelected(next: string) {
    setClicked(selected === next ? null : next);
  }
  function togglePerson(person: string) {
    setHidden(hidden.includes(person) ? hidden.filter((p) => p !== person) : [...hidden, person]);
  }

  const step = activeMode === "days" ? 1 : 12;
  const previous = shiftMonth(month, -step);
  const next = shiftMonth(month, step);
  const unit = activeMode === "days" ? "month" : "year";

  const cellProps = (p: string, label: string) => ({
    period: p,
    label,
    songs: songsIn(p),
    people,
    colors,
    selected: selected === p,
    onSelect: toggleSelected,
  });

  const daysInMonth = new Date(Number(year), Number(month.slice(5)), 0).getDate();
  const leadingBlanks = (new Date(Number(year), Number(month.slice(5)) - 1, 1).getDay() + 6) % 7;

  // Songs on this page that Spotify doesn't date exactly enough for a cell.
  const inexact =
    pagePeriod === null || selected
      ? 0
      : songsIn(pagePeriod).filter((s) => s.date.length === pagePeriod.length).length;

  const drill =
    period?.length === 4 && activeMode === "years"
      ? { label: "See its months", onClick: () => goTo("months", `${period}-01`) }
      : period?.length === 7 && activeMode === "months"
        ? { label: "See its days", onClick: () => goTo("days", period) }
        : undefined;

  return (
    <div className={styles.wrap}>
      <div className={styles.headRow}>
        <div>
          <h2 className={styles.heading}>Release calendar</h2>
          <p className={styles.sub}>Songs from our top 25s, on the date they came out</p>
        </div>
        <ModeSwitch
          value={activeMode}
          options={MODES}
          onChange={switchMode}
          aria-label="Calendar view"
        />
      </div>

      <div className={styles.toolbar}>
        <div className={styles.people} role="group" aria-label="Whose songs to show">
          {people.map((person) => (
            <button
              key={person}
              type="button"
              className={styles.personButton}
              aria-pressed={shown.has(person)}
              onClick={() => togglePerson(person)}
            >
              <span className={styles.dot} style={{ background: colors.get(person) }} />
              {person}
            </button>
          ))}
        </div>

        {activeMode !== "years" && (
          <div className={styles.nav}>
            <button
              type="button"
              className={styles.navButton}
              aria-label={`Previous ${unit}`}
              disabled={previous.slice(0, 4) < firstYear}
              onClick={() => goTo(activeMode, previous)}
            >
              ‹
            </button>
            {activeMode === "days" && (
              <select
                className={styles.select}
                aria-label="Month"
                value={month.slice(5)}
                onChange={(e) => goTo("days", `${year}-${e.target.value}`)}
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={pad(i + 1)}>
                    {monthName(i + 1)}
                  </option>
                ))}
              </select>
            )}
            <select
              className={styles.select}
              aria-label="Year"
              value={year}
              onChange={(e) => goTo(activeMode, `${e.target.value}-${month.slice(5)}`)}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <button
              type="button"
              className={styles.navButton}
              aria-label={`Next ${unit}`}
              disabled={next.slice(0, 4) > lastYear}
              onClick={() => goTo(activeMode, next)}
            >
              ›
            </button>
          </div>
        )}
      </div>

      {activeMode === "days" && (
        <div className={styles.days}>
          {WEEKDAYS.map((day) => (
            <span key={day} className={styles.weekday}>
              {day}
            </span>
          ))}
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = `${month}-${pad(i + 1)}`;
            return <PeriodCell key={day} {...cellProps(day, String(i + 1))} />;
          })}
        </div>
      )}
      {activeMode === "months" && (
        <div className={styles.months}>
          {Array.from({ length: 12 }, (_, i) => {
            const m = `${year}-${pad(i + 1)}`;
            return <PeriodCell key={m} {...cellProps(m, monthName(i + 1))} />;
          })}
        </div>
      )}
      {activeMode === "years" && (
        <div className={styles.years}>
          {years.map((y) => (
            <PeriodCell key={y} {...cellProps(y, y)} />
          ))}
        </div>
      )}

      {inexact > 0 && (
        <p className={styles.note}>
          {plural(inexact, "song")} from {periodLabel(pagePeriod!)}{" "}
          {inexact === 1 ? "has" : "have"} no exact {activeMode === "days" ? "day" : "month"}, so{" "}
          {inexact === 1 ? "it's" : "they're"} only in the list below.
        </p>
      )}
      {undated > 0 && activeMode === "years" && (
        <p className={styles.note}>
          {plural(undated, "song")} {undated === 1 ? "has" : "have"} no release date, so{" "}
          {undated === 1 ? "it isn't" : "they aren't"} on the calendar.
        </p>
      )}

      {shown.size === 0 ? (
        <p className={styles.empty}>Turn on at least one person to see songs.</p>
      ) : period === null ? (
        <p className={styles.empty}>Click a year to see its songs.</p>
      ) : periodSongs.length === 0 ? (
        <p className={styles.empty}>No songs from {periodLabel(period)}.</p>
      ) : (
        <PeriodDetails
          key={period}
          period={period}
          songs={periodSongs}
          people={people}
          colors={colors}
          drill={drill}
        />
      )}
    </div>
  );
}
