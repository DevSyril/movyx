import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { StreamSources } from "./StreamSources";
import type { StreamSource } from "../plugins/types";

const mockStreams: StreamSource[] = [
  { url: "https://example.com/video.m3u8", quality: "1080p", type: "hls", headers: { Referer: "..." } },
  { url: "https://example.com/video.mp4", quality: "720p", type: "mp4" },
];

vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-http", () => ({
  __esModule: true,
  default: {
    fetch: vi.fn(),
  },
}));

describe("StreamSources", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders play and download buttons per stream", () => {
    render(
      <StreamSources
        streams={mockStreams}
        mediaId="123"
        mediaTitle="Test Anime"
        mediaKind="anime"
        source="movySx"
      />
    );
    expect(screen.getByRole("button", { name: /lire 1080p/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /télécharger 720p/i })).toBeInTheDocument();
  });

  it("groups streams by source with tabs", () => {
    const multiSourceStreams = {
      movySx: [
        { url: "https://movy.sx/video.m3u8", quality: "1080p", type: "hls" as const },
      ],
      animeSama: [
        { url: "https://anime-sama.tv/video.mp4", quality: "720p", type: "mp4" as const },
      ],
      frenchStream: [
        { url: "https://french-stream.net/video.m3u8", quality: "480p", type: "hls" as const },
      ],
    };

    render(
      <StreamSources
        streams={multiSourceStreams}
        mediaId="123"
        mediaTitle="Test Anime"
        mediaKind="anime"
        source="movySx"
      />
    );

    expect(screen.getByRole("tab", { name: /movy\.sx/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /anime-sama/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /french-stream/i })).toBeInTheDocument();
  });

  it("shows loading state when streams are loading", () => {
    render(
      <StreamSources
        streams={undefined}
        mediaId="123"
        mediaTitle="Test Anime"
        mediaKind="anime"
        source="movySx"
        isLoading={true}
      />
    );
    expect(screen.getByText(/chargement/i)).toBeInTheDocument();
  });

  it("shows error state when streams fail to load", () => {
    render(
      <StreamSources
        streams={[]}
        mediaId="123"
        mediaTitle="Test Anime"
        mediaKind="anime"
        source="movySx"
        error={new Error("Failed to fetch")}
      />
    );
    expect(screen.getByText(/erreur/i)).toBeInTheDocument();
  });
});