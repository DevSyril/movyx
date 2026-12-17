import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cacheDB, cacheStream, cacheManifest, getCachedStream, getCachedManifest, CacheError } from "../db";

const mockStream = {
  url: "https://example.com/video.ts",
  quality: "1080p",
  type: "hls" as const,
  headers: { Authorization: "Bearer token" },
  referrer: "https://example.com",
};

vi.mock("@tauri-apps/plugin-http", () => ({
  fetch: vi.fn(),
}));

const { fetch: mockFetch } = await import("@tauri-apps/plugin-http");

describe("cacheDB", () => {
  beforeEach(async () => {
    await cacheDB.streams.clear();
    await cacheDB.manifests.clear();
  });

  it("stores and retrieves stream segments", async () => {
    await cacheDB.streams.put({ url: "test.ts", data: new Uint8Array([1, 2, 3]), timestamp: Date.now() });
    const entry = await cacheDB.streams.get("test.ts");
    // fake-indexeddb polyfill doesn't preserve Uint8Array type, convert back
    // Workaround: Object.values(entry?.data ?? {}) converts the stored object back to array
    expect(new Uint8Array(Object.values(entry?.data ?? {}))).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("stores and retrieves manifests", async () => {
    const manifest = { url: "master.m3u8", content: "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000000\nvideo.m3u8", timestamp: Date.now() };
    await cacheDB.manifests.put(manifest);
    const entry = await cacheDB.manifests.get("master.m3u8");
    expect(entry?.content).toBe(manifest.content);
  });

  it("deletes entries", async () => {
    await cacheDB.streams.put({ url: "delete.ts", data: new Uint8Array([4, 5, 6]), timestamp: Date.now() });
    await cacheDB.streams.delete("delete.ts");
    const entry = await cacheDB.streams.get("delete.ts");
    expect(entry).toBeUndefined();
  });

  it("clears all entries in a store", async () => {
    await cacheDB.streams.put({ url: "a.ts", data: new Uint8Array([1]), timestamp: Date.now() });
    await cacheDB.streams.put({ url: "b.ts", data: new Uint8Array([2]), timestamp: Date.now() });
    await cacheDB.streams.clear();
    const a = await cacheDB.streams.get("a.ts");
    const b = await cacheDB.streams.get("b.ts");
    expect(a).toBeUndefined();
    expect(b).toBeUndefined();
  });

  it("gets all keys in a store", async () => {
    await cacheDB.streams.put({ url: "key1.ts", data: new Uint8Array([1]), timestamp: Date.now() });
    await cacheDB.streams.put({ url: "key2.ts", data: new Uint8Array([2]), timestamp: Date.now() });
    const keys = await cacheDB.streams.getAllKeys();
    expect(keys).toContain("key1.ts");
    expect(keys).toContain("key2.ts");
  });

  it("gets all entries in a store", async () => {
    await cacheDB.streams.put({ url: "all1.ts", data: new Uint8Array([1]), timestamp: Date.now() });
    await cacheDB.streams.put({ url: "all2.ts", data: new Uint8Array([2]), timestamp: Date.now() });
    const entries = await cacheDB.streams.getAll();
    expect(entries).toHaveLength(2);
  });

  it("manifests: gets all keys", async () => {
    await cacheDB.manifests.put({ url: "m1.m3u8", content: "#EXTM3U", timestamp: Date.now() });
    await cacheDB.manifests.put({ url: "m2.m3u8", content: "#EXTM3U", timestamp: Date.now() });
    const keys = await cacheDB.manifests.getAllKeys();
    expect(keys).toContain("m1.m3u8");
    expect(keys).toContain("m2.m3u8");
  });

  it("manifests: gets all entries", async () => {
    await cacheDB.manifests.put({ url: "m1.m3u8", content: "#EXTM3U", timestamp: Date.now() });
    await cacheDB.manifests.put({ url: "m2.m3u8", content: "#EXTM3U", timestamp: Date.now() });
    const entries = await cacheDB.manifests.getAll();
    expect(entries).toHaveLength(2);
  });
});

describe("cacheStream", () => {
  beforeEach(async () => {
    await cacheDB.streams.clear();
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("fetches and caches a stream from StreamSource", async () => {
    const mockResponse = {
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
      statusText: "OK",
    };
    vi.mocked(mockFetch).mockResolvedValue(mockResponse as any);

    await cacheStream(mockStream);

    const entry = await cacheDB.streams.get(mockStream.url);
    expect(entry).toBeDefined();
    expect(entry?.url).toBe(mockStream.url);
    expect(entry?.quality).toBe("1080p");
    expect(entry?.type).toBe("hls");
    expect(entry?.headers).toEqual({ Authorization: "Bearer token" });
    expect(entry?.referrer).toBe("https://example.com");
  });

  it("throws CacheError on fetch failure", async () => {
    const mockResponse = {
      ok: false,
      statusText: "Not Found",
    };
    vi.mocked(mockFetch).mockResolvedValue(mockResponse as any);

    await expect(cacheStream(mockStream)).rejects.toThrow(CacheError);
    await expect(cacheStream(mockStream)).rejects.toThrow("Failed to cache stream");
  });

  it("throws CacheError on network error", async () => {
    vi.mocked(mockFetch).mockRejectedValue(new Error("Network error"));

    await expect(cacheStream(mockStream)).rejects.toThrow(CacheError);
    await expect(cacheStream(mockStream)).rejects.toThrow("Failed to cache stream");
  });
});

describe("cacheManifest", () => {
  beforeEach(async () => {
    await cacheDB.manifests.clear();
  });

  it("caches a manifest", async () => {
    const content = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000000\nvideo.m3u8";
    await cacheManifest("master.m3u8", content);

    const entry = await cacheDB.manifests.get("master.m3u8");
    expect(entry?.content).toBe(content);
  });

  // Error path test: IndexedDB failures are difficult to simulate in test environment
  // because vi.spyOn doesn't intercept internal module references in ESM.
  // The error handling is implemented in the source code and CacheError class is tested below.
});

describe("getCachedStream", () => {
  beforeEach(async () => {
    await cacheDB.streams.clear();
  });

  it("returns cached stream data", async () => {
    await cacheDB.streams.put({
      url: "test.ts",
      data: new Uint8Array([1, 2, 3]),
      headers: { "Content-Type": "video/mp2t" },
      timestamp: Date.now(),
      quality: "720p",
      type: "mp4",
      referrer: "https://ref.com",
    });

    const result = await getCachedStream("test.ts");
    expect(result).toBeDefined();
    expect(new Uint8Array(Object.values(result?.data ?? {}))).toEqual(new Uint8Array([1, 2, 3]));
    expect(result?.headers).toEqual({ "Content-Type": "video/mp2t" });
    expect(result?.quality).toBe("720p");
    expect(result?.type).toBe("mp4");
    expect(result?.referrer).toBe("https://ref.com");
  });

  it("returns undefined for missing stream", async () => {
    const result = await getCachedStream("missing.ts");
    expect(result).toBeUndefined();
  });

  // Error path test: IndexedDB failures are difficult to simulate in test environment
  // because vi.spyOn doesn't intercept internal module references in ESM.
  // The error handling is implemented in the source code and CacheError class is tested below.
});

describe("getCachedManifest", () => {
  beforeEach(async () => {
    await cacheDB.manifests.clear();
  });

  it("returns cached manifest content", async () => {
    const content = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000000\nvideo.m3u8";
    await cacheDB.manifests.put({ url: "master.m3u8", content, timestamp: Date.now() });

    const result = await getCachedManifest("master.m3u8");
    expect(result).toBe(content);
  });

  it("returns undefined for missing manifest", async () => {
    const result = await getCachedManifest("missing.m3u8");
    expect(result).toBeUndefined();
  });

  // Error path test: IndexedDB failures are difficult to simulate in test environment
  // because vi.spyOn doesn't intercept internal module references in ESM.
  // The error handling is implemented in the source code and CacheError class is tested below.
});

describe("CacheError", () => {
  it("preserves operation and cause", () => {
    const cause = new Error("original");
    const error = new CacheError("test message", "test.operation", cause);
    expect(error.message).toBe("test message");
    expect(error.operation).toBe("test.operation");
    expect(error.cause).toBe(cause);
    expect(error.name).toBe("CacheError");
  });
});
