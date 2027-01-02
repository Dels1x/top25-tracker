import { PROBLEM_TEXT } from "../lib/spotifyProblems";
import type { SpotifyPlayback } from "../lib/useSpotifyPlayback";

/** Unstyled so Wrapped and the main site can each pass their own look. */
export function SpotifyButton({ playback, className }: { playback: SpotifyPlayback; className: string }) {
  if (!playback.connected) {
    return (
      <button type="button" className={className} onClick={playback.connect}>
        Connect Spotify
      </button>
    );
  }
  return (
    <button type="button" className={className} onClick={playback.toggle} aria-pressed={playback.enabled}>
      {playback.enabled ? "Spotify: on" : "Spotify: off"}
    </button>
  );
}

export function SpotifyNotice({
  playback,
  className,
  retryClassName,
}: {
  playback: SpotifyPlayback;
  className: string;
  retryClassName: string;
}) {
  const { problem } = playback;
  if (!problem) return null;
  const canRetry = problem === "no-device" || problem === "error";
  return (
    <div className={className} role="status">
      {PROBLEM_TEXT[problem]}
      {canRetry && (
        <button type="button" className={retryClassName} onClick={playback.retry}>
          Retry
        </button>
      )}
    </div>
  );
}
