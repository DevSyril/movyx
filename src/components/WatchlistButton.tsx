import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addEntry, getEntry, removeEntry, setStatus, setTotal } from "../watchlist/repo";
import { STATUS_LABEL, type WatchStatus } from "../watchlist/progress";
import type { MediaItem } from "../media/types";
import { Icon } from "./Icon";

export function WatchlistButton({ item, total }: { item: MediaItem; total: number | null }) {
  const qc = useQueryClient();
  const key = { source: item.source, kind: item.kind, id: item.id };
  const { data: entry, isLoading } = useQuery({ queryKey: ["watch-entry", key], queryFn: () => getEntry(key) });

  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("watch") });

  // Keep the stored total in step with the provider (new season, series now ongoing or finished).
  useEffect(() => {
    if (entry && entry.total !== total) void setTotal(key, total).then(refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.total, total]);

  if (isLoading) return null;
  if (!entry) {
    return (
      <button className="btn btn--primary" onClick={async () => { await addEntry(item, total); await refresh(); }}>
        <Icon name="plus" size={18} /> Ajouter à ma watchlist
      </button>
    );
  }
  return (
    <div className="row" style={{ flexWrap: "nowrap" }}>
      <select
        aria-label="Statut dans la watchlist"
        value={entry.status}
        onChange={async (e) => { await setStatus(key, e.target.value as WatchStatus); await refresh(); }}
        style={{ width: "auto" }}
      >
        {(Object.keys(STATUS_LABEL) as WatchStatus[]).map((s) => (
          <option key={s} value={s}>{STATUS_LABEL[s]}</option>
        ))}
      </select>
      <button className="btn btn--ghost btn--danger" aria-label="Retirer de la watchlist" onClick={async () => { await removeEntry(key); await refresh(); }}>
        <Icon name="trash" size={18} />
      </button>
    </div>
  );
}
