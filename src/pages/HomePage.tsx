import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useSettings } from "../lib/settings";
import { trendingTmdb, upcomingTmdb } from "../media/tmdb";
import { trendingAnilist } from "../media/anilist";
import { listNights } from "../nights/repo";
import { listWatchlist } from "../watchlist/repo";
import { listFollowed } from "../football/repo";
import { isFinished, teamMatches, type Match } from "../football/footballData";
import { MatchRow } from "../football/MatchList";
import { formatNightDate } from "../nights/format";
import { listHistory, type HistoryEntry } from "../history/repo";
import { episodeLabel, formatTime, resumePath, resumePoint, toResume } from "../history/resume";
import { formatProgress } from "../watchlist/progress";
import { errorKind } from "../lib/http";
import { KIND_LABEL, type MediaItem, type Source } from "../media/types";
import { titlePath } from "../components/MediaCard";
import { Rail, PosterTrack, PosterSkeleton } from "../components/Rail";
import { Icon } from "../components/Icon";
import { KeyMissing, SourceError } from "../components/KeyMissing";

function MediaRail({ title, source, needsKey, query, action }: {
  title: string;
  source: Source;
  needsKey: boolean;
  query: { data?: MediaItem[]; error: unknown; isLoading: boolean; refetch: () => unknown };
  action?: ReactNode;
}) {
  let body: ReactNode;
  if (needsKey) body = <KeyMissing source={source} />;
  else if (query.error) {
    const k = errorKind(query.error);
    body = k === "invalid-key" ? <KeyMissing source={source} invalid /> : <SourceError kind={k} onRetry={() => query.refetch()} />;
  } else if (query.isLoading) body = <PosterSkeleton />;
  else body = <PosterTrack items={query.data ?? []} />;
  return <Rail title={title} action={action}>{body}</Rail>;
}

function Billboard({ item }: { item?: MediaItem }) {
  const navigate = useNavigate();
  if (!item) {
    return (
      <section className="hero hero--empty">
        <div className="hero__body">
          <h1 className="hero__title">Ce soir, on regarde quoi ?</h1>
          <p className="hero__overview">Films, séries, animes et soirées entre amis, au même endroit.</p>
          <div className="hero__actions">
            <button type="button" className="cta cta--primary" onClick={() => navigate("/browse")}>Explorer le catalogue</button>
          </div>
        </div>
      </section>
    );
  }
  const path = titlePath(item);
  return (
    <section className="hero" aria-label="À la une">
      <img className="hero__img" src={item.backdrop} alt="" />
      <div className="hero__body">
        <h1 className="hero__title">{item.title}</h1>
        <div className="hero__meta">
          <span>{KIND_LABEL[item.kind]}</span>
          {item.year && <span>{item.year}</span>}
        </div>
        {item.overview && <p className="hero__overview">{item.overview}</p>}
        <div className="hero__actions">
          <button type="button" className="cta cta--primary" onClick={() => navigate(`${path}?tab=sources`)}>
            <Icon name="play" size={20} /> Regarder
          </button>
          <button type="button" className="cta cta--ghost" onClick={() => navigate(path)}>
            Plus d'infos
          </button>
        </div>
      </div>
    </section>
  );
}

/** What was being watched: each card starts playing where it was left. */
function ResumeRail({ entries }: { entries: HistoryEntry[] }) {
  const entryOf = (i: MediaItem) => entries.find((e) => e.source === i.source && e.kind === i.kind && e.id === i.id)!;
  return (
    <Rail title="Reprendre" action={<Link to="/history" className="rail__more">Tout l'historique</Link>}>
      <PosterTrack
        items={entries}
        pathFor={(i) => resumePath(entryOf(i))}
        metaFor={(i) => {
          const point = resumePoint(entryOf(i))!;
          return [episodeLabel(point.episode), point.position > 0 ? formatTime(point.position) : "épisode suivant"].filter(Boolean).join(" · ");
        }}
        progressFor={(i) => {
          const e = entryOf(i);
          return e.finished ? undefined : e.position / e.duration;
        }}
      />
    </Rail>
  );
}

export function HomePage() {
  const { settings } = useSettings();
  const tmdbKey = settings?.tmdbKey ?? "";
  const footballKey = settings?.footballKey ?? "";

  const nights = useQuery({ queryKey: ["nights"], queryFn: listNights });
  const watching = useQuery({ queryKey: ["watchlist", "watching"], queryFn: () => listWatchlist("watching") });
  const history = useQuery({ queryKey: ["history", "all"], queryFn: listHistory });
  const trending = useQuery({ queryKey: ["trending-tmdb", tmdbKey], enabled: !!tmdbKey, queryFn: () => trendingTmdb(tmdbKey) });
  const upcoming = useQuery({ queryKey: ["upcoming-tmdb", tmdbKey, settings?.region], enabled: !!tmdbKey, queryFn: () => upcomingTmdb(tmdbKey, settings!.region) });
  const anime = useQuery({ queryKey: ["trending-anilist"], queryFn: () => trendingAnilist() });
  const teams = useQuery({ queryKey: ["followed"], queryFn: listFollowed });
  const matchQueries = useQueries({
    queries: (footballKey ? (teams.data ?? []) : []).map((t) => ({
      queryKey: ["matches", t.id, footballKey],
      queryFn: () => teamMatches(t.id, footballKey),
    })),
  });

  const next = (nights.data ?? []).find((n) => new Date(n.startsAt).getTime() >= Date.now() - 4 * 3600_000);
  const nextMatches: Match[] = [
    ...new Map(matchQueries.flatMap((q) => q.data ?? []).filter((m) => !isFinished(m)).map((m) => [m.id, m])).values(),
  ]
    .sort((a, b) => a.utcDate.localeCompare(b.utcDate))
    .slice(0, 5);
  const featured = [...(trending.data ?? []), ...(anime.data ?? [])].find((i) => i.backdrop);
  const resumable = toResume(history.data ?? []).slice(0, 20);
  const watchingItems = watching.data ?? [];

  return (
    <div>
      <Billboard item={featured} />

      {resumable.length > 0 && <ResumeRail entries={resumable} />}

      {next && (
        <Rail title="Prochaine soirée" action={<Link to="/nights" className="rail__more">Toutes les soirées</Link>}>
          <Link to={`/nights/${next.id}`} className="night-strip">
            <span className="night-strip__title">{next.title}</span>
            <span className="night-strip__date">{formatNightDate(next.startsAt)}</span>
          </Link>
        </Rail>
      )}

      {watchingItems.length > 0 && (
        <Rail title="En cours dans ta watchlist">
          <PosterTrack
            items={watchingItems}
            metaFor={(i) => {
              const e = watchingItems.find((w) => w.source === i.source && w.kind === i.kind && w.id === i.id)!;
              return e.kind === "movie" || e.kind === "game" ? undefined : `Épisode ${formatProgress(e.progress, e.total)}`;
            }}
            progressFor={(i) => {
              const e = watchingItems.find((w) => w.source === i.source && w.kind === i.kind && w.id === i.id)!;
              return e.total ? e.progress / e.total : undefined;
            }}
          />
        </Rail>
      )}

      <MediaRail title="Tendances films & séries" source="tmdb" needsKey={!!settings && !tmdbKey} query={trending} />
      <MediaRail title="Sorties de la semaine" source="tmdb" needsKey={!!settings && !tmdbKey} query={upcoming} />
      <MediaRail title="Animes du moment" source="anilist" needsKey={false} query={anime} />

      {footballKey && (teams.data?.length ?? 0) > 0 && (
        <Rail title="Prochains matchs" action={<Link to="/football" className="rail__more">Tout le foot</Link>}>
          <div className="matches">
            {matchQueries.some((q) => q.isLoading)
              ? <div className="skeleton-poster" style={{ aspectRatio: "6 / 1" }} />
              : nextMatches.map((m) => <MatchRow key={m.id} m={m} />)}
          </div>
        </Rail>
      )}

      <p className="fine">Données fournies par TMDB et AniList.</p>
    </div>
  );
}
