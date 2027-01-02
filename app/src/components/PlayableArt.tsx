import { AlbumArt } from "./AlbumArt";
import { PlayButton } from "./PlayButton";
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
  return (
    <div className={styles.wrap}>
      <AlbumArt spotifyId={song.spotifyId} alt={song.album || song.title} className={className} />
      <PlayButton song={song} className={styles.button} />
    </div>
  );
}
