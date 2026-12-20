import { useEffect, useRef, useState } from "react";
import { isAndroid, isTauri } from "../lib/platform";
import { Tag, Button, Progress, Empty, Typography, message, Popconfirm } from "antd";
import { KIND_LABEL, type MediaKind } from "../media/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { deleteOfflineDetails, listOfflineDetails } from "../offline/details";
import { listen } from "@tauri-apps/api/event";
import {
  listDownloads,
  localStream,
  pauseDownload,
  resumeDownload,
  cancelDownload,
  deleteDownload,
  openDownloadFolder,
} from "../api/download";
import { DownloadFolder } from "../components/DownloadFolder";
import { nextEpisode } from "../components/EpisodePicker";
import { useTitleHistory, useWatchTracking } from "../history/useWatchTracking";
import type { MediaDetails } from "../media/types";
import { VideoModal } from "../components/VideoModal";
import type { Download } from "../api/download";
import { Icon } from "../components/Icon";
import { Loader } from "../components/Loader";

const { Title } = Typography;

const STATUS_COLORS: Record<Download["status"], string> = {
  pending: "gray",
  downloading: "blue",
  paused: "orange",
  completed: "green",
  failed: "red",
  cancelled: "volcano",
};

const STATUS_LABELS: Record<Download["status"], string> = {
  pending: "En attente",
  downloading: "Téléchargement",
  paused: "En pause",
  completed: "Terminé",
  failed: "Échec",
  cancelled: "Annulé",
};

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function formatSpeed(bytesPerSec: number | undefined): string {
  if (!bytesPerSec) return "";
  return formatBytes(bytesPerSec) + "/s";
}

/** A download playing from disk; its position is kept when its title is known. */
function DownloadPlayer({ record, sheet, onClose }: { record: Download; sheet?: MediaDetails; onClose: () => void }) {
  const history = useTitleHistory(sheet);
  const episode = record.season != null && record.episode != null ? { season: record.season, episode: record.episode } : null;
  const { resumeAt, onProgress } = useWatchTracking({
    item: sheet,
    episode,
    next: sheet && episode && nextEpisode(sheet.seasons, sheet.totalUnits, episode) || null,
    history,
    playing: true,
  });
  if (sheet && !history) return null; // the position to start at is being read
  return <VideoModal open onClose={onClose} source={localStream(record)} title={record.title} tracking={{ resumeAt, onProgress }} />;
}

export function DownloadsPage() {
  const queryClient = useQueryClient();
  const progressListenerRef = useRef<() => void>(() => {});
  const [playing, setPlaying] = useState<Download | null>(null);
  // Sheets kept for offline viewing: link each download to its title page.
  const { data: sheets } = useQuery({ queryKey: ["offline-details"], queryFn: listOfflineDetails });

  const { data: downloads = [], isLoading, refetch } = useQuery({
    queryKey: ["downloads"],
    queryFn: listDownloads,
    refetchInterval: 5000,
  });

  useEffect(() => {
    const setupListener = async () => {
      const unlisten = await listen<{ id: number; status: Download["status"]; downloaded_bytes: number; total_bytes: number | null; speed_bytes_per_sec: number | null }>("download-progress", (event) => {
        queryClient.setQueryData<Download[]>(["downloads"], (old) => {
          if (!old) return old;
          return old.map((d) =>
            d.id === event.payload.id
              ? {
                  ...d,
                  status: event.payload.status,
                  downloadedBytes: event.payload.downloaded_bytes,
                  totalBytes: event.payload.total_bytes,
                  speed_bytes_per_sec: event.payload.speed_bytes_per_sec ?? undefined,
                }
              : d
          );
        });
      });
      progressListenerRef.current = unlisten;
    };

    setupListener();

    return () => {
      progressListenerRef.current?.();
    };
  }, [queryClient]);

  const renderItem = (record: Download) => {
    const sheet = sheets?.get(`${record.kind}:${record.mediaId}`);
    const episode = record.season != null && record.episode != null ? `?s=${record.season}&e=${record.episode}` : "";
    const percent = record.totalBytes ? (record.downloadedBytes / record.totalBytes) * 100 : 0;
    const status = record.status;
    const isActive = status === "downloading" || status === "pending";
    const isPaused = status === "paused";
    const isFinished = status === "completed" || status === "failed" || status === "cancelled";
    const kindLabel = KIND_LABEL[record.kind as MediaKind] ?? record.kind;

    return (
      <li key={record.id} className="dl-item">
        <div className="dl-item__poster">
          {sheet?.poster ? <img src={sheet.poster} alt="" loading="lazy" /> : <Icon name="download" size={20} />}
        </div>
        <div className="dl-item__body">
          <div className="dl-item__head">
            <span className="dl-item__title">
              {sheet ? <Link to={`/title/${sheet.source}/${sheet.kind}/${sheet.id}${episode}`}>{record.title}</Link> : record.title}
            </span>
            <Tag color={STATUS_COLORS[status]}>{STATUS_LABELS[status]}</Tag>
          </div>
          <span className="dl-item__meta">{[record.source, kindLabel, record.quality].filter(Boolean).join(" · ")}</span>
          {status !== "completed" && (
            <div className="dl-item__progress">
              <Progress
                percent={percent}
                status={status === "failed" || status === "cancelled" ? "exception" : "active"}
                strokeWidth={6}
                showInfo={false}
                size="small"
              />
              <div className="dl-item__bytes">
                <span>
                  {record.totalBytes ? `${formatBytes(record.downloadedBytes)} / ${formatBytes(record.totalBytes)}` : formatBytes(record.downloadedBytes)}
                </span>
                <span>{formatSpeed(record.speed_bytes_per_sec)}</span>
              </div>
            </div>
          )}
          {status === "completed" && (
            <span className="dl-item__bytes">{formatBytes(record.totalBytes ?? record.downloadedBytes)}</span>
          )}
          {status === "failed" && record.error && <p className="dl-item__error">{record.error}</p>}
          <div className="dl-item__actions">
            {isActive && (
              <Button size="small" icon={<Icon name="pause" size={16} />} onClick={() => handlePause(record.id)} disabled={isLoading}>
                Pause
              </Button>
            )}
            {isPaused && (
              <Button size="small" type="primary" icon={<Icon name="play" size={16} />} onClick={() => handleResume(record.id)} disabled={isLoading}>
                Reprendre
              </Button>
            )}
            {!isFinished && (
              <Button size="small" type="text" danger icon={<Icon name="close" size={16} />} onClick={() => handleCancel(record.id)} disabled={isLoading}>
                Annuler
              </Button>
            )}
            {status === "completed" && (
              <Button size="small" type="primary" icon={<Icon name="play" size={16} />} onClick={() => setPlaying(record)}>
                Lire
              </Button>
            )}
            {/* Android keeps downloads in the app's private folder: no file manager can open it. */}
            {status === "completed" && !isAndroid() && (
              <Button size="small" type="text" icon={<Icon name="folder" size={16} />} onClick={() => handleOpenFolder(record.id)} disabled={isLoading}>
                Ouvrir dossier
              </Button>
            )}
            <Popconfirm
              title="Supprimer ce téléchargement ?"
              description={status === "completed" ? "La vidéo sera effacée du disque." : "Les fichiers déjà reçus seront effacés."}
              okText="Supprimer"
              cancelText="Garder"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleDelete(record)}
            >
              <Button size="small" type="text" danger icon={<Icon name="trash" size={16} />} aria-label={`Supprimer ${record.title}`} title="Supprimer" />
            </Popconfirm>
          </div>
        </div>
      </li>
    );
  };

  const handlePause = async (id: number) => {
    try {
      await pauseDownload(id);
      refetch();
      message.success("Téléchargement mis en pause");
    } catch (err) {
      message.error(`Erreur: ${err instanceof Error ? err.message : "Échec de la pause"}`);
    }
  };

  const handleResume = async (id: number) => {
    try {
      await resumeDownload(id);
      refetch();
      message.success("Téléchargement repris");
    } catch (err) {
      message.error(`Erreur: ${err instanceof Error ? err.message : "Échec de la reprise"}`);
    }
  };

  const handleCancel = async (id: number) => {
    try {
      await cancelDownload(id);
      refetch();
      message.success("Téléchargement annulé");
    } catch (err) {
      message.error(`Erreur: ${err instanceof Error ? err.message : "Échec de l'annulation"}`);
    }
  };

  const handleDelete = async (record: Download) => {
    try {
      await deleteDownload(record.id);
      // The title sheet only served this media offline: drop it with its last copy.
      const others = downloads.some((d) => d.id !== record.id && d.kind === record.kind && d.mediaId === record.mediaId);
      if (!others) await deleteOfflineDetails(record.kind, record.mediaId).catch(() => {});
      if (playing?.id === record.id) setPlaying(null);
      await queryClient.invalidateQueries({ queryKey: ["downloads"] });
      void queryClient.invalidateQueries({ queryKey: ["offline-details"] });
      message.success("Téléchargement supprimé");
    } catch (err) {
      message.error(`Suppression impossible : ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleOpenFolder = async (id: number) => {
    try {
      await openDownloadFolder(id);
    } catch (err) {
      message.error(`Erreur: ${err instanceof Error ? err.message : "Impossible d'ouvrir le dossier"}`);
    }
  };

  return (
    <div className="page">
      <Title level={2} style={{ marginBottom: 24 }}>
        Téléchargements
      </Title>

      {isTauri() && !isAndroid() && <DownloadFolder />}

      {isLoading ? (
        <div data-testid="loading-spinner">
          <Loader label="Chargement des téléchargements…" />
        </div>
      ) : downloads.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Aucun téléchargement en cours ou terminé"
          imageStyle={{ height: 60 }}
        />
      ) : (
        <ul className="dl-list">{downloads.map(renderItem)}</ul>
      )}

      {playing && (
        <DownloadPlayer record={playing} sheet={sheets?.get(`${playing.kind}:${playing.mediaId}`)} onClose={() => setPlaying(null)} />
      )}
    </div>
  );
}