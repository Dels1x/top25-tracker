import { useEffect, useState } from "react";

/**
 * Album-cover thumbnails via Spotify's public oEmbed endpoint (no auth, CORS
 * open) - the CSV export has no image URLs, so this has to be a runtime fetch.
 *
 * One request per track ID per page load, shared by every caller. Found URLs
 * are also kept in localStorage so a returning visitor doesn't refetch every
 * cover; a failed lookup resolves to null for this page load only, so a
 * network blip doesn't hide a cover for good.
 *
 * At most MAX_IN_FLIGHT lookups run at once: Spotify rate-limits bursts (a
 * screen of covers, or Wrapped prefetching ~100), and a rate-limited reply has
 * no CORS header, so the browser reports it as a failed request.
 */
const STORAGE_KEY = "top25tracker:albumArtCache";
const PERSIST_DELAY_MS = 1000;
const MAX_IN_FLIGHT = 4;

const requests = new Map<string, Promise<string | null>>();
const known = new Map<string, string>();
let storageLoaded = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let inFlight = 0;
const waiting: Array<() => void> = [];

/** Runs `task` once fewer than MAX_IN_FLIGHT lookups are running. */
function limited<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<void>((resolve) => {
    if (inFlight < MAX_IN_FLIGHT) resolve();
    else waiting.push(resolve);
  })
    .then(() => {
      inFlight++;
      return task();
    })
    .finally(() => {
      inFlight--;
      waiting.shift()?.();
    });
}

function loadStorage() {
  if (storageLoaded) return;
  storageLoaded = true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    for (const [id, url] of Object.entries(JSON.parse(raw) as Record<string, unknown>)) {
      if (typeof url === "string") known.set(id, url);
    }
  } catch {
    // ignore (private browsing, corrupted value)
  }
}

/** Batches writes, since a list can resolve dozens of covers at once. */
function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(known)));
    } catch {
      // ignore (quota exceeded etc.) - the in-memory cache still works
    }
  }, PERSIST_DELAY_MS);
}

/** The cover URL if it's already known, without fetching. */
function cachedCover(spotifyId: string): string | null {
  loadStorage();
  return known.get(spotifyId) ?? null;
}

export function fetchCover(spotifyId: string): Promise<string | null> {
  const cached = cachedCover(spotifyId);
  if (cached) return Promise.resolve(cached);
  let pending = requests.get(spotifyId);
  if (!pending) {
    const trackUrl = `https://open.spotify.com/track/${spotifyId}`;
    pending = limited(() => fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(trackUrl)}`))
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => (typeof json?.thumbnail_url === "string" ? (json.thumbnail_url as string) : null))
      .catch(() => null)
      .then((url) => {
        if (url) {
          known.set(spotifyId, url);
          schedulePersist();
        }
        return url;
      });
    requests.set(spotifyId, pending);
  }
  return pending;
}

/** The cover URL for a track, or null while loading, on failure, or with no Spotify ID. */
export function useCoverArt(spotifyId: string | null): string | null {
  const [loaded, setLoaded] = useState<{ id: string; url: string | null } | null>(null);
  const cached = spotifyId ? cachedCover(spotifyId) : null;
  useEffect(() => {
    if (!spotifyId || cachedCover(spotifyId)) return;
    let cancelled = false;
    fetchCover(spotifyId).then((url) => {
      if (!cancelled) setLoaded({ id: spotifyId, url });
    });
    return () => {
      cancelled = true;
    };
  }, [spotifyId]);
  if (cached) return cached;
  return loaded && loaded.id === spotifyId ? loaded.url : null;
}
