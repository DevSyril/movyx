import { Link } from "react-router";
import { KIND_LABEL, type MediaItem } from "../media/types";

export const titlePath = (i: Pick<MediaItem, "source" | "kind" | "id">) => `/title/${i.source}/${i.kind}/${encodeURIComponent(i.id)}`;

export function MediaCard({ item, meta }: { item: MediaItem; meta?: string }) {
  return (
    <Link to={titlePath(item)} className="card" data-source={item.source} data-kind={item.kind}>
      <div className="card__poster">
        {item.poster ? <img src={item.poster} alt="" loading="lazy" /> : <span aria-hidden="true">{KIND_LABEL[item.kind]}</span>}
      </div>
      <span className="card__title">{item.title}</span>
      <span className="card__meta">{meta ?? [KIND_LABEL[item.kind], item.year].filter(Boolean).join(" · ")}</span>
    </Link>
  );
}
