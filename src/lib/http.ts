import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import type { Source } from "../media/types";

export type HttpFetch = (url: string, init?: RequestInit) => Promise<Response>;

export const defaultFetch: HttpFetch = (url, init) => tauriFetch(url, init);

export class ApiError extends Error {
  constructor(
    public source: Source,
    public status: number,
    message?: string,
  ) {
    super(message ?? `${source}: HTTP ${status}`);
    this.name = "ApiError";
  }
}

export class ApiKeyError extends ApiError {
  constructor(source: Source, status = 401) {
    super(source, status, `${source}: clé API invalide`);
    this.name = "ApiKeyError";
  }
}

const TIMEOUT_MS = 15_000;

export async function getJson<T>(
  url: string,
  opts: { source: Source; fetch?: HttpFetch; init?: RequestInit },
): Promise<T> {
  const doFetch = opts.fetch ?? defaultFetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await doFetch(url, { ...opts.init, signal: controller.signal });
  } catch (e) {
    throw new ApiError(opts.source, 0, e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const message = await errorMessage(res);
    if (isKeyError(opts.source, res.status, message)) throw new ApiKeyError(opts.source, res.status);
    throw new ApiError(opts.source, res.status, message);
  }
  return (await res.json()) as T;
}

async function errorMessage(res: Response): Promise<string | undefined> {
  try {
    const b = (await res.json()) as { message?: string; status_message?: string; detail?: string; errors?: { message?: string }[] };
    return b.message ?? b.status_message ?? b.detail ?? b.errors?.[0]?.message;
  } catch {
    return undefined;
  }
}

/** Which responses mean "your API key is wrong", per source. */
function isKeyError(source: Source, status: number, message?: string): boolean {
  if (source === "anilist") return false; // AniList has no key.
  if (status === 401 || status === 403) return true;
  // football-data.org answers a bad X-Auth-Token with 400 "Your API token is invalid."
  return source === "football" && status === 400 && /token/i.test(message ?? "");
}

export type ErrorKind = "invalid-key" | "rate-limit" | "not-found" | "network";
export type FetchErrorKind = Exclude<ErrorKind, "invalid-key">;

export function errorKind(e: unknown): ErrorKind {
  if (e instanceof ApiKeyError) return "invalid-key";
  if (e instanceof ApiError && e.status === 429) return "rate-limit";
  if (e instanceof ApiError && e.status === 404) return "not-found";
  return "network";
}
