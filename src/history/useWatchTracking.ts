import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { MediaItem } from "../media/types";
import type { PlaybackTracking } from "./embedded";
import { listTitleHistory, saveProgress, type EpisodeKey, type HistoryEntry, type HistoryRef } from "./repo";
import { isFinished, MIN_WATCHED } from "./resume";

const episodeKey = (e: EpisodeKey | null) => (e ? `${e.season}:${e.episode}` : "film");

/** History of a title, most recent first; undefined until read. Empty when it cannot be (in a browser). */
export function useTitleHistory(ref: HistoryRef | undefined): HistoryEntry[] | undefined {
  return useQuery({
    queryKey: ["history", ref?.source, ref?.kind, ref?.id],
    enabled: !!ref,
    queryFn: () => listTitleHistory(ref!).catch(() => [] as HistoryEntry[]),
  }).data;
}

interface Watching {
  item: MediaItem | undefined;
  episode: EpisodeKey | null;
  next: EpisodeKey | null;
  player?: string;
  history: HistoryEntry[] | undefined;
  /** A player is on screen. */
  playing: boolean;
}

/** Records the playback of a film or episode, and tells where to resume it. */
export function useWatchTracking({ item, episode, next, player, history, playing }: Watching) {
  const queryClient = useQueryClient();
  /** Positions reached since the page opened: ahead of `history`, which is read once. */
  const live = useRef(new Map<string, number>());
  const saving = useRef<Promise<void>>(Promise.resolve());
  const key = episodeKey(episode);
  const past = history?.find((e) => episodeKey(e.episode) === key);

  const resumeAt = useCallback(() => {
    const seen = live.current.get(key);
    if (seen !== undefined) return seen;
    if (!history) return undefined;
    return past && !past.finished ? past.position : 0;
  }, [key, history, past]);

  const onProgress: PlaybackTracking["onProgress"] = ({ position, duration, ended }) => {
    if (!item) return;
    const finished = isFinished(position, duration, ended);
    live.current.set(key, finished ? 0 : position);
    if (position < MIN_WATCHED) return;
    // Best effort: the video goes on even if its position cannot be kept.
    saving.current = saveProgress(item, { episode, position, duration, finished, next, player }).catch(() => {});
  };

  // The lists are refreshed once the player is closed, not at every report.
  useEffect(() => {
    if (!playing) return;
    return () => {
      // The player reports a last time as it closes: wait for that to be stored.
      setTimeout(() => void saving.current.then(() => queryClient.invalidateQueries({ queryKey: ["history"] })));
    };
  }, [playing, queryClient]);

  return { resumeAt, onProgress, restart: () => void live.current.set(key, 0) };
}
