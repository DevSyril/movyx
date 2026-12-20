import { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle, useMemo } from "react";
import type { StreamSource } from "../plugins/types";
import type { PlaybackTracking } from "../history/embedded";
import type Hls from "hls.js";
import type { ErrorData, Events } from "hls.js";

interface VideoPlayerProps {
  source: StreamSource;
  autoPlay?: boolean;
  onError?: (error: string) => void;
  onEnded?: () => void;
  /** Fill the parent box instead of keeping a 16:9 ratio. */
  fill?: boolean;
  /** Where to start, and who to tell the position. */
  tracking?: PlaybackTracking;
}

/** Seconds between two position reports. */
const REPORT_EVERY = 5;

interface VideoPlayerHandle {
  play: () => Promise<void>;
  pause: () => void;
  getVideoElement: () => HTMLVideoElement | null;
}

export const VideoPlayer = forwardRef<VideoPlayerHandle, VideoPlayerProps>(
  ({ source, autoPlay = true, onError, onEnded, fill = false, tracking }, ref) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hlsRef = useRef<Hls | null>(null);
    // Read when needed: a new object must not reload the video.
    const trackingRef = useRef(tracking);
    trackingRef.current = tracking;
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

      let reported = -REPORT_EVERY;
      const report = (force: boolean) => {
        const { currentTime: position, duration, ended } = video;
        if (!(duration > 0) || !Number.isFinite(duration)) return;
        if (!force && Math.abs(position - reported) < REPORT_EVERY) return;
        reported = position;
        trackingRef.current?.onProgress({ position, duration, ended });
      };
      const handleLoaded = () => {
        const at = trackingRef.current?.resumeAt() ?? 0;
        if (at > 0 && at < video.duration) video.currentTime = at;
      };
      const handleTime = () => {
        if (!video.seeking) report(false);
      };
      const handlePause = () => report(true);

      video.addEventListener("ended", handleEnded);
      video.addEventListener("loadedmetadata", handleLoaded);
      video.addEventListener("timeupdate", handleTime);
      video.addEventListener("pause", handlePause);

      return () => {
        report(true);
        video.removeEventListener("ended", handleEnded);
        video.removeEventListener("loadedmetadata", handleLoaded);
        video.removeEventListener("timeupdate", handleTime);
        video.removeEventListener("pause", handlePause);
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