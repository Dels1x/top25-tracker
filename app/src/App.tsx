import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import rawData from "./data/data.json";
import type { Dataset } from "./data/types";
import { Layout } from "./components/Layout";
import { PlayerNotice } from "./components/PlayerNotice";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToggleCheckbox } from "./components/ToggleCheckbox";
import { ViewLoading } from "./components/ViewLoading";
import { usePersistedState } from "./lib/usePersistedState";
import { wrappedRoute } from "./lib/wrappedRoute";
import type { StatsOptions } from "./lib/stats";

const dataset = rawData as Dataset;

// Each view (and Wrapped) is its own chunk, so the first page doesn't wait
// for chart/animation code it isn't showing.
const Leaderboard = lazy(() =>
  import("./components/Leaderboard").then((m) => ({ default: m.Leaderboard }))
);
const AllSongs = lazy(() => import("./components/AllSongs").then((m) => ({ default: m.AllSongs })));
const Timeline = lazy(() => import("./components/Timeline").then((m) => ({ default: m.Timeline })));
const Replay = lazy(() => import("./components/Replay").then((m) => ({ default: m.Replay })));
const Shared = lazy(() => import("./components/Shared").then((m) => ({ default: m.Shared })));
const Compare = lazy(() => import("./components/Compare").then((m) => ({ default: m.Compare })));
const Calendar = lazy(() => import("./components/Calendar").then((m) => ({ default: m.Calendar })));
const Top25Fight = lazy(() =>
  import("./components/Top25Fight").then((m) => ({ default: m.Top25Fight }))
);
const GuessTheSong = lazy(() =>
  import("./components/GuessTheSong").then((m) => ({ default: m.GuessTheSong }))
);
const Wrapped = lazy(() => import("./components/Wrapped").then((m) => ({ default: m.Wrapped })));

function useLocationHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

// "genres"/"genreTimeline" used to be their own views (GenreLeaderboard/
// GenreTimeline) - merged into Leaderboard/Timeline's own Artists/Genres
// mode switch instead (same idea as Compare's switch), since the two were
// nearly identical in shape. GENRE_VIEWS (which used to hide the
// artist-identity toggles for those two view ids) is gone along with them -
// Leaderboard/Timeline now always show the 3 identity toggles even in genre
// mode, matching Compare's own precedent of leaving them visible as
// harmless no-ops there rather than hiding them per-mode.
type View =
  | "leaderboard"
  | "allSongs"
  | "timeline"
  | "replay"
  | "shared"
  | "compare"
  | "calendar"
  | "fight"
  | "guess";
const VALID_VIEWS: View[] = [
  "leaderboard",
  "allSongs",
  "timeline",
  "replay",
  "shared",
  "compare",
  "calendar",
  "fight",
  "guess",
];
// Replay always shows creditedArtists, never scoringArtists, so the
// identity toggles (and the dedup toggle) have nothing to affect there.
// Shared DOES use scoringArtists (via sharedSongs) so it keeps the toggles.
// Fight/Guess don't use scoringArtists either - they play raw, individual
// tracks (head-to-head or as multiple-choice quiz rounds), not an
// aggregated/attributed stat, so the toggles have nothing to affect there.
// Calendar lists each song once with every time it was picked.
const NO_TOGGLES_VIEWS: View[] = ["replay", "calendar", "fight", "guess"];
// Replay shows genres, so it still gets the song genres toggle.
const NO_SONG_GENRES_TOGGLE_VIEWS: View[] = ["calendar", "fight", "guess"];

function App() {
  const wrapped = wrappedRoute(useLocationHash());

  const [person, setPerson] = usePersistedState("top25tracker:person", dataset.people[0]);
  const [view, setView] = usePersistedState<View>("top25tracker:view", "leaderboard");
  const [includeDuplicates, setIncludeDuplicates] = usePersistedState(
    "top25tracker:includeDuplicates",
    false
  );
  const [showLinkedArtists, setShowLinkedArtists] = usePersistedState(
    "top25tracker:showLinkedArtists",
    true
  );
  const [showBandMembers, setShowBandMembers] = usePersistedState(
    "top25tracker:showBandMembers",
    false
  );
  const [showProducers, setShowProducers] = usePersistedState(
    "top25tracker:showProducers",
    false
  );
  const [showDuos, setShowDuos] = usePersistedState("top25tracker:showDuos", false);
  const [useSongGenres, setUseSongGenres] = usePersistedState("top25tracker:useSongGenres", true);

  // A stored person/view can go stale (a friend's folder renamed, or an old
  // build used a different View id) - fall back rather than render garbage.
  const activePerson = dataset.people.includes(person) ? person : dataset.people[0];
  const activeView = VALID_VIEWS.includes(view) ? view : "leaderboard";

  // Memoized so views can use it as an effect/memo dependency.
  const scoringOptions = useMemo<StatsOptions>(
    () => ({
      includeDuplicates,
      showLinkedArtists,
      showBandMembers,
      showProducers,
      showDuos,
      useSongGenres,
    }),
    [includeDuplicates, showLinkedArtists, showBandMembers, showProducers, showDuos, useSongGenres]
  );

  if (wrapped.active) {
    return (
      <ErrorBoundary resetKey={`wrapped:${wrapped.person ?? ""}`}>
        <Suspense fallback={null}>
          <Wrapped dataset={dataset} person={wrapped.person} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <Layout
      people={dataset.people}
      activePerson={activePerson}
      onPersonChange={setPerson}
      view={activeView}
      onViewChange={setView}
    >
      {!NO_SONG_GENRES_TOGGLE_VIEWS.includes(activeView) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginBottom: 16 }}>
          {/* First in the row, so its hint always has room to the right. */}
          <ToggleCheckbox
            checked={useSongGenres}
            onChange={setUseSongGenres}
            label="Song-specific genres"
            hint="On: songs that have their own genres use those, so two songs by one artist can differ. Off: every song just gets its artist's genres."
          />
          {!NO_TOGGLES_VIEWS.includes(activeView) && (
            <>
              <ToggleCheckbox
                checked={includeDuplicates}
                onChange={setIncludeDuplicates}
                label="Count repeat songs every time they appear"
              />
              {/* Artist-identity options are inert once Leaderboard/Timeline/
                  Compare switch into genre mode internally - harmless no-ops
                  there rather than something App.tsx needs to hide per-view. */}
              <ToggleCheckbox
                checked={showLinkedArtists}
                onChange={setShowLinkedArtists}
                label="Show linked artists"
              />
              <ToggleCheckbox
                checked={showBandMembers}
                onChange={setShowBandMembers}
                label="Show band members"
              />
              <ToggleCheckbox
                checked={showProducers}
                onChange={setShowProducers}
                label="Show producers"
              />
              <ToggleCheckbox checked={showDuos} onChange={setShowDuos} label="Show duos" />
            </>
          )}
        </div>
      )}

      <ErrorBoundary resetKey={`${activeView}:${activePerson}`}>
        <Suspense fallback={<ViewLoading />}>
          {activeView === "leaderboard" && (
            <Leaderboard dataset={dataset} person={activePerson} scoringOptions={scoringOptions} />
          )}
          {activeView === "allSongs" && (
            <AllSongs dataset={dataset} person={activePerson} scoringOptions={scoringOptions} />
          )}
          {activeView === "timeline" && (
            <Timeline dataset={dataset} person={activePerson} scoringOptions={scoringOptions} />
          )}
          {activeView === "replay" && (
            <Replay dataset={dataset} person={activePerson} useSongGenres={useSongGenres} />
          )}
          {activeView === "shared" && <Shared dataset={dataset} scoringOptions={scoringOptions} />}
          {activeView === "compare" && <Compare dataset={dataset} scoringOptions={scoringOptions} />}
          {activeView === "calendar" && <Calendar dataset={dataset} />}
          {activeView === "fight" && <Top25Fight dataset={dataset} />}
          {activeView === "guess" && <GuessTheSong dataset={dataset} />}
        </Suspense>
      </ErrorBoundary>
      <PlayerNotice />
    </Layout>
  );
}

export default App;
