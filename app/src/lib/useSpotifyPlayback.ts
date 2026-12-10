import { useEffect, useRef, useState } from "react";
import {
  hasSpotifySession,
  isLocalhostHost,
  playOnSpotify,
  spotifyLoginSettled,
  startSpotifyLogin,
  type PlayResult,
} from "./spotify";
import { usePersistedState } from "./usePersistedState";

/** Wait this long on a slide before switching tracks, so tapping through quickly doesn't spam Spotify. */
const PLAY_DELAY_MS = 350;

export type Problem = Exclude<PlayResult, "ok" | "signed-out"> | "localhost";

export interface SpotifyPlayback {
  connected: boolean;
  enabled: boolean;
  problem: Problem | null;
  connect: () => void;
  toggle: () => void;
  retry: () => void;
}

/** Share of a song to skip so it doesn't start on the intro. */
const START_FRACTION = 0.3;
const MAX_START_MS = 90_000;

/** Where to start a song of this length: 30% in, but never more than 90 seconds. */
export function startPositionMs(durationMs: number | null | undefined): number {
  return durationMs ? Math.round(Math.min(durationMs * START_FRACTION, MAX_START_MS)) : 0;
}

/**
 * Plays `track` in the viewer's Spotify app whenever it changes, once they've
 * connected, starting `positionMs` into it.
 */
export function useSpotifyPlayback(track: string | null, positionMs = 0): SpotifyPlayback {
  const [connected, setConnected] = useState(hasSpotifySession);
  const [enabled, setEnabled] = usePersistedState("top25tracker:wrapped:spotifyPlayback", true);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    void spotifyLoginSettled().then((ok) => {
      if (live) setConnected(ok);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!connected || !enabled || !track || track === lastSent.current) return;
    const timer = setTimeout(() => {
      lastSent.current = track;
      void playOnSpotify(track, positionMs).then((result) => {
        if (result !== "ok") lastSent.current = null;
        if (result === "signed-out") setConnected(false);
        setProblem(result === "ok" || result === "signed-out" ? null : result);
      });
    }, PLAY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [track, positionMs, connected, enabled, attempt]);

  return {
    connected,
    enabled,
    problem,
    connect: () => {
      if (isLocalhostHost()) setProblem("localhost");
      // crypto.subtle needs a secure context, e.g. not a plain-http LAN address.
      else startSpotifyLogin().catch(() => setProblem("error"));
    },
    toggle: () => {
      lastSent.current = null;
      setProblem(null);
      setEnabled(!enabled);
    },
    retry: () => {
      lastSent.current = null;
      setAttempt((a) => a + 1);
    },
  };
}
