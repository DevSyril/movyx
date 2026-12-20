import { Link } from "react-router";
import { KIND_LABEL, type MediaItem } from "../media/types";

export const titlePath = (i: Pick<MediaItem, "source" | "kind" | "id">) => `/title/${i.source}/${i.kind}/${encodeURIComponent(i.id)}`;

export function MediaCard({ item, meta, progress, to }: { item: MediaItem; meta?: string; progress?: number; to?: string }) {
  return (
    <Link to={to ?? titlePath(item)} className="card" data-source={item.source} data-kind={item.kind}>
      <div className="card__poster">
        {item.poster ? <img src={item.poster} alt="" loading="lazy" /> : <span aria-hidden="true">{KIND_LABEL[item.kind]}</span>}
        {progress != null && (
          <div className="card__progress" aria-hidden="true">
            <span style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }} />
          </div>
        )}
      </div>
      <span className="card__title">{item.title}</span>
      <span className="card__meta">{meta ?? [KIND_LABEL[item.kind], item.year].filter(Boolean).join(", ")}</span>
    </Link>
  );
}
