import React from "react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Card, List, Typography, Space, Empty, Skeleton, message } from "antd";
import { useSettings } from "../lib/settings";
import { trendingTmdb, upcomingTmdb } from "../media/tmdb";
import { trendingAnilist } from "../media/anilist";
import { listNights } from "../nights/repo";
import { listWatchlist, type WatchEntry } from "../watchlist/repo";
import { listFollowed } from "../football/repo";
import { isFinished, teamMatches, type Match } from "../football/footballData";
import { MatchRow } from "../football/MatchList";
import { formatNightDate } from "../nights/format";
import { formatProgress } from "../watchlist/progress";
import { errorKind } from "../lib/http";
import type { MediaItem, Source } from "../media/types";
import { MediaCard } from "../components/MediaCard";
import { KeyMissing, SourceError } from "../components/KeyMissing";

const { Text } = Typography;

function Section({ title, action, children, extra }: { title: string; action?: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <Card title={title} extra={extra ? <Space>{action}{extra}</Space> : action} style={{ marginBottom: 16 }}>
      {children}
    </Card>
  );
}

function MediaRow({ source, needsKey, query }: { source: Source; needsKey: boolean; query: { data?: MediaItem[]; error: unknown; isLoading: boolean; refetch: () => unknown } }) {
  if (needsKey) return <KeyMissing source={source} />;
  if (query.error) {
    const k = errorKind(query.error);
    return k === "invalid-key" ? <KeyMissing source={source} invalid /> : <SourceError kind={k} onRetry={() => query.refetch()} />;
  }
  if (query.isLoading) return <Skeleton active avatar={false} paragraph={{ rows: 2 }} />;
  return (
    <List
      grid={{ xs: 1, sm: 2, md: 3, lg: 4, xl: 5 }}
      dataSource={query.data ?? []}
      renderItem={(item) => <MediaCard key={`${item.source}:${item.kind}:${item.id}`} item={item} />}
    />
  );
}

function WatchingRow({ items, isLoading }: { items: WatchEntry[]; isLoading: boolean }) {
  if (isLoading) return <Skeleton active avatar={false} paragraph={{ rows: 2 }} />;
  return (
    <List
      grid={{ xs: 1, sm: 2, md: 3, lg: 4, xl: 5 }}
      dataSource={items}
      renderItem={(item) => (
        <MediaCard
          key={`${item.source}:${item.kind}:${item.id}`}
          item={item}
          meta={item.kind === "movie" || item.kind === "game" ? undefined : `Épisode ${formatProgress(item.progress, item.total)}`}
        />
      )}
    />
  );
}

function MatchRowWrapper({ matches, isLoading }: { matches: Match[]; isLoading: boolean }) {
  if (isLoading) return <Skeleton active avatar={false} paragraph={{ rows: 3 }} />;
  return (
    <List
      dataSource={matches}
      renderItem={(match) => <MatchRow key={match.id} m={match} />}
    />
  );
}

export function HomePage() {
  const { settings } = useSettings();
  const navigate = useNavigate();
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

  // Show welcome message once when no keys configured
  // Using a ref to track if already shown
  const shownRef = React.useRef(false);
  if (noKeys && !shownRef.current) {
    shownRef.current = true;
    message.info("Bienvenue ! Ajoute tes clés gratuites dans les Réglages pour les films, séries, jeux et le foot.", 8);
  }

  return (
    <div style={{ maxWidth: 1400, margin: "0 auto" }}>
      <h1>Ce soir, on regarde quoi ?</h1>

      <Section
        title="Prochaine soirée"
        action={<Link to="/nights">Toutes les soirées</Link>}
      >
        {next ? (
          <Card
            style={{ borderColor: "var(--accent)" }}
            onClick={() => navigate(`/nights/${next.id}`)}
            cover={<strong>{next.title}</strong>}
          >
            <Text type="secondary" style={{ textTransform: "capitalize" }}>
              {formatNightDate(next.startsAt)}
            </Text>
          </Card>
        ) : (
          <Empty
            description={
              <>
                Aucune soirée prévue. <Link to="/nights" style={{ color: "var(--accent)" }}>En organiser une</Link>
              </>
            }
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        )}
      </Section>

      {(watching.data?.length ?? 0) > 0 && (
        <Section title="En cours">
          <WatchingRow items={watching.data!} isLoading={watching.isLoading} />
        </Section>
      )}

      <Section title="Tendances films & séries">
        <MediaRow source="tmdb" needsKey={!!settings && !tmdbKey} query={trending} />
      </Section>

      <Section title="Sorties de la semaine">
        <MediaRow source="tmdb" needsKey={!!settings && !tmdbKey} query={upcoming} />
      </Section>

      <Section title="Animes du moment">
        <MediaRow source="anilist" needsKey={false} query={anime} />
      </Section>

      {footballKey && (teams.data?.length ?? 0) > 0 && (
        <Section title="Prochains matchs" action={<Link to="/football">Foot</Link>}>
          <MatchRowWrapper matches={nextMatches} isLoading={matchQueries.some((q) => q.isLoading)} />
        </Section>
      )}

      {tmdbKey && <Text type="secondary">Données fournies par TMDB. Animes : AniList.</Text>}
    </div>
  );
}
