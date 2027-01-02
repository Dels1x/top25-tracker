import { useEffect, useRef, useState } from "react";
import {
  hasSpotifySession,
  isLocalhostHost,
  pauseSpotify,
  playOnSpotify,
  spotifyLoginSettled,
  startSpotifyLogin,
  type PlayResult,
} from "./spotify";
import { forgetSong } from "./songPlayer";
import { usePersistedState } from "./usePersistedState";

/** Wait this long on a slide before switching tracks, so tapping through quickly doesn't spam Spotify. */
const PLAY_DELAY_MS = 100;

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
const START_FRACTION = 0.66;

/** Where to start a song of this length: 38% in. */
export function startPositionMs(durationMs: number | null | undefined): number {
  return durationMs ? Math.round(durationMs * START_FRACTION) : 0;
}

interface PlaybackOptions {
  /** localStorage key for the on/off switch. */
  settingKey?: string;
  /** Pause Spotify once there's no track to play, it's switched off, or the component unmounts. */
  pauseWhenDone?: boolean;
}

/**
 * Plays `track` in the viewer's Spotify app whenever it changes, once they've
 * connected, starting `positionMs` into it.
 */
export function useSpotifyPlayback(
  track: string | null,
  positionMs = 0,
  { settingKey = "top25tracker:wrapped:spotifyPlayback", pauseWhenDone = false }: PlaybackOptions = {}
): SpotifyPlayback {
  const [connected, setConnected] = useState(hasSpotifySession);
  const [enabled, setEnabled] = usePersistedState(settingKey, true);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const lastSent = useRef<string | null>(null);
  const active = connected && enabled && track !== null;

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
      forgetSong();
      void playOnSpotify(track, positionMs).then((result) => {
        if (result !== "ok") lastSent.current = null;
        if (result === "signed-out") setConnected(false);
        setProblem(result === "ok" || result === "signed-out" ? null : result);
      });
    }, PLAY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [track, positionMs, connected, enabled, attempt]);

  useEffect(() => {
    if (!pauseWhenDone || !active) return;
    return () => {
      lastSent.current = null;
      void pauseSpotify();
    };
  }, [pauseWhenDone, active]);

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
