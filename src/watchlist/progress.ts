export type WatchStatus = "todo" | "watching" | "done";

export const STATUS_LABEL: Record<WatchStatus, string> = {
  todo: "À voir",
  watching: "En cours",
  done: "Vu",
};

export function nextProgress(
  e: { progress: number; total: number | null; status: WatchStatus },
  delta: 1 | -1,
): { progress: number; status: WatchStatus } {
  let progress = Math.max(0, e.progress + delta);
  if (e.total != null && e.total > 0) progress = Math.min(progress, e.total);
  if (progress === e.progress) return { progress, status: e.status };
  if (e.total != null && e.total > 0 && progress === e.total) return { progress, status: "done" };
  if (progress === 0) return { progress, status: e.status === "done" ? "watching" : e.status };
  return { progress, status: "watching" };
}

export function formatProgress(progress: number, total: number | null): string {
  return `${progress} / ${total ?? "?"}`;
}

/** Total to store in the watchlist: null while a title is still airing, so progress is never capped. */
export function watchTotal(d: { totalUnits?: number | null; ongoing?: boolean }): number | null {
  if (d.ongoing) return null;
  return d.totalUnits ?? null;
}
