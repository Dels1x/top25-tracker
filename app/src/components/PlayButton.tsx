import { playSong, stopSong, useIsPlaying } from "../lib/songPlayer";

interface PlayButtonProps {
  song: { title: string; spotifyId: string | null; durationMs: number | null };
  className: string;
}

/** Plays or stops a song in the viewer's Spotify app. Renders nothing for a song that isn't on Spotify. */
export function PlayButton({ song, className }: PlayButtonProps) {
  const { title, spotifyId, durationMs } = song;
  const playing = useIsPlaying(spotifyId);
  if (!spotifyId) return null;
  const label = playing ? `Stop ${title}` : `Play ${title} on Spotify`;
  return (
    <button
      type="button"
      className={className}
      data-playing={playing}
      aria-label={label}
      title={label}
      onClick={() => (playing ? stopSong() : void playSong({ spotifyId, durationMs }))}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
        <path d={playing ? "M6 6h12v12H6z" : "M8 5v14l11-7z"} />
      </svg>
    </button>
  );
}
