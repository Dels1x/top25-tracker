import type { Problem } from "./useSpotifyPlayback";

export const PROBLEM_TEXT: Record<Problem, string> = {
  "no-device": "No open Spotify app found. Open Spotify on any device, then retry.",
  forbidden: "Spotify refused to play. It needs Premium, and your account added to this site's Spotify app.",
  error: "Couldn't reach Spotify.",
  localhost: "Open this page at 127.0.0.1 instead of localhost to connect Spotify.",
};
