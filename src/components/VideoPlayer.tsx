import { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle, useMemo } from "react";
import type { StreamSource } from "../plugins/types";
import type Hls from "hls.js";
import type { ErrorData, Events } from "hls.js";

interface VideoPlayerProps {
  source: StreamSource;
  autoPlay?: boolean;
  onError?: (error: string) => void;
  onEnded?: () => void;
  /** Fill the parent box instead of keeping a 16:9 ratio. */
  fill?: boolean;
}

interface VideoPlayerHandle {
  play: () => Promise<void>;
  pause: () => void;
  getVideoElement: () => HTMLVideoElement | null;
}

export const VideoPlayer = forwardRef<VideoPlayerHandle, VideoPlayerProps>(
  ({ source, autoPlay = true, onError, onEnded, fill = false }, ref) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hlsRef = useRef<Hls | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [autoplayBlocked, setAutoplayBlocked] = useState(false);

    const headers = useMemo(() => source.headers ?? {}, [source.headers]);
    const referrer = useMemo(() => source.referrer ?? "", [source.referrer]);

    const handleError = useCallback(
      (message: string) => {
        setError(message);
        onError?.(message);
      },
      [onError]
    );

    const attemptPlay = useCallback((video: HTMLVideoElement) => {
      if (!autoPlay) return;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          setAutoplayBlocked(true);
        });
      }
    }, [autoPlay]);

    useImperativeHandle(ref, () => ({
      play: () => videoRef.current?.play() ?? Promise.resolve(),
      pause: () => videoRef.current?.pause(),
      getVideoElement: () => videoRef.current,
    }));

    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;

      video.crossOrigin = "anonymous";

      let hlsInstance: Hls | null = null;

      const cleanup = () => {
        video.pause();
        video.src = "";
        if (hlsInstance) {
          hlsInstance.destroy();
          hlsInstance = null;
        }
        hlsRef.current = null;
      };

      const handleEnded = () => {
        onEnded?.();
      };

      if (source.type === "hls") {
        import("hls.js").then((HlsModule) => {
          const HlsConstructor = HlsModule.default;
          const isSupported = HlsConstructor.isSupported;
          if (isSupported()) {
            hlsInstance = new HlsConstructor({
              xhrSetup: (xhr: XMLHttpRequest) => {
                Object.entries(headers).forEach(([key, value]) => {
                  xhr.setRequestHeader(key, value);
                });
                if (referrer) {
                  xhr.setRequestHeader("Referer", referrer);
                }
              },
            });
            hlsInstance.loadSource(source.url);
            hlsInstance.attachMedia(video);
            hlsRef.current = hlsInstance;

            hlsInstance.on(HlsConstructor.Events.MANIFEST_PARSED, () => {
              attemptPlay(video);
            });

            hlsInstance.on(HlsConstructor.Events.ERROR, (_event: Events.ERROR, data: ErrorData) => {
              if (data.fatal) {
                handleError("HLS playback error");
                cleanup();
              }
            });
          } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
            video.src = source.url;
            attemptPlay(video);
          } else {
            handleError("HLS not supported on this browser");
          }
        });
      } else if (source.type === "mp4") {
        video.src = source.url;
        attemptPlay(video);
      }

      video.addEventListener("ended", handleEnded);

      return () => {
        video.removeEventListener("ended", handleEnded);
        cleanup();
      };
    }, [source.url, source.type, headers, referrer, autoPlay, onEnded, handleError, attemptPlay]);

    return (
      <div style={{ width: "100%", ...(fill ? { height: "100%" } : { aspectRatio: "16/9" }), background: "#000", position: "relative" }}>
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
              cursor: "pointer",
            }}
            onClick={() => videoRef.current?.play()}
            aria-label="Click to play video"
          >
            <p style={{ margin: 0 }}>Click to play</p>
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
            <p style={{ margin: 0 }}>{error}</p>
          </div>
        )}
      </div>
    );
  }
);

VideoPlayer.displayName = "VideoPlayer";