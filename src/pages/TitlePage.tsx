import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Space } from "antd";
import { useSettings } from "../lib/settings";
import { detailsTmdb } from "../media/tmdb";
import { detailsAnilist } from "../media/anilist";
import { detailsRawg } from "../media/rawg";
import { KIND_LABEL, type MediaKind, type Source } from "../media/types";
import { errorKind } from "../lib/http";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { openExternal } from "../components/ExternalLink";
import { Icon } from "../components/Icon";
import { WatchlistButton } from "../components/WatchlistButton";
import { watchTotal } from "../watchlist/progress";
import { TitleStage, type DownloadAction, type StageStream } from "../components/TitleStage";
import { EpisodePicker, nextEpisode, type EpisodeRef } from "../components/EpisodePicker";
import { getPluginsForKind } from "../plugins/registry";
import { useTitleHistory, useWatchTracking } from "../history/useWatchTracking";
import { formatTime, resumePoint } from "../history/resume";
import { isCapturable, isDownloadable, isTauri, useStreamDownload } from "../lib/useStreamDownload";
import { heightOf, maxHeightOf, pickByHeight, useDownloadQuality } from "../lib/downloadQuality";
import DownloadQualitySelect from "../components/DownloadQualitySelect";
import { listDownloads, localStream } from "../api/download";
import { saveOfflineDetails, withOfflineFallback } from "../offline/details";
import type { StreamSource } from "../plugins/types";
import { Loader } from "../components/Loader";


function keyFor(source: Source, s: { tmdbKey: string; rawgKey: string }) {
  if (source === "tmdb") return s.tmdbKey;
  if (source === "rawg") return s.rawgKey;
  return "none-needed";
}

/** Source id of local copies (completed downloads). */
const OFFLINE = "offline";
/** Plugins whose streams depend on the chosen season/episode. */
const EPISODE_AWARE = new Set(["vidy", "frenchStream", "animeSama"]);
/** Plugins that take a `kind:id[:season:episode]` id rather than the bare id. */
const PREFIXED_ID = new Set(["movySx", "vidy", "frenchStream", "animeSama"]);

/** Identifies a player across episodes, to come back to the one last used. */
const playerKey = (s: StageStream) => `${s.sourceId}:${s.stream.label ?? s.stream.quality}`;

export function TitlePage() {
  const params = useParams();
  const source = params.source as Source;
  const kind = params.kind as MediaKind;
  const id = params.id ?? "";
  const { settings } = useSettings();
  const key = settings ? keyFor(source, settings) : "";
  const [search, setSearch] = useSearchParams();
  const patchSearch = (patch: Record<string, string | null>) =>
    setSearch(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) v === null ? next.delete(k) : next.set(k, v);
        return next;
      },
      { replace: true },
    );

  const playing = search.get("play") === "1";
  const setPlaying = (on: boolean) => patchSearch({ play: on ? "1" : null });
  const episodic = kind === "tv" || kind === "anime";
  const history = useTitleHistory({ source, kind, id });
  const lastWatched = history?.[0];
  // The episode in the address, else the one to go on with, else the last one watched.
  const fallbackEp = (lastWatched && (resumePoint(lastWatched)?.episode ?? lastWatched.episode)) ?? { season: 1, episode: 1 };
  const ep: EpisodeRef = search.has("s") || search.has("e")
    ? { season: Math.max(1, Number(search.get("s")) || 1), episode: Math.max(1, Number(search.get("e")) || 1) }
    : fallbackEp;
  const setEp = (v: EpisodeRef) => patchSearch({ s: String(v.season), e: String(v.episode) });

  const {
    data: d,
    error,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["details", source, kind, id, key, settings?.region],
    enabled: !!settings && !!key,
    queryFn: () => {
      const online = () => {
        if (source === "tmdb") return detailsTmdb(kind as "movie" | "tv", id, key, settings!.region);
        if (source === "anilist") return detailsAnilist(id);
        return detailsRawg(id, key);
      };
      // In the app, a downloaded title keeps its sheet: the page still opens without network.
      return isTauri() ? withOfflineFallback({ source, kind, id }, online) : online();
    },
  });

  const plugins = getPluginsForKind(kind);

  // One query per plugin: a slow scraper never holds up the embedded player, and
  // changing episode only refetches the plugins that depend on it.
  const streamQueries = useQueries({
    queries: plugins.map((plugin) => {
      const byEpisode = episodic && EPISODE_AWARE.has(plugin.id);
      const pluginId = PREFIXED_ID.has(plugin.id) ? (byEpisode ? `${kind}:${id}:${ep.season}:${ep.episode}` : `${kind}:${id}`) : id;
      return {
        queryKey: ["streams", plugin.id, pluginId],
        enabled: !!d && !!history, // the history tells which episode
        queryFn: async (): Promise<StreamSource[]> => {
          try {
            return await plugin.streams(pluginId);
          } catch {
            return []; // one failing source must not hide the others
          }
        },
      };
    }),
  });
  const streamsPending = !history || streamQueries.some((q) => q.isLoading);
  const streamsData = useMemo(() => {
    const out: Record<string, StreamSource[]> = {};
    plugins.forEach((p, i) => {
      const list = streamQueries[i]?.data;
      if (list && list.length > 0) out[p.id] = list;
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamQueries.map((q) => q.dataUpdatedAt).join()]);

  // Completed downloads of this title (this episode for a series): played from disk.
  const { data: downloads } = useQuery({ queryKey: ["downloads"], queryFn: listDownloads, enabled: isTauri() });
  const offlineStreams = useMemo<StageStream[]>(
    () =>
      (downloads ?? [])
        .filter(
          (dl) =>
            dl.status === "completed" &&
            dl.kind === kind &&
            dl.mediaId === id &&
            (!episodic || (dl.season === ep.season && dl.episode === ep.episode)),
        )
        .map((dl) => ({ sourceId: OFFLINE, sourceName: "Hors ligne", stream: localStream(dl) })),
    [downloads, kind, id, episodic, ep.season, ep.episode],
  );

  // Every stream found, iframe or direct video, is selectable in the stage; local copies first.
  const onlineStreams = useMemo<StageStream[]>(
    () =>
      Object.entries(streamsData).flatMap(([sourceId, list]) =>
        list.map((stream) => ({ sourceId, sourceName: plugins.find((p) => p.id === sourceId)?.name ?? sourceId, stream })),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [streamsData],
  );
  const stageStreams = useMemo(() => [...offlineStreams, ...onlineStreams], [offlineStreams, onlineStreams]);
  const [stageSource, setStageSource] = useState<{
    sourceId: string;
    quality: string;
    url: string;
  } | null>(null);
  // The player chosen on this page, else the one last used for this title.
  const [chosenPlayer, setChosenPlayer] = useState<string | null>(null);
  const usualPlayer = chosenPlayer ?? lastWatched?.player;
  const usual = stageStreams.find((s) => playerKey(s) === usualPlayer);
  // Still being looked for: wait, rather than start another player and replace it.
  const awaitingUsual = !usual && plugins.some((p, i) => usualPlayer?.startsWith(`${p.id}:`) && streamQueries[i]?.isLoading);
  // An anime plays from anime-sama first (Uqload heads its list). Slower to answer than
  // vidy: wait for it too, unless the title has its usual player.
  const preferred = kind === "anime" ? stageStreams.find((s) => s.sourceId === "animeSama") : undefined;
  const awaitingPreferred = kind === "anime" && !preferred && plugins.some((p, i) => p.id === "animeSama" && streamQueries[i]?.isLoading);
  const stageCurrent =
    stageStreams.find((s) => s.sourceId === stageSource?.sourceId && s.stream.quality === stageSource?.quality && s.stream.url === stageSource?.url) ??
    // default: a local copy (no network needed), the usual player, an anime's preferred
    // player, the first embedded player the app can download from, another embedded player, else the first stream
    offlineStreams[0] ??
    usual ??
    (awaitingUsual || awaitingPreferred
      ? undefined
      : (preferred ??
        stageStreams.find((s) => s.sourceId === "vidy" && isCapturable(s.stream)) ??
        stageStreams.find((s) => isCapturable(s.stream)) ??
        stageStreams.find((s) => s.stream.type === "iframe") ??
        stageStreams[0]));
  const selectStage = (s: StageStream) => {
    setStageSource({ sourceId: s.sourceId, quality: s.stream.quality, url: s.stream.url });
    setChosenPlayer(playerKey(s));
  };

  const { resumeAt, onProgress, restart } = useWatchTracking({
    item: d,
    episode: episodic ? ep : null,
    next: d && episodic ? nextEpisode(d.seasons, d.totalUnits, ep) : null,
    // A local copy says nothing of the player to use online.
    player: stageCurrent && stageCurrent.sourceId !== OFFLINE ? playerKey(stageCurrent) : lastWatched?.player,
    history,
    playing,
  });
  const resumeTime = resumeAt() ?? 0;

  // A title with a finished download keeps a fresh sheet (also covers downloads made before sheets were kept).
  const hasLocalCopy = (downloads ?? []).some((dl) => dl.status === "completed" && dl.kind === kind && dl.mediaId === id);
  useEffect(() => {
    if (d && !d.offline && hasLocalCopy) void saveOfflineDetails(d).catch(() => {});
  }, [d, hasLocalCopy]);

  const { download, busy: downloading, phase: downloadPhase } = useStreamDownload({ title: d?.title ?? "", kind, mediaId: id, details: d });
  const [downloadQuality] = useDownloadQuality();
  const maxHeight = maxHeightOf(downloadQuality);
  // From the source being watched if it can be saved, else the first one that can:
  // the stream whose picture best fits the chosen quality.
  const savable = onlineStreams.filter((s) => isDownloadable(s.stream));
  const watched = stageCurrent && savable.includes(stageCurrent) ? stageCurrent : undefined;
  const targetSource = (watched ?? savable[0])?.sourceId;
  const downloadTarget = pickByHeight(
    [...(watched ? [watched] : []), ...savable.filter((s) => s !== watched && s.sourceId === targetSource)],
    (s) => s.stream.quality,
    maxHeight,
  );
  const targetQuality = downloadTarget && (heightOf(downloadTarget.stream.quality) ? downloadTarget.stream.quality : maxHeight ? `${maxHeight}p` : "meilleure qualité");
  const alreadyOffline = offlineStreams.length > 0;

  if (settings && !key)
    return (
      <div className="page page--narrow" style={{ paddingTop: 120 }}>
        <KeyMissing source={source} />
      </div>
    );
  if (error) {
    const k = errorKind(error);
    return (
      <div className="page page--narrow" style={{ paddingTop: 120 }}>
        {k === "invalid-key" ? <KeyMissing source={source} invalid /> : <SourceError kind={k} onRetry={() => refetch()} />}
      </div>
    );
  }
  if (isLoading || !d)
    return (
      <div className="page" style={{ paddingTop: 68 }}>
        <Loader />
      </div>
    );

  const play = () => {
    window.scrollTo?.({ top: 0 });
    // The episode goes in the address: finishing it must not move on to the next by itself.
    patchSearch({ play: "1", ...(episodic && { s: String(ep.season), e: String(ep.episode) }) });
  };

  const downloadAction: DownloadAction = {
    busy: downloading,
    disabled: !isTauri() || !downloadTarget || alreadyOffline,
    label: !isTauri()
      ? "Téléchargement disponible dans l'application"
      : alreadyOffline
        ? "Déjà disponible hors ligne"
        : downloadTarget
        ? `Télécharger (${downloadTarget.stream.label ?? downloadTarget.sourceName} · ${targetQuality})`
        : streamsPending
          ? "Recherche d'un flux téléchargeable…"
          : "Aucun flux téléchargeable (les lecteurs intégrés ne peuvent pas être enregistrés)",
    onClick: () => {
      if (!downloadTarget) return;
      void download({
        sourceId: downloadTarget.sourceId,
        stream: downloadTarget.stream,
        // Only sources that serve the chosen episode can label the file with it.
        episode: episodic && EPISODE_AWARE.has(downloadTarget.sourceId) ? ep : undefined,
        maxHeight,
      });
    },
  };

  const info = (
    <>
      {d.poster && <img className="title-hero__poster" src={d.poster} alt="" />}
      <div className="title-hero__body">
        <h1 className="title-hero__title">{d.title}</h1>
        <div className="title-hero__meta">
          <span className="kind">{KIND_LABEL[d.kind]}</span>
          {d.offline && <span className="title-stage__offline">Hors ligne</span>}
          {d.year && <span>{d.year}</span>}
          {d.totalUnits != null && (
            <span>
              {d.totalUnits} {d.kind === "manga" ? "chapitres" : "épisodes"}
              {d.ongoing && " (en cours)"}
            </span>
          )}
          {d.seasons && d.seasons.length > 1 && <span>{d.seasons.length} saisons</span>}
          {d.genres.length > 0 && <span>{d.genres.join(" · ")}</span>}
        </div>
        <Space wrap size={12}>
          {plugins.length > 0 && (
            <button type="button" className="cta cta--primary title-stage__cta" onClick={play} disabled={!stageCurrent && !streamsPending}>
              <Icon name="play" size={20} />
              {!stageCurrent && !streamsPending ? "Aucun lecteur" : `${resumeTime > 0 ? "Reprendre" : episodic ? "Lire" : "Regarder"}${episodic ? ` S${ep.season} É${ep.episode}` : ""}${resumeTime > 0 ? ` à ${formatTime(resumeTime)}` : ""}`}
            </button>
          )}
          {plugins.length > 0 && resumeTime > 0 && (
            <button type="button" className="cta cta--ghost" onClick={() => { restart(); play(); }}>
              Depuis le début
            </button>
          )}
          {plugins.length > 0 && (
            <button
              type="button"
              className="cta cta--ghost"
              onClick={downloadAction.onClick}
              disabled={downloadAction.disabled || downloadAction.busy}
              title={downloadAction.label}
            >
              <Icon name="download" size={20} /> {downloadPhase === "capture" ? "Capture du flux…" : downloading ? "Préparation…" : alreadyOffline ? "Hors ligne ✓" : "Télécharger"}
            </button>
          )}
          {plugins.length > 0 && !alreadyOffline && isTauri() && (
            <DownloadQualitySelect className="title-stage__quality" disabled={downloading} />
          )}
          {d.trailerUrl && (
            <button type="button" className="cta cta--ghost" onClick={() => openExternal(d.trailerUrl!)}>
              Bande-annonce
            </button>
          )}
          <WatchlistButton item={d} total={watchTotal(d)} />
        </Space>
        {d.overview && <p className="title-hero__overview">{d.overview}</p>}
      </div>
    </>
  );

  return (
    <TitleStage
      title={d.title}
      cover={d.backdrop ?? d.poster}
      blurCover={!d.backdrop}
      info={info}
      playing={playing}
      onClose={() => setPlaying(false)}
      streams={stageStreams}
      current={stageCurrent}
      onSelect={selectStage}
      isLoading={streamsPending}
      tracking={{ resumeAt, onProgress }}
      playId={episodic ? `${ep.season}:${ep.episode}` : undefined}
      download={plugins.length > 0 ? downloadAction : undefined}
      downloadOptions={plugins.length > 0 && !alreadyOffline && isTauri() ? <DownloadQualitySelect disabled={downloading} /> : undefined}
      episodes={
        episodic ? (
          <EpisodePicker seasons={d.seasons} totalEpisodes={kind === "anime" ? d.totalUnits : undefined} value={ep} onChange={setEp} />
        ) : undefined
      }
    />
  );
}
