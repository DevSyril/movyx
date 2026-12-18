import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MediaDetails } from "../media/types";

const rows = new Map<string, { source: string; kind: string; id: string; data: string }>();
const db = {
  execute: vi.fn(async (_sql: string, p: unknown[]) => {
    const [source, kind, id, data] = p as string[];
    rows.set(`${source}|${kind}|${id}`, { source, kind, id, data });
  }),
  select: vi.fn(async (_sql: string, p?: unknown[]) =>
    p ? [rows.get((p as string[]).join("|"))].filter(Boolean) : [...rows.values()],
  ),
};
vi.mock("../lib/db", () => ({ getDb: async () => db }));

const fetchMock = vi.fn();
vi.mock("../lib/http", () => ({ getDefaultFetch: async () => fetchMock }));

import { listOfflineDetails, loadOfflineDetails, saveOfflineDetails, withOfflineFallback } from "./details";

const dune: MediaDetails = {
  source: "tmdb", kind: "movie", id: "1", title: "Dune", genres: ["SF"], providers: [], externalLinks: [],
  poster: "https://image.tmdb.org/p.jpg", backdrop: "https://image.tmdb.org/b.jpg",
};
const ref = { source: "tmdb" as const, kind: "movie" as const, id: "1" };

describe("offline title sheets", () => {
  beforeEach(() => {
    rows.clear();
    fetchMock.mockReset();
  });

  it("stores the sheet with its images inlined", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("p.jpg")
        ? new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } })
        : new Response("", { status: 404 }),
    );
    await saveOfflineDetails(dune);
    const stored = await loadOfflineDetails(ref);
    expect(stored?.title).toBe("Dune");
    expect(stored?.poster).toBe("data:image/png;base64,AQID");
    expect(stored?.backdrop).toBe("https://image.tmdb.org/b.jpg"); // could not fetch: URL kept
  });

  it("keeps image URLs when the network fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await saveOfflineDetails(dune);
    expect((await loadOfflineDetails(ref))?.poster).toBe("https://image.tmdb.org/p.jpg");
  });

  it("falls back to the stored sheet, flagged offline, only when online fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await saveOfflineDetails(dune);

    expect(await withOfflineFallback(ref, async () => ({ ...dune, title: "Dune (live)" }))).toMatchObject({ title: "Dune (live)" });
    const served = await withOfflineFallback(ref, () => Promise.reject(new TypeError("Failed to fetch")));
    expect(served).toMatchObject({ title: "Dune", offline: true });

    // re-saving a sheet served offline does not persist the flag
    await saveOfflineDetails(served);
    expect((await loadOfflineDetails(ref))?.offline).toBeUndefined();
  });

  it("rethrows the original error when nothing is stored", async () => {
    const error = new Error("clé API invalide");
    await expect(withOfflineFallback(ref, () => Promise.reject(error))).rejects.toBe(error);
  });

  it("lists sheets by kind:id", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await saveOfflineDetails(dune);
    expect([...(await listOfflineDetails()).keys()]).toEqual(["movie:1"]);
  });
});
