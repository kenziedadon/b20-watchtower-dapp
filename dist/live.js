"use strict";
// live.ts — free desk reads + optional live-gateway refresh
// Observation-only. No wallet, no signer, no x402 payment calls.
Object.defineProperty(exports, "__esModule", { value: true });
exports.CORE_TICKERS = exports.CACHE_AT_KEY = exports.CACHE_KEY = exports.CACHE_TTL_MS = void 0;
exports.validateMarksPayload = validateMarksPayload;
exports.normalizeGateway = normalizeGateway;
exports.pingHealth = pingHealth;
exports.withBackoff = withBackoff;
exports.readSessionCache = readSessionCache;
exports.writeSessionCache = writeSessionCache;
exports.CACHE_TTL_MS = 90_000;
exports.CACHE_KEY = "b20w.desk.v1";
exports.CACHE_AT_KEY = "b20w.desk.at.v1";
function validateMarksPayload(raw) {
    if (!raw || typeof raw !== "object")
        return null;
    const body = raw;
    const list = Array.isArray(body.stocks)
        ? body.stocks
        : Array.isArray(body.marks)
            ? body.marks
            : null;
    if (!list || list.length === 0)
        return null;
    const out = [];
    for (const row of list) {
        if (!row || typeof row !== "object")
            continue;
        const ticker = typeof row.ticker === "string"
            ? String(row.ticker).trim()
            : "";
        const dex = Number(row.dex);
        const nav = Number(row.nav);
        if (!ticker || !Number.isFinite(dex) || !Number.isFinite(nav) || nav <= 0)
            continue;
        out.push({ ticker, dex, nav });
        if (out.length >= 10)
            break;
    }
    return out.length ? out : null;
}
function normalizeGateway(raw) {
    const trimmed = raw.trim();
    if (!trimmed)
        throw new Error("Enter a public https tunnel, or stay on desk marks.");
    let url;
    try {
        url = new URL(trimmed);
    }
    catch {
        throw new Error("That is not a valid URL.");
    }
    if (url.protocol !== "https:")
        throw new Error("The tunnel must be https.");
    if (url.username || url.password)
        throw new Error("Strip credentials from the URL.");
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/+$/, "");
}
async function pingHealth(base, opts = {}) {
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
        let marks = null;
        try {
            marks = validateMarksPayload(JSON.parse(text));
        }
        catch {
            marks = null;
        }
        return {
            summary: `GET /health ${res.status} · ${marks ? `${marks.length} marks refreshed` : "ok"}`,
            marks,
        };
    }
    finally {
        clearTimeout(timer);
    }
}
/** Exponential backoff helper for optional gateway retries (observation-only). */
async function withBackoff(fn, attempts = 2, baseMs = 400) {
    let last;
    for (let i = 0; i < attempts; i++) {
        try {
            return await fn();
        }
        catch (err) {
            last = err;
            if (i + 1 < attempts) {
                await new Promise((r) => setTimeout(r, baseMs * Math.pow(2, i)));
            }
        }
    }
    throw last instanceof Error ? last : new Error(String(last));
}
function readSessionCache(storage, now = Date.now()) {
    if (!storage)
        return null;
    try {
        const at = Number(storage.getItem(exports.CACHE_AT_KEY) || 0);
        if (!at || now - at >= exports.CACHE_TTL_MS)
            return null;
        const raw = storage.getItem(exports.CACHE_KEY);
        if (!raw)
            return null;
        const parsed = JSON.parse(raw);
        const marks = validateMarksPayload({ marks: parsed.marks });
        if (!marks)
            return null;
        return { at, marks, source: parsed.source || "session cache" };
    }
    catch {
        return null;
    }
}
function writeSessionCache(storage, marks, source, now = Date.now()) {
    if (!storage)
        return;
    try {
        storage.setItem(exports.CACHE_AT_KEY, String(now));
        storage.setItem(exports.CACHE_KEY, JSON.stringify({ marks, source }));
    }
    catch {
        // private mode / quota — ignore
    }
}
/** Canonical ten used by the free desk (symbol without .b suffix for matching). */
exports.CORE_TICKERS = [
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
];
//# sourceMappingURL=live.js.map