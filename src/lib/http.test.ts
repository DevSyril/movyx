import { describe, expect, it } from "vitest";
import { ApiError, ApiKeyError, errorKind, getJson, type HttpFetch } from "./http";

const respond = (status: number, body: unknown): HttpFetch => async () =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("getJson", () => {
  it("throws ApiKeyError on 401", async () => {
    const err = (await getJson("https://x", { source: "tmdb", fetch: respond(401, {}) }).catch((e: ApiError) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiKeyError);
    expect(err.source).toBe("tmdb");
  });

  it("throws ApiError on 500 with status", async () => {
    const err = (await getJson("https://x", { source: "anilist", fetch: respond(500, {}) }).catch((e: ApiError) => e)) as ApiError;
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

describe("per-source error classification", () => {
  const body = (status: number, b: unknown): HttpFetch => async () => new Response(JSON.stringify(b), { status });

  it("football 400 invalid token is ApiKeyError", async () => {
    const err = (await getJson("https://x", { source: "football", fetch: body(400, { message: "Your API token is invalid.", errorCode: 400 }) }).catch((e: ApiError) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiKeyError);
  });

  it("football 400 other reason stays ApiError", async () => {
    const err = (await getJson("https://x", { source: "football", fetch: body(400, { message: "Bad dateFrom" }) }).catch((e: ApiError) => e)) as ApiError;
    expect(err).not.toBeInstanceOf(ApiKeyError);
  });

  it("anilist 403 is never ApiKeyError", async () => {
    const err = (await getJson("https://x", { source: "anilist", fetch: body(403, { errors: [{ message: "API disabled" }] }) }).catch((e: ApiError) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err).not.toBeInstanceOf(ApiKeyError);
  });

  it("404 maps to not-found kind", async () => {
    const err = await getJson("https://x", { source: "anilist", fetch: body(404, { errors: [{ message: "Not Found." }] }) }).catch((e: ApiError) => e);
    expect(errorKind(err)).toBe("not-found");
  });
});
