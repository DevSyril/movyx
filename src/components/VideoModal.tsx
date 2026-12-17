import { useEffect, useCallback, useRef } from "react";
import { Modal, Button, Tooltip } from "antd";
import type { StreamSource } from "../plugins/types";
import { VideoPlayer } from "./VideoPlayer";
import { Icon } from "./Icon";

interface VideoModalProps {
  open: boolean;
  onClose: () => void;
  source: StreamSource;
  title?: string;
}

export function VideoModal({ open, onClose, source, title }: VideoModalProps) {
  const videoPlayerRef = useRef<React.ComponentRef<typeof VideoPlayer>>(null);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const video = videoPlayerRef.current?.getVideoElement();
      if (!video) return;

      // Ignore if user is typing in an input
      const target = event.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
        return;
      }

      switch (event.key) {
        case " ":
          event.preventDefault();
          if (video.paused) {
            video.play();
          } else {
            video.pause();
          }
          break;
        case "ArrowLeft":
          event.preventDefault();
          video.currentTime = Math.max(0, video.currentTime - 10);
          break;
        case "ArrowRight":
          event.preventDefault();
          video.currentTime = Math.min(video.duration, video.currentTime + 10);
          break;
        case "f":
        case "F":
          event.preventDefault();
          if (document.fullscreenElement === video) {
            document.exitFullscreen();
          } else {
            video.requestFullscreen();
          }
          break;
        case "Escape":
          onClose();
          break;
      }
    },
    [onClose]
  );

  useEffect(() => {
    if (open) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, handleKeyDown]);

  const handleFullscreenChange = useCallback(() => {
    // Could track fullscreen state if needed
  }, []);

  useEffect(() => {
    const video = videoPlayerRef.current?.getVideoElement();
    if (video) {
      document.addEventListener("fullscreenchange", handleFullscreenChange);
    }
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [handleFullscreenChange]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={title || `${source.quality} - ${source.type.toUpperCase()}`}
      width={900}
      footer={null}
      centered
      destroyOnClose
      keyboard={false}
      style={{ top: 20 }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "16/9",
          background: "#000",
        }}
      >
        <VideoPlayer
          ref={videoPlayerRef}
          source={source}
        />
        <div
          style={{
            position: "absolute",
            bottom: 12,
            right: 12,
            display: "flex",
            gap: 8,
            zIndex: 10,
          }}
        >
          <Tooltip title="Fullscreen (F)">
            <Button
              type="primary"
              shape="circle"
              icon={<Icon name="external" />}
              onClick={() => {
                const video = videoPlayerRef.current?.getVideoElement();
                if (video) {
                  if (document.fullscreenElement === video) {
                    document.exitFullscreen();
                  } else {
                    video.requestFullscreen();
                  }
                }
              }}
              aria-label="Toggle fullscreen"
            />
          </Tooltip>
        </div>
      </div>
    </Modal>
  );
}