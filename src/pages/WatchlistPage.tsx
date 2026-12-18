import { useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Tabs, Select, Rate, Empty } from "antd";
import { listWatchlist, removeEntry, setProgress, setRating, type WatchEntry } from "../watchlist/repo";
import { formatProgress, nextProgress, STATUS_LABEL, type WatchStatus } from "../watchlist/progress";
import { KIND_LABEL, type MediaKind } from "../media/types";
import { titlePath } from "../components/MediaCard";
import { Icon } from "../components/Icon";
import { Loader } from "../components/Loader";

const TABS: WatchStatus[] = ["todo", "watching", "done"];
const KINDS: (MediaKind | "all")[] = ["all", "movie", "tv", "anime", "manga", "game"];
const HAS_UNITS: MediaKind[] = ["tv", "anime", "manga"];

type Sort = "recent" | "title" | "rating";
const SORTS: { value: Sort; label: string }[] = [
  { value: "recent", label: "Modifiés récemment" },
  { value: "title", label: "Titre (A → Z)" },
  { value: "rating", label: "Mieux notés" },
];
const COMPARE: Record<Sort, (a: WatchEntry, b: WatchEntry) => number> = {
  recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  title: (a, b) => a.title.localeCompare(b.title, "fr"),
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title, "fr"),
};

export function WatchlistPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<WatchStatus>("todo");
  const [kind, setKind] = useState<MediaKind | "all">("all");
  const [sort, setSort] = useState<Sort>("recent");
  const { data = [], isLoading } = useQuery({ queryKey: ["watchlist", tab], queryFn: () => listWatchlist(tab) });
  const items = data.filter((e) => kind === "all" || e.kind === kind).sort(COMPARE[sort]);

  // An entry can move to another tab (progress), so every watchlist view is refreshed.
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("watch") });
  const act = (fn: () => Promise<unknown>) => async () => {
    await fn();
    await refresh();
  };

  return (
    <div className="page">
      <h1>Watchlist</h1>
      <Tabs
        activeKey={tab}
        onChange={(key: string) => setTab(key as WatchStatus)}
        items={TABS.map((t) => ({ key: t, label: STATUS_LABEL[t] }))}
      />
      <div className="watch-filters">
        <Select
          aria-label="Type"
          value={kind}
          onChange={(value) => setKind(value as MediaKind | "all")}
          options={KINDS.map((k) => ({ label: k === "all" ? "Tous les types" : KIND_LABEL[k], value: k }))}
        />
        <Select aria-label="Trier" value={sort} onChange={(v) => setSort(v as Sort)} options={SORTS} />
      </div>

      {isLoading ? (
        <Loader label="Chargement de la watchlist…" />
      ) : items.length === 0 ? (
        <Empty
          description={
            <>
              Rien ici pour l'instant. <Link to="/search" style={{ color: "var(--accent)" }}>Chercher un titre</Link>
            </>
          }
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      ) : (
        <ul className="watch-list">
          {items.map((entry) => (
            <li key={`${entry.source}:${entry.kind}:${entry.id}`} className="watch-item">
              <Link to={titlePath(entry)} className="watch-item__poster" tabIndex={-1} aria-hidden>
                {entry.poster ? <img src={entry.poster} alt="" loading="lazy" /> : <Icon name="play" size={22} />}
              </Link>
              <div className="watch-item__body">
                <Link to={titlePath(entry)} className="watch-item__title">
                  {entry.title}
                </Link>
                <span className="watch-item__meta">{[KIND_LABEL[entry.kind], entry.year].filter(Boolean).join(" · ")}</span>
                <div className="watch-item__controls">
                  {HAS_UNITS.includes(entry.kind) && (
                    <span className="watch-item__progress">
                      <button
                        type="button"
                        aria-label="Reculer d'un"
                        onClick={act(() => {
                          const n = nextProgress(entry, -1);
                          return setProgress(entry, n.progress, n.status);
                        })}
                      >
                        <Icon name="minus" size={14} />
                      </button>
                      <span>{formatProgress(entry.progress, entry.total)}</span>
                      <button
                        type="button"
                        aria-label="Avancer d'un"
                        onClick={act(() => {
                          const n = nextProgress(entry, 1);
                          return setProgress(entry, n.progress, n.status);
                        })}
                      >
                        <Icon name="plus" size={14} />
                      </button>
                    </span>
                  )}
                  <Rate
                    className="watch-item__rating"
                    count={10}
                    value={entry.rating ?? 0}
                    onChange={(value) => void act(() => setRating(entry, value || null))()}
                    tooltips={Array.from({ length: 10 }, (_, i) => `${i + 1}/10`)}
                    character={<Icon name="star" size={14} />}
                  />
                </div>
              </div>
              <button
                type="button"
                className="watch-item__remove"
                aria-label={`Retirer ${entry.title}`}
                title="Retirer de la watchlist"
                onClick={act(() => removeEntry(entry))}
              >
                <Icon name="trash" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
