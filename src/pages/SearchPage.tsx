import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Input, Segmented, Typography, Space, Empty } from "antd";
import type { FetchErrorKind } from "../lib/http";
import { searchAll, type SourceResult } from "../media/search";
import { useSettings } from "../lib/settings";
import type { MediaItem, MediaKind } from "../media/types";
import { Rail, PosterGrid, PosterSkeleton } from "../components/Rail";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { Icon } from "../components/Icon";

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
    <div className="page">
      <h1 className="sr-only">Recherche</h1>
      <Input
        size="large"
        variant="borderless"
        className="search-field"
        prefix={<Icon name="search" size={26} />}
        allowClear
        placeholder="Film, série, anime, manga, jeu…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        aria-label="Rechercher"
        style={{ marginBottom: 20 }}
      />
      <Segmented
        options={FILTERS.map((f) => ({ label: f.label, value: f.value }))}
        value={filter}
        onChange={setFilter}
        style={{ marginBottom: 32 }}
        aria-label="Filtrer par type"
      />

      {data && <SourceNotices results={data} onRetry={() => refetch()} />}
      {isFetching && <PosterSkeleton />}
      {enabled && data && !isFetching && groups.length === 0 && (
        <Empty description={`Aucun résultat pour « ${q} ».`} image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
      {!enabled && <Text type="secondary">Tape au moins deux lettres pour lancer la recherche.</Text>}

      {groups.map((g) => (
        <Rail key={g.kind} title={`${GROUP_TITLE[g.kind]} (${g.items.length})`}>
          <PosterGrid items={g.items} />
        </Rail>
      ))}
    </div>
  );
}
