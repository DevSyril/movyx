import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { Tabs, Button, Space, Spin, Alert, Typography, Modal, message } from "antd";
import type { StreamSource } from "../plugins/types";
import type { MediaKind } from "../media/types";
import type Hls from "hls.js";
import { Icon } from "./Icon";
import { downloadMedia } from "../api/download";
import { openExternal } from "./ExternalLink";
import { isTauri } from "../lib/platform";

const { Text } = Typography;

const SOURCE_LABELS: Record<string, string> = {
  movySx: "movy.sx",
  animeSama: "anime-sama.tv",
  frenchStream: "french-stream.net",
  vidy: "vidy.st",
};


const DETAIL_PATHS: Record<string, (id: string, kind: MediaKind) => string> = {
  movySx: (id, kind) => `/${kind === 'tv' ? 'serie' : 'film'}/${id}`,
  animeSama: (id, _kind) => `/anime/${id}`,
  frenchStream: (id, kind) => `/${kind === 'tv' ? 'serie' : 'film'}/${id}`,
};

interface PluginInfo {
  id: string;
  name: string;
  baseUrl: string;
}

interface StreamSourcesProps {
  streams: StreamSource[] | Record<string, StreamSource[]> | undefined;
  mediaId: string;
  mediaTitle: string;
  mediaKind: MediaKind;
  source?: string;
  isLoading?: boolean;
  error?: Error | null;
  plugins?: PluginInfo[];
  /** When set, embeddable (iframe) streams are handed to this instead of opening the modal. */
  onPlayEmbed?: (stream: StreamSource, sourceName: string) => void;
}

export function StreamSources({
  streams,
  mediaId,
  mediaTitle,
  mediaKind,
  source,
  isLoading = false,
  error = null,
  plugins,
  onPlayEmbed,
}: StreamSourcesProps) {
  const [activeSource, setActiveSource] = useState<string>("");
  const [playingStream, setPlayingStream] = useState<{ stream: StreamSource; sourceName: string } | null>(null);

  const handlePlay = useCallback((stream: StreamSource, sourceName: string) => {
    if (stream.type === "iframe" && onPlayEmbed) onPlayEmbed(stream, sourceName);
    else setPlayingStream({ stream, sourceName });
  }, [onPlayEmbed]);

  const handleDownload = useCallback(async (stream: StreamSource, sourceName: string) => {
    try {
      const { save } = await import("@tauri-apps/plugin-dialog");
      
      const filePath = await save({
        defaultPath: `${mediaTitle}-${sourceName}-${stream.quality}.${stream.type === "hls" ? "m3u8" : "mp4"}`,
        filters: [{ name: "Video", extensions: [stream.type === "hls" ? "m3u8" : "mp4"] }],
      });

      if (!filePath) return;

      await downloadMedia({
        url: stream.url,
        dest: filePath,
        headers: stream.headers,
        referrer: stream.referrer,
        source: sourceName,
        kind: mediaKind,
        mediaId,
        title: mediaTitle,
        quality: stream.quality,
      });

      message.success("Téléchargement démarré");
    } catch (err) {
      console.error("Download failed:", err);
      message.error(`Échec du téléchargement: ${err instanceof Error ? err.message : "Erreur inconnue"}`);
    }
  }, [mediaTitle, mediaKind, mediaId]);

  const streamsBySource: Record<string, StreamSource[]> = useMemo(() => {
    if (!streams) return {};
    return Array.isArray(streams)
      ? (source ? { [source]: streams } : { default: streams })
      : streams;
  }, [streams, source]);

  const sourceKeys = Object.keys(streamsBySource);

  useEffect(() => {
    if (sourceKeys.length > 0 && (!activeSource || !sourceKeys.includes(activeSource))) {
      setActiveSource(sourceKeys[0]);
    }
  }, [sourceKeys, activeSource]);

  const renderStreamItem = (stream: StreamSource, sourceName: string) => (
    <Space key={stream.url} style={{ width: "100%", alignItems: "center" }} wrap>
      {!stream.error && (
        <Button
          type="primary"
          onClick={() => handlePlay(stream, sourceName)}
          icon={<Icon name="play" />}
        >
          Lire {stream.quality}
        </Button>
      )}
      {stream.error && (
        <Button
          onClick={() => openExternal(stream.url)}
          icon={<Icon name="external" />}
        >
          Ouvrir dans le navigateur
        </Button>
      )}
      <span className="fine">{stream.label ?? (stream.type === "iframe" ? "Lecteur intégré" : stream.type.toUpperCase())}</span>
      {stream.type !== "iframe" && !stream.error && (
        <Button
          onClick={() => handleDownload(stream, sourceName)}
          icon={<Icon name="download" />}
        >
          Télécharger {stream.quality}
        </Button>
      )}
      {stream.error && (
        <Alert
          message={stream.error.message}
          type="warning"
          showIcon
          style={{ width: "100%", marginTop: 8 }}
        />
      )}
    </Space>
  );

  const tabsItems = useMemo(() => sourceKeys.map((key) => {
    const plugin = plugins?.find((p) => p.id === key);
    const hasStreams = streamsBySource[key].length > 0;
    
    return {
      key,
      label: SOURCE_LABELS[key] || key,
      children: hasStreams ? (
        <Space direction="vertical" style={{ width: "100%", marginTop: 16 }}>
          {streamsBySource[key].map((stream) => renderStreamItem(stream, key))}
        </Space>
      ) : (
        <Space direction="vertical" style={{ width: "100%", marginTop: 16, alignItems: "flex-start" }}>
          <Text type="secondary" style={{ padding: 16, display: "block" }}>
            Aucun flux disponible pour cette source
          </Text>
          {plugin && DETAIL_PATHS[key] && (
            <Button
              onClick={() => openExternal(`${plugin.baseUrl}${DETAIL_PATHS[key](mediaId, mediaKind)}`)}
              icon={<Icon name="external" />}
            >
              Ouvrir dans le navigateur
            </Button>
          )}
        </Space>
      ),
    };
  }), [sourceKeys, streamsBySource, plugins, mediaId, mediaKind]);

  if (isLoading) {
    return (
      <div style={{ padding: 32, textAlign: "center" }}>
        <Spin size="large" />
        <Text type="secondary" style={{ marginTop: 16, display: "block" }}>
          Chargement des sources...
        </Text>
      </div>
    );
  }

  if (error) {
    return (
      <Alert
        message="Erreur de chargement"
        description={error.message}
        type="error"
        showIcon
        style={{ marginBottom: 16 }}
      />
    );
  }

  if (!streams) {
    return <Text type="secondary" style={{ textAlign: "center", padding: 32 }}>Aucune source disponible</Text>;
  }

  if (sourceKeys.length === 0) {
    if (!isTauri()) {
      return (
        <Alert
          message="Sources de scraping indisponibles dans le navigateur"
          description="Les sources movy.sx, anime-sama.tv et french-stream.net nécessitent l'application Tauri (bypass CORS). Installe l'app desktop ou utilise la source Vidy (iframe)."
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />
      );
    }
    return <Text type="secondary" style={{ textAlign: "center", padding: 32 }}>Aucun flux trouvé</Text>;
  }

  return (
    <>
      <Tabs
        defaultActiveKey={activeSource}
        onChange={setActiveSource}
        items={tabsItems}
      />

      <Modal
        open={!!playingStream}
        onOk={() => setPlayingStream(null)}
        onCancel={() => setPlayingStream(null)}
        title={`${playingStream?.sourceName} - ${playingStream?.stream.label ?? playingStream?.stream.quality}`}
        width={800}
        footer={null}
        centered
        destroyOnHidden
      >
        {playingStream && <VideoPlayer stream={playingStream.stream} />}
      </Modal>
    </>
  );
}

function VideoPlayer({ stream }: { stream: StreamSource }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [iframeError, setIframeError] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  useEffect(() => {
    if (stream.type === "iframe") return;

    const video = videoRef.current;
    if (!video) return;

    video.crossOrigin = "anonymous";
    video.src = stream.url;

    let hlsInstance: Hls | null = null;

    if (stream.type === "hls") {
      import("hls.js").then((HlsModule) => {
        const Hls = HlsModule.default;
        if (Hls.isSupported()) {
          hlsInstance = new Hls({
            xhrSetup: (xhr: XMLHttpRequest) => {
              if (stream.headers) {
                Object.entries(stream.headers).forEach(([key, value]) => {
                  xhr.setRequestHeader(key, value);
                });
              }
              if (stream.referrer) {
                xhr.setRequestHeader("Referer", stream.referrer);
              }
            },
          });
          hlsInstance.loadSource(stream.url);
          hlsInstance.attachMedia(video);
          hlsInstance.on(Hls.Events.ERROR, (_event: any, data: any) => {
            if (data.fatal) {
              setError("Erreur de lecture HLS");
              hlsInstance?.destroy();
            }
          });
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = stream.url;
        } else {
          setError("HLS non supporté sur ce navigateur");
        }
      });
    }

    video.play().catch(() => {
      setAutoplayBlocked(true);
    });

    return () => {
      video.pause();
      video.src = "";
      if (hlsInstance) {
        hlsInstance.destroy();
      }
    };
  }, [stream.url, stream.type, stream.headers, stream.referrer]);

  if (stream.type === "iframe") {
    return (
      <div style={{ width: "100%", aspectRatio: "16/9", background: "#000", position: "relative" }}>
        <iframe
          ref={iframeRef}
          src={stream.url}
          referrerPolicy={stream.noReferrer ? "no-referrer" : undefined}
          allow="encrypted-media; autoplay *; fullscreen *"
          allowFullScreen
          style={{ width: "100%", height: "100%", border: "none" }}
          onError={() => setIframeError("Le lecteur intégré n'a pas pu se charger.")}
          onLoad={() => setIframeError(null)}
        />
        {iframeError && (
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(0,0,0,0.8)",
              color: "white",
              padding: 24,
              flexDirection: "column",
              gap: 12,
            }}
          >
            <Text type="secondary" style={{ textAlign: "center" }}>{iframeError}</Text>
            <Button
              onClick={() => openExternal(stream.url)}
              icon={<Icon name="external" />}
            >
              Ouvrir dans le navigateur
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ width: "100%", aspectRatio: "16/9", background: "#000", position: "relative" }}>
      <video
        ref={videoRef}
        controls
        style={{ width: "100%", height: "100%" }}
        playsInline
      />
      {autoplayBlocked && (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.5)",
            color: "white",
            padding: 24,
            pointerEvents: "none",
          }}
        >
          <Text type="secondary">Cliquez sur play pour démarrer</Text>
        </div>
      )}
      {error && (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.8)",
            color: "white",
            padding: 24,
          }}
        >
          <Alert message={error} type="error" showIcon />
        </div>
      )}
    </div>
  );
}