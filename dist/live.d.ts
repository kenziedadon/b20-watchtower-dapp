export type DeskMark = {
    ticker: string;
    dex: number;
    nav: number;
};
export type MarksPayload = {
    stocks?: Array<{
        ticker?: unknown;
        dex?: unknown;
        nav?: unknown;
    }>;
    marks?: DeskMark[];
    scannedAt?: string;
};
export type HealthResult = {
    summary: string;
    marks: DeskMark[] | null;
};
export declare const CACHE_TTL_MS = 90000;
export declare const CACHE_KEY = "b20w.desk.v1";
export declare const CACHE_AT_KEY = "b20w.desk.at.v1";
export declare function validateMarksPayload(raw: unknown): DeskMark[] | null;
export declare function normalizeGateway(raw: string): string;
export declare function pingHealth(base: string, opts?: {
    timeoutMs?: number;
}): Promise<HealthResult>;
/** Exponential backoff helper for optional gateway retries (observation-only). */
export declare function withBackoff<T>(fn: () => Promise<T>, attempts?: number, baseMs?: number): Promise<T>;
export type CacheEntry = {
    at: number;
    marks: DeskMark[];
    source: string;
};
export declare function readSessionCache(storage: Pick<Storage, "getItem"> | null, now?: number): CacheEntry | null;
export declare function writeSessionCache(storage: Pick<Storage, "setItem"> | null, marks: DeskMark[], source: string, now?: number): void;
/** Canonical ten used by the free desk (symbol without .b suffix for matching). */
export declare const CORE_TICKERS: readonly ["NVDA", "AAPL", "MSFT", "GOOGL", "AMZN", "META", "TSLA", "MSTR", "SNDK", "SPCX"];
