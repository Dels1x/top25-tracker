import { playSong, stopSong, useIsPlaying } from "../lib/songPlayer";
import { AlbumArt } from "./AlbumArt";
import styles from "./PlayableArt.module.css";

interface PlayableArtProps {
  song: { title: string; album: string; spotifyId: string | null; durationMs: number | null };
  className: string;
}

/**
 * A song's cover with a play/stop button over it. The button shows when the
 * row (the cover's parent) is hovered, and always on touch screens.
 */
export function PlayableArt({ song, className }: PlayableArtProps) {
  const { title, album, spotifyId, durationMs } = song;
  const playing = useIsPlaying(spotifyId);
  const label = playing ? `Stop ${title}` : `Play ${title} on Spotify`;
  return (
    <div className={styles.wrap}>
      <AlbumArt spotifyId={spotifyId} alt={album || title} className={className} />
      {spotifyId && (
        <button
          type="button"
          className={styles.button}
          data-playing={playing}
          aria-label={label}
          title={label}
          onClick={() => (playing ? stopSong() : void playSong({ spotifyId, durationMs }))}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
            <path d={playing ? "M6 6h12v12H6z" : "M8 5v14l11-7z"} />
          </svg>
        </button>
      )}
    </div>
  );
}
