import type { Problem, SpotifyPlayback } from "../lib/useSpotifyPlayback";
import styles from "./Wrapped.module.css";

const PROBLEM_TEXT: Record<Problem, string> = {
  "no-device": "No open Spotify app found. Open Spotify on any device, then retry.",
  forbidden: "Spotify refused to play. It needs Premium, and your account added to this site's Spotify app.",
  error: "Couldn't reach Spotify.",
  localhost: "Open this page at 127.0.0.1 instead of localhost to connect Spotify.",
};

export function SpotifyButton({ playback }: { playback: SpotifyPlayback }) {
  if (!playback.connected) {
    return (
      <button type="button" className={styles.navButton} onClick={playback.connect}>
        Connect Spotify
      </button>
    );
  }
  return (
    <button type="button" className={styles.navButton} onClick={playback.toggle} aria-pressed={playback.enabled}>
      {playback.enabled ? "Spotify: on" : "Spotify: off"}
    </button>
  );
}

export function SpotifyNotice({ playback }: { playback: SpotifyPlayback }) {
  const { problem } = playback;
  if (!problem) return null;
  const canRetry = problem === "no-device" || problem === "error";
  return (
    <div className={styles.spotifyNotice} role="status">
      {PROBLEM_TEXT[problem]}
      {canRetry && (
        <button type="button" className={styles.linkButton} onClick={playback.retry}>
          Retry
        </button>
      )}
    </div>
  );
}
