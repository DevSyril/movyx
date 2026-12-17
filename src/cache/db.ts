import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { fetch } from "@tauri-apps/plugin-http";
import type { StreamSource } from "../plugins/types";

interface MovyxCache extends DBSchema {
  streams: {
    key: string;
    value: { url: string; data: Uint8Array; headers?: Record<string, string>; timestamp: number; quality?: string; type?: string; referrer?: string };
  };
  manifests: {
    key: string;
    value: { url: string; content: string; timestamp: number };
  };
}

class CacheError extends Error {
  constructor(message: string, public readonly operation: string, public readonly cause?: Error) {
    super(message);
    this.name = "CacheError";
  }
}

let dbPromise: Promise<IDBPDatabase<MovyxCache>> | null = null;

function getDB(): Promise<IDBPDatabase<MovyxCache>> {
  if (!dbPromise) {
    dbPromise = openDB<MovyxCache>("movyx-cache", 1, {
      upgrade(db) {
        db.createObjectStore("streams", { keyPath: "url" });
        db.createObjectStore("manifests", { keyPath: "url" });
      },
    });
  }
  return dbPromise;
}

async function withErrorHandling<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw new CacheError(`IndexedDB ${operation} failed`, operation, error as Error);
  }
}

export const cacheDB = {
  streams: {
    async put(value: MovyxCache["streams"]["value"]): Promise<void> {
      await withErrorHandling("streams.put", async () => {
        const db = await getDB();
        await db.put("streams", value);
      });
    },

    async get(key: string): Promise<MovyxCache["streams"]["value"] | undefined> {
      return withErrorHandling("streams.get", async () => {
        const db = await getDB();
        return db.get("streams", key);
      });
    },

    async delete(key: string): Promise<void> {
      await withErrorHandling("streams.delete", async () => {
        const db = await getDB();
        await db.delete("streams", key);
      });
    },

    async clear(): Promise<void> {
      await withErrorHandling("streams.clear", async () => {
        const db = await getDB();
        await db.clear("streams");
      });
    },

    async getAllKeys(): Promise<string[]> {
      return withErrorHandling("streams.getAllKeys", async () => {
        const db = await getDB();
        return db.getAllKeys("streams");
      });
    },

    async getAll(): Promise<MovyxCache["streams"]["value"][]> {
      return withErrorHandling("streams.getAll", async () => {
        const db = await getDB();
        return db.getAll("streams");
      });
    },
  },

  manifests: {
    async put(value: MovyxCache["manifests"]["value"]): Promise<void> {
      await withErrorHandling("manifests.put", async () => {
        const db = await getDB();
        await db.put("manifests", value);
      });
    },

    async get(key: string): Promise<MovyxCache["manifests"]["value"] | undefined> {
      return withErrorHandling("manifests.get", async () => {
        const db = await getDB();
        return db.get("manifests", key);
      });
    },

    async delete(key: string): Promise<void> {
      await withErrorHandling("manifests.delete", async () => {
        const db = await getDB();
        await db.delete("manifests", key);
      });
    },

    async clear(): Promise<void> {
      await withErrorHandling("manifests.clear", async () => {
        const db = await getDB();
        await db.clear("manifests");
      });
    },

    async getAllKeys(): Promise<string[]> {
      return withErrorHandling("manifests.getAllKeys", async () => {
        const db = await getDB();
        return db.getAllKeys("manifests");
      });
    },

    async getAll(): Promise<MovyxCache["manifests"]["value"][]> {
      return withErrorHandling("manifests.getAll", async () => {
        const db = await getDB();
        return db.getAll("manifests");
      });
    },
  },
};

export async function cacheStream(stream: StreamSource): Promise<void> {
  try {
    const response = await fetch(stream.url, { method: "GET", headers: stream.headers });
    if (!response.ok) {
      throw new Error(`Failed to fetch stream: ${response.statusText}`);
    }
    const data = new Uint8Array(await response.arrayBuffer());
    await cacheDB.streams.put({
      url: stream.url,
      data,
      headers: stream.headers,
      timestamp: Date.now(),
      quality: stream.quality,
      type: stream.type,
      referrer: stream.referrer,
    });
  } catch (error) {
    if (error instanceof CacheError) throw error;
    throw new CacheError(`Failed to cache stream: ${stream.url}`, "cacheStream", error as Error);
  }
}

export async function cacheManifest(url: string, content: string): Promise<void> {
  try {
    await cacheDB.manifests.put({ url, content, timestamp: Date.now() });
  } catch (error) {
    if (error instanceof CacheError) throw error;
    throw new CacheError(`Failed to cache manifest: ${url}`, "cacheManifest", error as Error);
  }
}

export async function getCachedStream(url: string): Promise<{ data: Uint8Array; headers?: Record<string, string>; quality?: string; type?: string; referrer?: string } | undefined> {
  try {
    const entry = await cacheDB.streams.get(url);
    if (!entry) return undefined;
    return { data: entry.data, headers: entry.headers, quality: entry.quality, type: entry.type, referrer: entry.referrer };
  } catch (error) {
    if (error instanceof CacheError) throw error;
    throw new CacheError(`Failed to get cached stream: ${url}`, "getCachedStream", error as Error);
  }
}

export async function getCachedManifest(url: string): Promise<string | undefined> {
  try {
    const entry = await cacheDB.manifests.get(url);
    return entry?.content;
  } catch (error) {
    if (error instanceof CacheError) throw error;
    throw new CacheError(`Failed to get cached manifest: ${url}`, "getCachedManifest", error as Error);
  }
}

export { CacheError };
