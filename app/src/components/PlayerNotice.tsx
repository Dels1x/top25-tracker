import { connectSpotify, forgetSong, retrySong, usePlayerProblem } from "../lib/songPlayer";
import { PROBLEM_TEXT } from "../lib/spotifyProblems";
import styles from "./PlayerNotice.module.css";

/** Says why a song didn't play, at the bottom of the screen. */
export function PlayerNotice() {
  const problem = usePlayerProblem();
  if (!problem) return null;
  return (
    <div className={styles.notice} role="status">
      <span>
        {problem === "signed-out" ? "Connect Spotify to play songs. It needs Premium." : PROBLEM_TEXT[problem]}
      </span>
      {problem === "signed-out" && (
        <button type="button" className={styles.action} onClick={connectSpotify}>
          Connect Spotify
        </button>
      )}
      {(problem === "no-device" || problem === "error") && (
        <button type="button" className={styles.action} onClick={retrySong}>
          Retry
        </button>
      )}
      <button type="button" className={styles.close} onClick={forgetSong} aria-label="Close">
        ✕
      </button>
    </div>
  );
}
