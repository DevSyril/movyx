import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { VideoPlayer } from "./VideoPlayer";
import type { StreamSource } from "../plugins/types";

interface MockHlsInstance {
  loadSource: ReturnType<typeof vi.fn>;
  attachMedia: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
}

const mockHlsInstance: MockHlsInstance = {
  loadSource: vi.fn(),
  attachMedia: vi.fn(),
  on: vi.fn(),
  destroy: vi.fn(),
};

interface MockHlsConstructorType {
  new (config: unknown): MockHlsInstance;
  Events: {
    ERROR: string;
    MANIFEST_PARSED: string;
  };
  isSupported: ReturnType<typeof vi.fn>;
  (config: unknown): MockHlsInstance;
  mockClear: () => void;
  mockImplementation: (fn: (this: MockHlsInstance, _config: unknown) => MockHlsInstance) => void;
}

// Create a proper constructor function that can be called with `new`
const MockHlsConstructor = vi.fn(function (this: MockHlsInstance, _config: unknown) {
  return mockHlsInstance;
}) as unknown as MockHlsConstructorType;

// Attach Events and isSupported to the constructor function
MockHlsConstructor.Events = {
  ERROR: "error",
  MANIFEST_PARSED: "manifest_parsed",
};
MockHlsConstructor.isSupported = vi.fn(() => true);

vi.mock("hls.js", () => ({
  default: MockHlsConstructor,
  isSupported: vi.fn(() => true),
  Events: {
    ERROR: "error",
    MANIFEST_PARSED: "manifest_parsed",
  },
}));

describe("VideoPlayer", () => {
  const mockHlsStream: StreamSource = {
    url: "https://example.com/video.m3u8",
    quality: "1080p",
    type: "hls",
    headers: { Referer: "https://example.com" },
    referrer: "https://example.com",
  };

  const mockMp4Stream: StreamSource = {
    url: "https://example.com/video.mp4",
    quality: "720p",
    type: "mp4",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockHlsInstance.loadSource.mockReset();
    mockHlsInstance.attachMedia.mockReset();
    mockHlsInstance.on.mockReset();
    mockHlsInstance.destroy.mockReset();
    MockHlsConstructor.mockClear();
    MockHlsConstructor.isSupported.mockReturnValue(true);
    MockHlsConstructor.mockImplementation(function (this: MockHlsInstance, _config: unknown) {
      return mockHlsInstance;
    });

    // Mock video play/pause methods
    HTMLVideoElement.prototype.play = vi.fn(() => Promise.resolve());
    HTMLVideoElement.prototype.pause = vi.fn();
    HTMLVideoElement.prototype.canPlayType = vi.fn(() => "maybe" as CanPlayTypeResult);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders video element for HLS source", () => {
    const { container } = render(<VideoPlayer source={mockHlsStream} />);
    const video = container.querySelector("video");
    expect(video).toBeInTheDocument();
  });

  it("renders video element for MP4 source", () => {
    const { container } = render(<VideoPlayer source={mockMp4Stream} />);
    const video = container.querySelector("video");
    expect(video).toBeInTheDocument();
  });

  it("sets video src directly for MP4 source", () => {
    const { container } = render(<VideoPlayer source={mockMp4Stream} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    expect(video.src).toBe(mockMp4Stream.url);
  });

  it("initializes hls.js for m3u8 source when Hls.isSupported()", async () => {
    render(<VideoPlayer source={mockHlsStream} />);

    // Wait for the dynamic import to complete and hls.js to be initialized
    await waitFor(() => {
      expect(mockHlsInstance.loadSource).toHaveBeenCalledWith(mockHlsStream.url);
    });
  });

  it("calls onError callback when HLS fatal error occurs", async () => {
    const onError = vi.fn();
    let errorHandler: ((event: string, data: any) => void) | undefined;

    // Capture the error handler synchronously
    mockHlsInstance.on.mockImplementation((event: string, handler: (event: string, data: any) => void) => {
      if (event === "error") {
        errorHandler = handler;
      }
    });

    render(<VideoPlayer source={mockHlsStream} onError={onError} />);

    await waitFor(() => {
      expect(mockHlsInstance.loadSource).toHaveBeenCalled();
    });

    // Ensure errorHandler was captured
    expect(errorHandler).toBeDefined();

    // Simulate fatal HLS error
    act(() => {
      errorHandler!("error", { fatal: true });
    });

    expect(onError).toHaveBeenCalledWith("HLS playback error");
  });

  it("cleans up HLS instance on unmount", async () => {
    const { unmount } = render(<VideoPlayer source={mockHlsStream} />);

    await waitFor(() => {
      expect(mockHlsInstance.loadSource).toHaveBeenCalled();
    });

    unmount();

    expect(mockHlsInstance.destroy).toHaveBeenCalled();
  });

  it("calls onEnded callback when video ends", async () => {
    const onEnded = vi.fn();
    const mockStream: StreamSource = {
      url: "https://example.com/video.mp4",
      quality: "720p",
      type: "mp4",
    };

    const { container } = render(<VideoPlayer source={mockStream} onEnded={onEnded} />);
    const video = container.querySelector("video") as HTMLVideoElement;

    // Simulate ended event
    act(() => {
      video.dispatchEvent(new Event("ended"));
    });

    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it("handles autoplay blocked state for MP4 source", async () => {
    const mockStream: StreamSource = {
      url: "https://example.com/video.mp4",
      quality: "720p",
      type: "mp4",
    };

    // Mock video.play() to reject (autoplay blocked)
    HTMLVideoElement.prototype.play = vi.fn(() => Promise.reject(new Error("Autoplay blocked")));

    render(<VideoPlayer source={mockStream} />);

    await waitFor(() => {
      expect(screen.getByText(/click to play/i)).toBeInTheDocument();
    });

    // Restore play mock
    HTMLVideoElement.prototype.play = vi.fn(() => Promise.resolve());
  });
});
