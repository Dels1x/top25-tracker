/**
 * The auto-generated "Top 100 songs of the year" in Wrapped.
 *
 * Input: the person ranks their own monthly top-25 lists for the year, best
 * to worst (one ordering of ~12 lists, not a reorder of every song). Each
 * song's score combines how good its month was with where it placed inside
 * that month:
 *
 *   score = monthWeight(month's place) * rankPoints(song's rank in that month)
 *
 * monthWeight runs linearly from 1 (best month) down to MONTH_WEIGHT_FLOOR
 * (worst month). rankPoints is the same front-loaded curve the Leaderboard's
 * "Weight by placement" uses (#1 = 100, #5 = 50, #25 ~ 10), so a month's #1
 * stays well ahead of its #10 even in a weaker month: with a floor of 0.5,
 * the worst month's #1 ties the best month's #5.
 *
 * A song picked in more than one month keeps its single best score.
 */
import type { Dataset } from "../data/types";
import { rankPoints, trackKey } from "./stats";
import { WRAPPED_YEAR } from "./wrappedRoute";
import { songRef, type SongRef } from "./wrappedStats";

export const MONTH_WEIGHT_FLOOR = 0.5;
export const TOP_SIZE = 100;
const PREVIEW_SONGS = 5;

export interface MonthListSummary {
  month: string;
  /** The month's first few songs, best first, for the ranking screen. */
  top: SongRef[];
  /** Every song in the month's list, best first. */
  songs: SongRef[];
  size: number;
}

export interface Top100Entry extends SongRef {
  score: number;
  /** 1-based place of this song's month in the person's ranking. */
  monthPlace: number;
}

function isWrappedYear(month: string): boolean {
  return month.startsWith(`${WRAPPED_YEAR}-`);
}

/** This person's monthly lists for the Wrapped year, in calendar order. */
export function yearMonthLists(dataset: Dataset, person: string): MonthListSummary[] {
  return dataset.lists
    .filter((l) => l.person === person && isWrappedYear(l.month))
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((l) => {
      const songs = [...l.tracks].sort((a, b) => a.rank - b.rank).map((t) => songRef(t, l.month));
      return { month: l.month, top: songs.slice(0, PREVIEW_SONGS), songs, size: l.tracks.length };
    });
}

/**
 * Reconciles a saved ranking with the months that exist now. Months that
 * disappeared are dropped; months added since (e.g. December's list landing
 * after the ranking was saved) go to the end, and `complete` turns false so
 * the UI can ask for a re-rank.
 */
export function resolveMonthRanking(
  saved: string[] | null,
  months: string[]
): { order: string[]; complete: boolean } {
  if (!saved) return { order: [...months], complete: false };
  const existing = new Set(months);
  const kept = saved.filter((m, i) => existing.has(m) && saved.indexOf(m) === i);
  const keptSet = new Set(kept);
  const added = months.filter((m) => !keptSet.has(m));
  return { order: [...kept, ...added], complete: added.length === 0 };
}

export function monthWeight(place: number, monthCount: number): number {
  if (monthCount <= 1) return 1;
  return 1 - (1 - MONTH_WEIGHT_FLOOR) * ((place - 1) / (monthCount - 1));
}

/** `monthOrder` is best first. Months missing from it are ignored. */
export function buildTop100(dataset: Dataset, person: string, monthOrder: string[]): Top100Entry[] {
  const placeByMonth = new Map(monthOrder.map((m, i) => [m, i + 1]));
  const best = new Map<string, Top100Entry>();
  for (const list of dataset.lists) {
    if (list.person !== person) continue;
    const place = placeByMonth.get(list.month);
    if (place === undefined) continue;
    const weight = monthWeight(place, monthOrder.length);
    for (const track of list.tracks) {
      const score = weight * rankPoints(track.rank);
      const key = trackKey(track);
      const current = best.get(key);
      if (!current || score > current.score) {
        best.set(key, { ...songRef(track, list.month), score, monthPlace: place });
      }
    }
  }
  return Array.from(best.values())
    .sort((a, b) => b.score - a.score || a.rank - b.rank || a.monthPlace - b.monthPlace || a.title.localeCompare(b.title))
    .slice(0, TOP_SIZE);
}
