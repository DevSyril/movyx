import { useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listWatchlist, removeEntry, setProgress, setRating, type WatchEntry } from "../watchlist/repo";
import { formatProgress, nextProgress, STATUS_LABEL, type WatchStatus } from "../watchlist/progress";
import { KIND_LABEL, type MediaKind } from "../media/types";
import { titlePath } from "../components/MediaCard";
import { Icon } from "../components/Icon";

const TABS: WatchStatus[] = ["todo", "watching", "done"];
const KINDS: (MediaKind | "all")[] = ["all", "movie", "tv", "anime", "manga", "game"];
const HAS_UNITS: MediaKind[] = ["tv", "anime", "manga"];

function Row({ e, onChange }: { e: WatchEntry; onChange: () => void }) {
  const step = async (delta: 1 | -1) => {
    const n = nextProgress(e, delta);
    await setProgress(e, n.progress, n.status);
    onChange();
  };
  return (
    <div className="watch-row panel">
      <Link to={titlePath(e)} className="watch-row__poster card__poster">
        {e.poster ? <img src={e.poster} alt="" loading="lazy" /> : <span aria-hidden="true">{KIND_LABEL[e.kind]}</span>}
      </Link>
      <div className="stack" style={{ gap: 6, minWidth: 0 }}>
        <Link to={titlePath(e)} className="card__title" style={{ textDecoration: "none", fontSize: "1rem" }}>
          {e.title}
        </Link>
        <span className="card__meta">{[KIND_LABEL[e.kind], e.year].filter(Boolean).join(" · ")}</span>
        <div className="row" style={{ gap: 8 }}>
          {HAS_UNITS.includes(e.kind) && (
            <div className="row" style={{ gap: 4 }} aria-label="Progression">
              <button className="btn" aria-label="Reculer d'un" onClick={() => step(-1)}><Icon name="minus" size={16} /></button>
              <span style={{ minWidth: 64, textAlign: "center" }}>{formatProgress(e.progress, e.total)}</span>
              <button className="btn" aria-label="Avancer d'un" onClick={() => step(1)}><Icon name="plus" size={16} /></button>
            </div>
          )}
          <select
            aria-label="Note"
            value={e.rating ?? ""}
            onChange={async (ev) => { await setRating(e, ev.target.value ? Number(ev.target.value) : null); onChange(); }}
            style={{ width: "auto" }}
          >
            <option value="">Note</option>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}/10</option>)}
          </select>
          <button className="btn btn--ghost btn--danger" aria-label="Retirer" onClick={async () => { await removeEntry(e); onChange(); }}>
            <Icon name="trash" size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function WatchlistPage() {
  const [tab, setTab] = useState<WatchStatus>("todo");
  const [kind, setKind] = useState<MediaKind | "all">("all");
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["watchlist", tab], queryFn: () => listWatchlist(tab) });
  const items = data.filter((e) => kind === "all" || e.kind === kind);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("watch") });

  return (
    <section className="page">
      <h1>Watchlist</h1>
      <div className="chips" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" className="chip" aria-pressed={tab === t} aria-selected={tab === t} onClick={() => setTab(t)}>
            {STATUS_LABEL[t]}
          </button>
        ))}
      </div>
      <select value={kind} onChange={(e) => setKind(e.target.value as MediaKind | "all")} aria-label="Type" style={{ width: "auto", marginBottom: 16 }}>
        {KINDS.map((k) => <option key={k} value={k}>{k === "all" ? "Tous les types" : KIND_LABEL[k]}</option>)}
      </select>
      {items.length === 0 ? (
        <p className="muted">
          Rien ici pour l'instant. <Link to="/search" style={{ color: "var(--accent)" }}>Chercher un titre</Link>
        </p>
      ) : (
        <div className="stack">
          {items.map((e) => <Row key={`${e.source}:${e.kind}:${e.id}`} e={e} onChange={refresh} />)}
        </div>
      )}
    </section>
  );
}
