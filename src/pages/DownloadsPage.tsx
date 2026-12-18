import { useEffect, useRef, useState } from "react";
import { isAndroid } from "../lib/platform";
import { Table, Tag, Button, Space, Progress, Empty, Typography, message, Popconfirm } from "antd";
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

  const columns = [
    {
      title: "Titre",
      dataIndex: "title",
      key: "title",
      width: 300,
      render: (_value: unknown, record: Download) => {
        const sheet = sheets?.get(`${record.kind}:${record.mediaId}`);
        const episode = record.season != null && record.episode != null ? `?s=${record.season}&e=${record.episode}` : "";
        return (
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {sheet?.poster && <img src={sheet.poster} alt="" width={40} height={60} style={{ objectFit: "cover", borderRadius: 4, flex: "none" }} />}
            <div>
              <div style={{ fontWeight: 500 }}>
                {sheet ? <Link to={`/title/${sheet.source}/${sheet.kind}/${sheet.id}${episode}`}>{record.title}</Link> : record.title}
              </div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {record.source} • {record.kind} • {record.quality}
              </Typography.Text>
            </div>
          </div>
        );
      },
    },
    {
      title: "Qualité",
      dataIndex: "quality",
      key: "quality",
      width: 100,
    },
    {
      title: "Progression",
      dataIndex: "progress",
      key: "progress",
      width: 250,
      render: (_value: unknown, record: Download) => {
        const percent = record.totalBytes ? (record.downloadedBytes / record.totalBytes) * 100 : 0;
        const status = record.status;
        return (
          <div style={{ minWidth: 200 }}>
            <Progress
              percent={percent}
              status={status === "completed" ? "success" : status === "failed" ? "exception" : status === "cancelled" ? "exception" : "active"}
              strokeWidth={8}
              showInfo={false}
              size="small"
            />
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontSize: 11 }}>
              <span>
                {record.totalBytes ? `${formatBytes(record.downloadedBytes)} / ${formatBytes(record.totalBytes)}` : formatBytes(record.downloadedBytes)}
              </span>
              <span>{formatSpeed(record.speed_bytes_per_sec)}</span>
            </div>
          </div>
        );
      },
    },
    {
      title: "Statut",
      dataIndex: "status",
      key: "status",
      width: 120,
      render: (_value: unknown, record: Download) => (
        <Tag color={STATUS_COLORS[record.status]}>{STATUS_LABELS[record.status]}</Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 250,
      render: (_value: unknown, record: Download) => {
        const isActive = record.status === "downloading" || record.status === "pending";
        const isPaused = record.status === "paused";
        const isFinished = record.status === "completed" || record.status === "failed" || record.status === "cancelled";

        return (
          <Space size="small" wrap>
            {isActive && (
              <Button
                type="text"
                icon={<Icon name="pause" />}
                onClick={() => handlePause(record.id)}
                disabled={isLoading}
              >
                Pause
              </Button>
            )}
            {isPaused && (
              <Button
                type="primary"
                icon={<Icon name="play" />}
                onClick={() => handleResume(record.id)}
                disabled={isLoading}
              >
                Reprendre
              </Button>
            )}
            {!isFinished && (
              <Button
                type="text"
                danger
                icon={<Icon name="close" />}
                onClick={() => handleCancel(record.id)}
                disabled={isLoading}
              >
                Annuler
              </Button>
            )}
            {record.status === "completed" && (
              <Button type="primary" icon={<Icon name="play" />} onClick={() => setPlaying(record)}>
                Lire
              </Button>
            )}
            {/* Android keeps downloads in the app's private folder: no file manager can open it. */}
            {record.status === "completed" && !isAndroid() && (
              <Button
                type="text"
                icon={<Icon name="folder" />}
                onClick={() => handleOpenFolder(record.id)}
                disabled={isLoading}
              >
                Ouvrir dossier
              </Button>
            )}
            <Popconfirm
              title="Supprimer ce téléchargement ?"
              description={record.status === "completed" ? "La vidéo sera effacée du disque." : "Les fichiers déjà reçus seront effacés."}
              okText="Supprimer"
              cancelText="Garder"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleDelete(record)}
            >
              <Button type="text" danger icon={<Icon name="trash" />} aria-label={`Supprimer ${record.title}`}>
                Supprimer
              </Button>
            </Popconfirm>
            {record.status === "failed" && record.error && (
              <Typography.Text type="secondary" style={{ fontSize: 11 }} title={record.error}>
                {record.error.slice(0, 30)}...
              </Typography.Text>
            )}
          </Space>
        );
      },
    },
  ];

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
        <Table
          dataSource={downloads}
          columns={columns}
          rowKey="id"
          pagination={false}
          bordered
          size="middle"
        />
      )}

      {playing && (
        <VideoModal open onClose={() => setPlaying(null)} source={localStream(playing)} title={playing.title} />
      )}
    </div>
  );
}