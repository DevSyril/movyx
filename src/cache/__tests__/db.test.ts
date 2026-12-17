import { describe, expect, it } from "vitest";
import { cacheDB } from "../db";

describe("cacheDB", () => {
  it("stores and retrieves stream segments", async () => {
    await cacheDB.streams.put({ url: "test.ts", data: new Uint8Array([1, 2, 3]), timestamp: Date.now() });
    const entry = await cacheDB.streams.get("test.ts");
    // fake-indexeddb polyfill doesn't preserve Uint8Array type, convert back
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
});