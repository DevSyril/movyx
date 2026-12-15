import { describe, expect, it } from "vitest";
import { ApiError, ApiKeyError, getJson, type HttpFetch } from "./http";

const respond = (status: number, body: unknown): HttpFetch => async () =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("getJson", () => {
  it("throws ApiKeyError on 401", async () => {
    const err = (await getJson("https://x", { source: "tmdb", fetch: respond(401, {}) }).catch((e: ApiError) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiKeyError);
    expect(err.source).toBe("tmdb");
  });

  it("throws ApiError on 500 with status", async () => {
    const err = (await getJson("https://x", { source: "rawg", fetch: respond(500, {}) }).catch((e: ApiError) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err).not.toBeInstanceOf(ApiKeyError);
    expect(err.status).toBe(500);
  });

  it("returns parsed body on 200", async () => {
    await expect(getJson<{ a: number }>("https://x", { source: "tmdb", fetch: respond(200, { a: 1 }) })).resolves.toEqual({ a: 1 });
  });

  it("turns a rejected fetch into ApiError with status 0", async () => {
    const failing: HttpFetch = async () => { throw new Error("offline"); };
    const err = (await getJson("https://x", { source: "tmdb", fetch: failing }).catch((e: ApiError) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });
});
