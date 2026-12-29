/**
 * Spotify Web API sign-in (Authorization Code with PKCE, no client secret and
 * no backend) and remote playback: the page tells the viewer's open Spotify
 * app which track to play. Playback needs Spotify Premium, and while the app
 * is on Spotify's Personal tier only accounts added in its dashboard's User
 * Management can sign in.
 */

const CLIENT_ID = "90f776056e44498e8f486bee5c6f041c";
const SCOPES = ["user-modify-playback-state", "user-read-playback-state"];
const SESSION_KEY = "top25tracker:spotifySession";
const LOGIN_KEY = "top25tracker:spotifyLogin";
/** Renew the access token this long before it actually expires. */
const EXPIRY_MARGIN_MS = 60_000;

interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  /** Space-separated scopes Spotify granted. */
  scope: string;
}

/** State kept across the redirect to Spotify and back. */
interface PendingLogin {
  verifier: string;
  state: string;
  /** Hash to restore after the redirect, e.g. "#/wrapped/delsix". */
  returnHash: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
}

interface Device {
  id: string | null;
  is_active: boolean;
  is_restricted: boolean;
}

/** Spotify rejects "localhost" redirect URIs; only the loopback IP is allowed. */
export function isLocalhostHost(): boolean {
  return window.location.hostname === "localhost";
}

function redirectUri(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href;
}

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const session = raw ? (JSON.parse(raw) as Session) : null;
    // A session from before a scope was added can't do everything; treat it as signed out.
    const granted = new Set(session?.scope?.split(" "));
    return session && SCOPES.every((s) => granted.has(s)) ? session : null;
  } catch {
    return null;
  }
}

function writeSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage full or blocked: the session just won't survive a reload.
  }
}

export function hasSpotifySession(): boolean {
  return readSession() !== null;
}

export function signOutOfSpotify() {
  writeSession(null);
}

function randomString(length: number): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Sends the browser to Spotify's consent page; it comes back to this site's root. */
export async function startSpotifyLogin() {
  const pending: PendingLogin = {
    verifier: randomString(64),
    state: randomString(16),
    returnHash: window.location.hash,
  };
  sessionStorage.setItem(LOGIN_KEY, JSON.stringify(pending));
  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    scope: SCOPES.join(" "),
    redirect_uri: redirectUri(),
    state: pending.state,
    code_challenge_method: "S256",
    code_challenge: await codeChallenge(pending.verifier),
  });
  window.location.assign(`https://accounts.spotify.com/authorize?${params}`);
}

async function requestToken(body: Record<string, string>, previousScope = ""): Promise<Session | null> {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as TokenResponse;
  return {
    accessToken: json.access_token,
    // A refresh response may omit the refresh token, meaning the old one stays valid.
    refreshToken: json.refresh_token ?? body.refresh_token ?? "",
    expiresAt: Date.now() + json.expires_in * 1000,
    scope: json.scope ?? previousScope,
  };
}

let loginCompletion: Promise<boolean> | null = null;

/**
 * Finishes a sign-in if the page was just opened by Spotify's redirect: strips
 * the `?code=` from the URL, restores the hash the viewer left from, and swaps
 * the code for tokens in the background. Call once before the app renders.
 */
export function handleSpotifyRedirect() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const state = params.get("state");
  if (!state || (!code && !params.has("error"))) return;

  let pending: PendingLogin | null = null;
  try {
    pending = JSON.parse(sessionStorage.getItem(LOGIN_KEY) ?? "null") as PendingLogin | null;
  } catch {
    pending = null;
  }
  sessionStorage.removeItem(LOGIN_KEY);
  window.history.replaceState(null, "", window.location.pathname + (pending?.returnHash ?? ""));

  if (!code || !pending || pending.state !== state) return;
  loginCompletion = requestToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(),
    code_verifier: pending.verifier,
  })
    .then((session) => {
      writeSession(session);
      return session !== null;
    })
    .catch(() => false);
}

/** Resolves once a sign-in started by the redirect has finished (or right away). */
export function spotifyLoginSettled(): Promise<boolean> {
  return loginCompletion ?? Promise.resolve(hasSpotifySession());
}

/** Resolves to the new session, null if Spotify refused the refresh, or undefined if it couldn't be reached. */
let refreshing: Promise<Session | null | undefined> | null = null;

/** A valid access token, null when signed out, or undefined when Spotify couldn't be reached. */
async function accessToken(): Promise<string | null | undefined> {
  await spotifyLoginSettled();
  const session = readSession();
  if (!session) return null;
  if (session.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return session.accessToken;
  refreshing ??= requestToken({ grant_type: "refresh_token", refresh_token: session.refreshToken }, session.scope)
    .catch(() => undefined)
    .finally(() => {
      refreshing = null;
    });
  const renewed = await refreshing;
  // A network failure keeps the old session so the next attempt can refresh again.
  if (renewed === undefined) return undefined;
  writeSession(renewed);
  return renewed?.accessToken ?? null;
}

export type PlayResult = "ok" | "signed-out" | "no-device" | "forbidden" | "error";

/**
 * The device to play on: the active one, else any open Spotify app that accepts
 * remote commands. An app that's open but hasn't played anything recently is
 * listed but not active, and play requests without a device ID don't reach it.
 */
async function pickDevice(token: string): Promise<string | null> {
  const res = await fetch("https://api.spotify.com/v1/me/player/devices", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const { devices } = (await res.json()) as { devices: Device[] };
  const usable = devices.filter((d) => d.id && !d.is_restricted);
  return (usable.find((d) => d.is_active) ?? usable[0])?.id ?? null;
}

/** Gives the app time to load the new track before seeking it. */
const SEEK_DELAY_MS = 50;
/** Bumped on every play request, so a late seek never moves a newer song. */
let playGeneration = 0;

/**
 * Seeks the just-started track. The Spotify app ignored `position_ms` on the
 * play request in practice (owner's report), so playback starts at 0 and this
 * moves it. Best effort: a failure only leaves the song playing from the start.
 */
async function seekAfterLoad(token: string, deviceId: string, positionMs: number, generation: number) {
  await new Promise((resolve) => setTimeout(resolve, SEEK_DELAY_MS));
  if (generation !== playGeneration) return;
  const params = new URLSearchParams({ position_ms: String(positionMs), device_id: deviceId });
  try {
    await fetch(`https://api.spotify.com/v1/me/player/seek?${params}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Network hiccup: the song keeps playing from the start.
  }
}

/** Asks the viewer's Spotify app to play this track, starting `positionMs` in. */
export async function playOnSpotify(spotifyId: string, positionMs = 0): Promise<PlayResult> {
  const token = await accessToken();
  if (token === undefined) return "error";
  if (!token) return "signed-out";
  const generation = ++playGeneration;
  try {
    const deviceId = await pickDevice(token);
    // Paused or moved on to another song in the meantime.
    if (generation !== playGeneration) return "ok";
    if (!deviceId) return "no-device";
    const res = await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ uris: [`spotify:track:${spotifyId}`], position_ms: positionMs }),
    });
    if (res.ok) {
      if (positionMs > 0) void seekAfterLoad(token, deviceId, positionMs, generation);
      return "ok";
    }
    if (res.status === 401) {
      writeSession(null);
      return "signed-out";
    }
    if (res.status === 404) return "no-device";
    if (res.status === 403) return "forbidden";
    return "error";
  } catch {
    return "error";
  }
}

/** Pauses the viewer's Spotify app. Best effort: a failure only leaves the song playing. */
export async function pauseSpotify() {
  playGeneration++;
  const token = await accessToken();
  if (!token) return;
  try {
    await fetch("https://api.spotify.com/v1/me/player/pause", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Network hiccup: the song keeps playing.
  }
}
