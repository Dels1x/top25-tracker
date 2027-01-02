/**
 * The song started from a cover's play button, shared by every list on the
 * main site so only one shows as playing. Plays in the viewer's Spotify app.
 */
import { useSyncExternalStore } from "react";
import { isLocalhostHost, pauseSpotify, playOnSpotify, startSpotifyLogin, type PlayResult } from "./spotify";

export interface PlayableSong {
  spotifyId: string;
  durationMs: number | null;
}

interface PlayerState {
  /** Spotify ID of the song that was started, until it's stopped or should have ended. */
  playing: string | null;
  problem: Exclude<PlayResult, "ok"> | "localhost" | null;
}

let state: PlayerState = { playing: null, problem: null };
let lastSong: PlayableSong | null = null;
let endTimer: number | undefined;
/** Bumped on every play or stop, so a slow reply can't undo a newer click. */
let request = 0;
const listeners = new Set<() => void>();

function setState(next: PlayerState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function playSong(song: PlayableSong) {
  const current = ++request;
  lastSong = song;
  clearTimeout(endTimer);
  setState({ playing: song.spotifyId, problem: null });
  const result = await playOnSpotify(song.spotifyId);
  if (current !== request) return;
  if (result !== "ok") setState({ playing: null, problem: result });
  else if (song.durationMs) endTimer = window.setTimeout(forgetSong, song.durationMs);
}

/** Shows nothing as playing, without touching Spotify, e.g. once something else plays there. */
export function forgetSong() {
  request++;
  clearTimeout(endTimer);
  if (state.playing || state.problem) setState({ playing: null, problem: null });
}

export function stopSong() {
  forgetSong();
  void pauseSpotify();
}

export function retrySong() {
  if (lastSong) void playSong(lastSong);
}

export function connectSpotify() {
  if (isLocalhostHost()) setState({ playing: null, problem: "localhost" });
  // crypto.subtle needs a secure context, e.g. not a plain-http LAN address.
  else startSpotifyLogin().catch(() => setState({ playing: null, problem: "error" }));
}

export function useIsPlaying(spotifyId: string | null): boolean {
  return useSyncExternalStore(subscribe, () => spotifyId !== null && state.playing === spotifyId);
}

export function usePlayerProblem(): PlayerState["problem"] {
  return useSyncExternalStore(subscribe, () => state.problem);
}
