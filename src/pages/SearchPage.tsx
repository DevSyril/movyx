import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import type { FetchErrorKind } from "../lib/http";
import { searchAll, type SourceResult } from "../media/search";
import { useSettings } from "../lib/settings";
import type { MediaItem, MediaKind } from "../media/types";
import { MediaCard } from "../components/MediaCard";
import { KeyMissing, SourceError } from "../components/KeyMissing";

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
    <div className="stack" style={{ marginBottom: 20 }}>
      {results.map((r) =>
        r.error === "missing-key" || r.error === "invalid-key" ? (
          <KeyMissing key={r.source} source={r.source} invalid={r.error === "invalid-key"} />
        ) : null,
      )}
      {network && <SourceError kind={network.error as FetchErrorKind} onRetry={onRetry} />}
    </div>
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
    <section className="page">
      <h1>Recherche</h1>
      <input
        type="search"
        placeholder="Film, série, anime, manga, jeu…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        aria-label="Rechercher"
      />
      <div className="chips" role="group" aria-label="Filtrer par type">
        {FILTERS.map((f) => (
          <button key={f.value} className="chip" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
            {f.label}
          </button>
        ))}
      </div>

      {data && <SourceNotices results={data} onRetry={() => refetch()} />}
      {isFetching && <p className="muted">Recherche…</p>}
      {enabled && data && !isFetching && groups.length === 0 && <p className="muted">Aucun résultat pour « {q} ».</p>}
      {!enabled && <p className="muted">Tape au moins deux lettres.</p>}

      {groups.map((g) => (
        <div key={g.kind} className="section">
          <h2>
            {GROUP_TITLE[g.kind]} <span className="muted">({g.items.length})</span>
          </h2>
          <div className="grid">
            {g.items.map((i) => (
              <MediaCard key={`${i.source}:${i.kind}:${i.id}`} item={i} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
