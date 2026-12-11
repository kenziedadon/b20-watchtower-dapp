// live.ts — free desk reads + optional live-gateway refresh
// Observation-only. No wallet, no signer, no x402 payment calls.

export type DeskMark = {
  ticker: string;
  dex: number;
  nav: number;
};

export type MarksPayload = {
  stocks?: Array<{ ticker?: unknown; dex?: unknown; nav?: unknown }>;
  marks?: DeskMark[];
  scannedAt?: string;
};

export type HealthResult = {
  summary: string;
  marks: DeskMark[] | null;
};

export const CACHE_TTL_MS = 90_000;
export const CACHE_KEY = "b20w.desk.v1";
export const CACHE_AT_KEY = "b20w.desk.at.v1";

export function validateMarksPayload(raw: unknown): DeskMark[] | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as MarksPayload;
  const list = Array.isArray(body.stocks)
    ? body.stocks
    : Array.isArray(body.marks)
      ? body.marks
      : null;
  if (!list || list.length === 0) return null;
  const out: DeskMark[] = [];
  for (const row of list) {
    if (!row || typeof row !== "object") continue;
    const ticker =
      typeof (row as { ticker?: unknown }).ticker === "string"
        ? String((row as { ticker: string }).ticker).trim()
        : "";
    const dex = Number((row as { dex?: unknown }).dex);
    const nav = Number((row as { nav?: unknown }).nav);
    if (!ticker || !Number.isFinite(dex) || !Number.isFinite(nav) || nav <= 0) continue;
    out.push({ ticker, dex, nav });
    if (out.length >= 10) break;
  }
  return out.length ? out : null;
}

export function normalizeGateway(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Enter a public https tunnel, or stay on desk marks.");
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("That is not a valid URL.");
  }
  if (url.protocol !== "https:") throw new Error("The tunnel must be https.");
  if (url.username || url.password) throw new Error("Strip credentials from the URL.");
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/+$/, "");
}

export async function pingHealth(
  base: string,
  opts: { timeoutMs?: number } = {},
): Promise<HealthResult> {
  const timeoutMs = opts.timeoutMs ?? 8_000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`/health returned HTTP ${res.status}. Desk marks stay active.`);
    }
    let marks: DeskMark[] | null = null;
    try {
      marks = validateMarksPayload(JSON.parse(text));
    } catch {
      marks = null;
    }
    return {
      summary: `GET /health ${res.status} · ${marks ? `${marks.length} marks refreshed` : "ok"}`,
      marks,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Exponential backoff helper for optional gateway retries (observation-only). */
export async function withBackoff<T>(
  fn: () => Promise<T>,
  attempts = 2,
  baseMs = 400,
): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      if (i + 1 < attempts) {
        await new Promise((r) => setTimeout(r, baseMs * Math.pow(2, i)));
      }
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export type CacheEntry = { at: number; marks: DeskMark[]; source: string };

export function readSessionCache(
  storage: Pick<Storage, "getItem"> | null,
  now = Date.now(),
): CacheEntry | null {
  if (!storage) return null;
  try {
    const at = Number(storage.getItem(CACHE_AT_KEY) || 0);
    if (!at || now - at >= CACHE_TTL_MS) return null;
    const raw = storage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { marks?: DeskMark[]; source?: string };
    const marks = validateMarksPayload({ marks: parsed.marks });
    if (!marks) return null;
    return { at, marks, source: parsed.source || "session cache" };
  } catch {
    return null;
  }
}

export function writeSessionCache(
  storage: Pick<Storage, "setItem"> | null,
  marks: DeskMark[],
  source: string,
  now = Date.now(),
): void {
  if (!storage) return;
  try {
    storage.setItem(CACHE_AT_KEY, String(now));
    storage.setItem(CACHE_KEY, JSON.stringify({ marks, source }));
  } catch {
    // private mode / quota — ignore
  }
}

/** Canonical ten used by the free desk (symbol without .b suffix for matching). */
export const CORE_TICKERS = [
  "NVDA",
  "AAPL",
  "MSFT",
  "GOOGL",
  "AMZN",
  "META",
  "TSLA",
  "MSTR",
  "SNDK",
  "SPCX",
] as const;
