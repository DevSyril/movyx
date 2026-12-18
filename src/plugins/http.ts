import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { isTauri } from '../lib/platform';

const USER_AGENTS: string[] = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
];

const TIMEOUT_MS = 15_000;
const MAX_RETRIES = 3;
const RATE_LIMIT_MS = 2_000;

interface Cookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires?: number;
  httpOnly?: boolean;
  secure?: boolean;
}

class CookieJar {
  private cookies: Map<string, Cookie[]> = new Map();

  setCookie(url: string, cookieHeader: string): void {
    try {
      const urlObj = new URL(url);
      const domain = urlObj.hostname;
      const cookies = cookieHeader.split(',').map(c => c.trim());
      
      for (const cookieStr of cookies) {
        const [nameValue, ...attrs] = cookieStr.split(';').map(s => s.trim());
        const [name, value] = nameValue.split('=');
        if (!name || !value) continue;

        const cookie: Cookie = { name, value, domain, path: '/' };
        for (const attr of attrs) {
          const [key, val] = attr.split('=').map(s => s.trim().toLowerCase());
          if (key === 'path') cookie.path = val;
          else if (key === 'expires') cookie.expires = Date.parse(val);
          else if (key === 'httponly') cookie.httpOnly = true;
          else if (key === 'secure') cookie.secure = true;
        }

        const domainCookies = this.cookies.get(domain) || [];
        domainCookies.push(cookie);
        this.cookies.set(domain, domainCookies);
      }
    } catch {
      // Ignore invalid URLs
    }
  }

  getCookieHeader(url: string): string {
    try {
      const urlObj = new URL(url);
      const domain = urlObj.hostname;
      const path = urlObj.pathname;
      const domainCookies = this.cookies.get(domain) || [];
      
      const now = Date.now();
      const validCookies = domainCookies.filter(c => 
        !c.expires || c.expires > now
      ).filter(c => 
        path.startsWith(c.path)
      );

      return validCookies.map(c => `${c.name}=${c.value}`).join('; ');
    } catch {
      return '';
    }
  }

  clear(): void {
    this.cookies.clear();
  }
}

class RateLimiter {
  private lastRequest: Map<string, number> = new Map();

  async wait(domain: string): Promise<void> {
    const now = Date.now();
    const last = this.lastRequest.get(domain) || 0;
    const elapsed = now - last;
    if (elapsed < RATE_LIMIT_MS) {
      await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_MS - elapsed));
    }
    this.lastRequest.set(domain, Date.now());
  }
}

function getRandomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

let globalFetch: typeof fetch | null = null;

export function setGlobalFetch(fn: typeof fetch | null): void {
  globalFetch = fn;
}

function getFetchFn(): typeof fetch {
  if (globalFetch) return globalFetch;
  // In the app, the native client: no CORS, and it may send Referer / User-Agent.
  if (isTauri()) return tauriFetch;
  if (typeof window !== 'undefined' && window.fetch) return window.fetch.bind(window);
  if (typeof globalThis !== 'undefined' && globalThis.fetch) return globalThis.fetch.bind(globalThis);
  return tauriFetch;
}

export interface PluginHttpOptions {
  pluginId: string;
  baseUrl: string;
}

export class PluginHttpClient {
  private cookieJar = new CookieJar();
  private rateLimiter = new RateLimiter();
  private baseUrl: string;

  constructor(options: PluginHttpOptions) {
    this.baseUrl = options.baseUrl;
  }

  private getDomain(url: string): string {
    try {
      return new URL(url).hostname;
    } catch {
      return this.baseUrl;
    }
  }

  async fetch(url: string, init: RequestInit = {}): Promise<Response> {
    const fullUrl = url.startsWith('http') ? url : `${this.baseUrl}${url}`;
    const domain = this.getDomain(fullUrl);

    await this.rateLimiter.wait(domain);

    const headers: HeadersInit = {
      'User-Agent': getRandomUserAgent(),
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
      'Referer': this.baseUrl,
      ...init.headers,
    };

    const cookieHeader = this.cookieJar.getCookieHeader(fullUrl);
    if (cookieHeader) {
      (headers as Record<string, string>)['Cookie'] = cookieHeader;
    }

    const fetchFn = getFetchFn();
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        const response = await fetchFn(fullUrl, {
          ...init,
          headers,
          signal: controller.signal,
        });

        const setCookies = response.headers.getSetCookie();
        for (const setCookie of setCookies) {
          this.cookieJar.setCookie(fullUrl, setCookie);
        }

        clearTimeout(timer);
        return response;
      } catch (error) {
        clearTimeout(timer);
        lastError = error instanceof Error ? error : new Error(String(error));

        if (attempt < MAX_RETRIES) {
          const backoffMs = Math.pow(2, attempt) * 1000;
          await sleep(backoffMs);
        }
      }
    }

    throw lastError || new Error(`Failed to fetch ${fullUrl} after ${MAX_RETRIES} attempts`);
  }

  async getText(url: string): Promise<string> {
    const response = await this.fetch(url);
    return response.text();
  }

  async getHtml(url: string): Promise<string> {
    return this.getText(url);
  }

  clearCookies(): void {
    this.cookieJar.clear();
  }
}

export function createPluginHttpClient(pluginId: string, baseUrl: string): PluginHttpClient {
  return new PluginHttpClient({ pluginId, baseUrl });
}
