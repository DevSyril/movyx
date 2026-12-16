import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Input, Segmented, List, Typography, Space, Card, Skeleton, Empty } from "antd";
import type { FetchErrorKind } from "../lib/http";
import { searchAll, type SourceResult } from "../media/search";
import { useSettings } from "../lib/settings";
import type { MediaItem, MediaKind } from "../media/types";
import { MediaCard } from "../components/MediaCard";
import { KeyMissing, SourceError } from "../components/KeyMissing";

const { Text } = Typography;

const FILTERS: { value: MediaKind | "all"; label: string }[] = [
  { value: "all", label: "Tout" },
  { value: "movie", label: "Films" },
  { value: "tv", label: "Séries" },
  { value: "anime", label: "Animes" },
  { value: "manga", label: "Mangas" },
  { value: "game", label: "Jeux" },
];

const GROUP_TITLE: Record<MediaKind, string> = {
  movie: "Films",
  tv: "Séries & émissions",
  anime: "Animes",
  manga: "Mangas",
  game: "Jeux",
};

const KIND_ORDER: MediaKind[] = ["movie", "tv", "anime", "manga", "game"];

function SourceNotices({ results, onRetry }: { results: SourceResult[]; onRetry: () => void }) {
  const network = results.find((r) => r.error === "network" || r.error === "rate-limit" || r.error === "not-found");
  return (
    <Space direction="vertical" style={{ width: "100%", marginBottom: 20 }}>
      {results.map((r) =>
        r.error === "missing-key" || r.error === "invalid-key" ? (
          <KeyMissing key={r.source} source={r.source} invalid={r.error === "invalid-key"} />
        ) : null,
      )}
      {network && <SourceError kind={network.error as FetchErrorKind} onRetry={onRetry} />}
    </Space>
  );
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const [filter, setFilter] = useState<MediaKind | "all">("all");
  const { settings } = useSettings();

  useEffect(() => {
    const t = setTimeout(() => {
      if (text.trim() !== q) setParams(text.trim() ? { q: text.trim() } : {}, { replace: true });
    }, 400);
    return () => clearTimeout(t);
  }, [text, q, setParams]);

  const enabled = q.length >= 2 && !!settings;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["search", q, settings],
    queryFn: () => searchAll(q, settings!),
    enabled,
  });

  const groups = useMemo(() => {
    const all: MediaItem[] = (data ?? []).flatMap((r) => r.items);
    return KIND_ORDER.filter((k) => filter === "all" || filter === k)
      .map((k) => ({ kind: k, items: all.filter((i) => i.kind === k) }))
      .filter((g) => g.items.length > 0);
  }, [data, filter]);

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto" }}>
      <h1>Recherche</h1>
      <Input.Search
        placeholder="Film, série, anime, manga, jeu…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        aria-label="Rechercher"
        enterButton
        style={{ width: "100%", marginBottom: 16 }}
      />
      <Segmented
        options={FILTERS.map((f) => ({ label: f.label, value: f.value }))}
        value={filter}
        onChange={setFilter}
        style={{ width: "100%", marginBottom: 20 }}
        aria-label="Filtrer par type"
      />

      {data && <SourceNotices results={data} onRetry={() => refetch()} />}
      {isFetching && <Skeleton active avatar={false} paragraph={{ rows: 3 }} />}
      {enabled && data && !isFetching && groups.length === 0 && (
        <Empty description={`Aucun résultat pour « {q} ».`} image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
      {!enabled && <Text type="secondary">Tape au moins deux lettres.</Text>}

      {groups.map((g) => (
        <Card
          key={g.kind}
          title={
            <Space>
              {GROUP_TITLE[g.kind]}
              <Text type="secondary">({g.items.length})</Text>
            </Space>
          }
          style={{ marginBottom: 16 }}
        >
          <List
            grid={{ xs: 1, sm: 2, md: 3, lg: 4, xl: 5 }}
            dataSource={g.items}
            renderItem={(item) => <MediaCard key={`${item.source}:${item.kind}:${item.id}`} item={item} />}
          />
        </Card>
      ))}
    </div>
  );
}
