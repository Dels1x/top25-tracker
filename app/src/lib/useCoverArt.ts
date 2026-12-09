import { useEffect, useState } from "react";

/**
 * Album-cover thumbnails via Spotify's public oEmbed endpoint (no auth, CORS
 * open) - the CSV export has no image URLs. One request per track ID, cached
 * for the page's lifetime; a failed lookup resolves to null so callers can
 * show a placeholder instead.
 */
const cache = new Map<string, Promise<string | null>>();

export function fetchCover(spotifyId: string): Promise<string | null> {
  let pending = cache.get(spotifyId);
  if (!pending) {
    const trackUrl = `https://open.spotify.com/track/${spotifyId}`;
    pending = fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(trackUrl)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => (typeof json?.thumbnail_url === "string" ? json.thumbnail_url : null))
      .catch(() => null);
    cache.set(spotifyId, pending);
  }
  return pending;
}

export function useCoverArt(spotifyId: string | null): string | null {
  const [loaded, setLoaded] = useState<{ id: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!spotifyId) return;
    let cancelled = false;
    fetchCover(spotifyId).then((url) => {
      if (!cancelled) setLoaded({ id: spotifyId, url });
    });
    return () => {
      cancelled = true;
    };
  }, [spotifyId]);
  return loaded && loaded.id === spotifyId ? loaded.url : null;
}
