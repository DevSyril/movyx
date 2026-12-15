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
  if (res.status === 401 || res.status === 403) throw new ApiKeyError(opts.source, res.status);
  if (!res.ok) throw new ApiError(opts.source, res.status);
  return (await res.json()) as T;
}

export function errorKind(e: unknown): "invalid-key" | "rate-limit" | "network" {
  if (e instanceof ApiKeyError) return "invalid-key";
  if (e instanceof ApiError && e.status === 429) return "rate-limit";
  return "network";
}
