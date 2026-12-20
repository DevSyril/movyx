import type { ReactNode } from "react";
import { MediaCard } from "./MediaCard";
import type { MediaItem } from "../media/types";

/** A titled, horizontally scrolling row. */
export function Rail({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rail" aria-label={title}>
      <div className="rail__head">
        <h2 className="rail__title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PosterTrack({ items, metaFor, progressFor, pathFor }: {
  items: MediaItem[];
  metaFor?: (i: MediaItem) => string | undefined;
  progressFor?: (i: MediaItem) => number | undefined;
  /** Address of a card, when not the title's page. */
  pathFor?: (i: MediaItem) => string | undefined;
}) {
  return (
    <div className="rail__track">
      {items.map((item) => (
        <MediaCard key={`${item.source}:${item.kind}:${item.id}`} item={item} meta={metaFor?.(item)} progress={progressFor?.(item)} to={pathFor?.(item)} />
      ))}
    </div>
  );
}

export function PosterSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="rail__track" aria-busy="true" aria-label="Chargement">
      {Array.from({ length: count }, (_, i) => <div key={i} className="skeleton-poster" />)}
    </div>
  );
}

export function PosterGrid({ items }: { items: MediaItem[] }) {
  return (
    <div className="grid">
      {items.map((item) => <MediaCard key={`${item.source}:${item.kind}:${item.id}`} item={item} />)}
    </div>
  );
}
