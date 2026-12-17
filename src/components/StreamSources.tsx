import { useState, useCallback, useEffect, useRef } from "react";
import { Tabs, Button, Tag, Space, Spin, Alert, Typography, Modal } from "antd";
import type { StreamSource } from "../plugins/types";
import { Icon } from "./Icon";

const { Text } = Typography;

const SOURCE_LABELS: Record<string, string> = {
  movySx: "movy.sx",
  animeSama: "anime-sama.tv",
  frenchStream: "french-stream.net",
};

interface StreamSourcesProps {
  streams: StreamSource[] | Record<string, StreamSource[]> | undefined;
  mediaId: string;
  source: string;
  isLoading?: boolean;
  error?: Error | null;
}

export function StreamSources({
  streams,
  mediaId,
  source,
  isLoading = false,
  error = null,
}: StreamSourcesProps) {
  const [activeSource, setActiveSource] = useState<string>(source);
  const [playingStream, setPlayingStream] = useState<{ stream: StreamSource; sourceName: string } | null>(null);

  const handlePlay = useCallback((stream: StreamSource, sourceName: string) => {
    setPlayingStream({ stream, sourceName });
  }, []);

  const handleDownload = useCallback(async (stream: StreamSource, sourceName: string) => {
    try {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const { fetch } = await import("@tauri-apps/plugin-http");
      
      const filePath = await save({
        defaultPath: `${mediaId}-${sourceName}-${stream.quality}.${stream.type === "hls" ? "m3u8" : "mp4"}`,
        filters: [{ name: "Video", extensions: [stream.type === "hls" ? "m3u8" : "mp4"] }],
      });

      if (!filePath) return;

      const response = await fetch(stream.url, {
        method: "GET",
        headers: stream.headers,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      const { writeFile } = await import("@tauri-apps/plugin-fs");
      await writeFile(filePath, new Uint8Array(arrayBuffer));
    } catch (err) {
      console.error("Download failed:", err);
      alert(`Échec du téléchargement: ${err instanceof Error ? err.message : "Erreur inconnue"}`);
    }
  }, [mediaId]);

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

  const streamsBySource: Record<string, StreamSource[]> = Array.isArray(streams)
    ? { [source]: streams }
    : streams;

  const sourceKeys = Object.keys(streamsBySource);

  if (sourceKeys.length === 0) {
    return <Text type="secondary" style={{ textAlign: "center", padding: 32 }}>Aucun flux trouvé</Text>;
  }

  if (!sourceKeys.includes(activeSource)) {
    setActiveSource(sourceKeys[0]);
  }

  const renderStreamItem = (stream: StreamSource, sourceName: string) => (
    <Space key={stream.url} style={{ width: "100%", alignItems: "center" }} wrap>
      <Tag color={stream.type === "hls" ? "blue" : stream.type === "mp4" ? "green" : "purple"}>
        {stream.quality}
      </Tag>
      <Tag color="gray">{stream.type.toUpperCase()}</Tag>
      <Button
        type="primary"
        onClick={() => handlePlay(stream, sourceName)}
        icon={<Icon name="play" />}
      >
        Lire {stream.quality}
      </Button>
      <Button
        onClick={() => handleDownload(stream, sourceName)}
        icon={<Icon name="download" />}
      >
        Télécharger {stream.quality}
      </Button>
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

  return (
    <>
      <Tabs
        defaultActiveKey={activeSource}
        onChange={setActiveSource}
        items={sourceKeys.map((key) => ({
          key,
          label: SOURCE_LABELS[key] || key,
          children: streamsBySource[key].length === 0 ? (
            <Text type="secondary" style={{ padding: 16, display: "block" }}>
              Aucun flux disponible pour cette source
            </Text>
          ) : (
            <Space direction="vertical" style={{ width: "100%", marginTop: 16 }}>
              {streamsBySource[key].map((stream) => renderStreamItem(stream, key))}
            </Space>
          ),
        }))}
      />

      <Modal
        open={!!playingStream}
        onOk={() => setPlayingStream(null)}
        onCancel={() => setPlayingStream(null)}
        title={`${playingStream?.sourceName} - ${playingStream?.stream.quality}`}
        width={800}
        footer={null}
        centered
        destroyOnClose
      >
        {playingStream && <VideoPlayer stream={playingStream.stream} />}
      </Modal>
    </>
  );
}

function VideoPlayer({ stream }: { stream: StreamSource }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.crossOrigin = "anonymous";
    video.src = stream.url;

    let hlsInstance: any = null;

    if (stream.type === "hls") {
      import("hls.js").then((Hls) => {
        if (Hls.default.isSupported()) {
          hlsInstance = new Hls.default({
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
          hlsInstance.on(Hls.default.Events.ERROR, (_event: any, data: any) => {
            if (data.fatal) {
              setError("Erreur de lecture HLS");
              hlsInstance.destroy();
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
      // Autoplay prevented, user will need to click play
    });

    return () => {
      video.pause();
      video.src = "";
      if (hlsInstance) {
        hlsInstance.destroy();
      }
    };
  }, [stream.url, stream.type, stream.headers, stream.referrer]);

  return (
    <div style={{ width: "100%", aspectRatio: "16/9", background: "#000", position: "relative" }}>
      <video
        ref={videoRef}
        controls
        style={{ width: "100%", height: "100%" }}
        playsInline
      />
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