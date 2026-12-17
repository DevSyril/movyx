import { openDB, type DBSchema, type IDBPDatabase } from "idb";

interface MovyxCache extends DBSchema {
  streams: {
    key: string;
    value: { url: string; data: Uint8Array; headers?: Record<string, string>; timestamp: number };
  };
  manifests: {
    key: string;
    value: { url: string; content: string; timestamp: number };
  };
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

export const cacheDB = {
  streams: {
    async put(value: MovyxCache["streams"]["value"]): Promise<void> {
      const db = await getDB();
      await db.put("streams", value);
    },

    async get(key: string): Promise<MovyxCache["streams"]["value"] | undefined> {
      const db = await getDB();
      return db.get("streams", key);
    },

    async delete(key: string): Promise<void> {
      const db = await getDB();
      await db.delete("streams", key);
    },

    async clear(): Promise<void> {
      const db = await getDB();
      await db.clear("streams");
    },

    async getAllKeys(): Promise<string[]> {
      const db = await getDB();
      return db.getAllKeys("streams");
    },

    async getAll(): Promise<MovyxCache["streams"]["value"][]> {
      const db = await getDB();
      return db.getAll("streams");
    },
  },

  manifests: {
    async put(value: MovyxCache["manifests"]["value"]): Promise<void> {
      const db = await getDB();
      await db.put("manifests", value);
    },

    async get(key: string): Promise<MovyxCache["manifests"]["value"] | undefined> {
      const db = await getDB();
      return db.get("manifests", key);
    },

    async delete(key: string): Promise<void> {
      const db = await getDB();
      await db.delete("manifests", key);
    },

    async clear(): Promise<void> {
      const db = await getDB();
      await db.clear("manifests");
    },

    async getAllKeys(): Promise<string[]> {
      const db = await getDB();
      return db.getAllKeys("manifests");
    },

    async getAll(): Promise<MovyxCache["manifests"]["value"][]> {
      const db = await getDB();
      return db.getAll("manifests");
    },
  },
};

export async function cacheStream(
  url: string,
  headers?: Record<string, string>,
): Promise<void> {
  const { fetch } = await import("@tauri-apps/plugin-http");
  const response = await fetch(url, { method: "GET", headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch stream: ${response.statusText}`);
  }
  const data = new Uint8Array(await response.arrayBuffer());
  await cacheDB.streams.put({ url, data, headers, timestamp: Date.now() });
}

export async function cacheManifest(url: string, content: string): Promise<void> {
  await cacheDB.manifests.put({ url, content, timestamp: Date.now() });
}

export async function getCachedStream(url: string): Promise<{ data: Uint8Array; headers?: Record<string, string> } | undefined> {
  const entry = await cacheDB.streams.get(url);
  if (!entry) return undefined;
  return { data: entry.data, headers: entry.headers };
}

export async function getCachedManifest(url: string): Promise<string | undefined> {
  const entry = await cacheDB.manifests.get(url);
  return entry?.content;
}