import type { ReactNode } from "react";
import { Link } from "react-router";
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
import { formatProgress } from "../watchlist/progress";
import { errorKind } from "../lib/http";
import type { MediaItem, Source } from "../media/types";
import { MediaCard } from "../components/MediaCard";
import { KeyMissing, SourceError } from "../components/KeyMissing";

function Block({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section__head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ source, needsKey, query }: { source: Source; needsKey: boolean; query: { data?: MediaItem[]; error: unknown; isLoading: boolean; refetch: () => unknown } }) {
  if (needsKey) return <KeyMissing source={source} />;
  if (query.error) {
    const k = errorKind(query.error);
    return k === "invalid-key" ? <KeyMissing source={source} invalid /> : <SourceError kind={k} onRetry={() => query.refetch()} />;
  }
  if (query.isLoading) return <p className="muted">Chargement…</p>;
  return (
    <div className="scroller">
      {(query.data ?? []).map((i) => <MediaCard key={`${i.source}:${i.kind}:${i.id}`} item={i} />)}
    </div>
  );
}

export function HomePage() {
  const { settings } = useSettings();
  const tmdbKey = settings?.tmdbKey ?? "";
  const footballKey = settings?.footballKey ?? "";

  const nights = useQuery({ queryKey: ["nights"], queryFn: listNights });
  const watching = useQuery({ queryKey: ["watchlist", "watching"], queryFn: () => listWatchlist("watching") });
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
  const noKeys = settings && !settings.tmdbKey && !settings.rawgKey && !settings.footballKey;

  return (
    <div className="page">
      <h1>Ce soir, on regarde quoi ?</h1>
      {noKeys && (
        <p className="notice" style={{ marginBottom: 24 }}>
          Bienvenue ! Ajoute tes clés gratuites dans les <Link to="/settings">Réglages</Link> pour les films, séries, jeux et le foot.
          Les animes et mangas marchent déjà.
        </p>
      )}

      <Block title="Prochaine soirée" action={<Link to="/nights" className="muted">Toutes les soirées</Link>}>
        {next ? (
          <Link to={`/nights/${next.id}`} className="panel" style={{ display: "block", textDecoration: "none", borderColor: "var(--accent)" }}>
            <strong>{next.title}</strong>
            <div className="muted" style={{ textTransform: "capitalize" }}>{formatNightDate(next.startsAt)}</div>
          </Link>
        ) : (
          <p className="muted">Aucune soirée prévue. <Link to="/nights" style={{ color: "var(--accent)" }}>En organiser une</Link></p>
        )}
      </Block>

      {(watching.data?.length ?? 0) > 0 && (
        <Block title="En cours">
          <div className="scroller">
            {watching.data!.map((e) => (
              <MediaCard key={`${e.source}:${e.kind}:${e.id}`} item={e} meta={e.kind === "movie" || e.kind === "game" ? undefined : `Épisode ${formatProgress(e.progress, e.total)}`} />
            ))}
          </div>
        </Block>
      )}

      <Block title="Tendances films & séries">
        <Row source="tmdb" needsKey={!!settings && !tmdbKey} query={trending} />
      </Block>

      <Block title="Sorties de la semaine">
        <Row source="tmdb" needsKey={!!settings && !tmdbKey} query={upcoming} />
      </Block>

      <Block title="Animes du moment">
        <Row source="anilist" needsKey={false} query={anime} />
      </Block>

      {footballKey && (teams.data?.length ?? 0) > 0 && (
        <Block title="Prochains matchs" action={<Link to="/football" className="muted">Foot</Link>}>
          <div className="panel">
            {nextMatches.length ? nextMatches.map((m) => <MatchRow key={m.id} m={m} />) : <p className="muted">Aucun match à venir.</p>}
          </div>
        </Block>
      )}

      {tmdbKey && <p className="attribution">Données fournies par TMDB. Animes : AniList.</p>}
    </div>
  );
}
