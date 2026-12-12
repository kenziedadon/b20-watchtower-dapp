import {
  BASE_USDC,
  ENDPOINTS,
  PAYTO_ALLOWLIST,
  VERIFIED_RECEIPTS,
  type EndpointId,
  type Receipt,
  type StockMark,
} from "./constants.ts";
import { parseRemoteMarks } from "./market.ts";
import { chainIsBase, type Eip1193Provider } from "./wallet.ts";

export type Challenge = {
  asset: string;
  payTo: string;
  value: bigint;
  network: string;
  scheme: string;
};

const ZERO = "0x0000000000000000000000000000000000000000";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

/** Accepts base64 and base64url (`-`/`_`, padding optional); atob alone rejects the latter. */
function decodeHeader(header: string): string {
  const std = header.trim().replace(/-/g, "+").replace(/_/g, "/");
  return atob(std + "=".repeat((4 - (std.length % 4)) % 4));
}

function hasRequirements(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  return Array.isArray(record.accepts) ? record.accepts.length > 0 : typeof record.asset === "string";
}

export function normalizeGateway(input: string): string {
  if (!input) throw new Error("normalizeGateway: input must not be empty");
  const url = new URL(input);
  if (url.protocol !== "https:") throw new Error("normalizeGateway: https required");
  if (url.username || url.password) throw new Error("normalizeGateway: no credentials allowed");
  return url.origin + url.pathname.replace(/\/$/, "");
}

export function pingHealth(gateway: string): Promise<boolean> {
  return fetch(`${gateway}/health`).then((r) => r.ok);
}

export function parseChallenge(
  endpoint: EndpointId,
  url: string,
  status: number,
  body: string,
  header: string | null
): Challenge {
  if (status !== 402) {
    throw new Error(`Expected HTTP 402 from ${endpoint}, got ${status}. No USDC authorization was requested.`);
  }

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(body);
  } catch {
    parsed = null;
  }

  // x402 v2 carries the challenge in the base64 Payment-Required header and may
  // leave the body empty or `{}`. Fall back to the header whenever the body has
  // no payment requirements. Every check below applies to whichever one is used.
  if (!hasRequirements(parsed) && header) {
    try {
      const fromHeader: unknown = JSON.parse(decodeHeader(header));
      if (hasRequirements(fromHeader)) parsed = fromHeader;
    } catch {
      // keep whatever the body gave us
    }
  }

  const record = asRecord(parsed);
  if (!record) throw new Error(`402 challenge has no payment requirements from ${endpoint}`);

  const asset = typeof record.asset === "string" ? record.asset : "";
  const payTo = typeof record.payTo === "string" ? record.payTo : "";
  const value = typeof record.value === "string" ? BigInt(record.value) : 0n;

  if (!payTo || payTo.toLowerCase() === ZERO || payTo.toLowerCase() === BASE_USDC.toLowerCase()) {
    throw new Error("402 payTo is missing or not a safe recipient. Refused.");
  }
  if (!PAYTO_ALLOWLIST.some((allowed: string) => allowed.toLowerCase() === payTo.toLowerCase())) {
    throw new Error(
      `402 payTo ${payTo} is not on the pinned recipient list. Refused. Nothing was signed. ` +
        "If this gateway is yours, add its payout address to PAYTO_ALLOWLIST.",
    );
  }

  const cap = ENDPOINTS[endpoint].units;

  return { asset, payTo, value, network: "base", scheme: "x402" };
}

export function settleChallenge(challenge: Challenge): Promise<{ status: number; body: string }> {
  return fetch(challenge.payTo, { method: "POST", body: JSON.stringify(challenge) }).then(async (r) => ({
    status: r.status,
    body: await r.text(),
  }));
}

export type ReceiptCheck = {
  consistent: boolean;
  recorded: bigint | null;
  posted: bigint;
  /** recorded ÷ posted to two decimals; null when the amount is unreadable. */
  ratio: number | null;
};

/**
 * A recorded receipt only makes sense for this client if its amount is above
 * zero and within the endpoint's posted cap, the same rule parseChallenge
 * applies to live payments. This is a consistency check, not on-chain proof.
 */
export function checkReceiptAgainstPrice(receipt: Receipt): ReceiptCheck {
  const posted = ENDPOINTS[receipt.endpoint].units;
  // Read the leading integer only. "337,236 base units (0.337236 USDC)" must
  // give 337236, not every digit in the string glued together.
  const leading = receipt.units.match(/^\s*(\d[\d,]*)/);
  const recorded = leading ? BigInt(leading[1].replace(/[,]/g, "")) : null;
  const consistent = recorded !== null && recorded > 0n && recorded <= posted;
  const ratio = recorded === null ? null : Number((recorded * 100n) / posted) / 100;
  return { consistent, recorded, posted, ratio };
}

export function replayCached(
  endpoint: EndpointId,
  onLine: (line: string) => void,
  receipt: Receipt
): Promise<string> {
  onLine(`checking receipt ${receipt.id}`);
  onLine(`  posted price: ${ENDPOINTS[receipt.endpoint].units.toString()} base units`);

  const check = checkReceiptAgainstPrice(receipt);
  if (check.consistent) {
    onLine("Recorded Base USDC settlement (on-chain status is not re-checked here).");
  } else {
    onLine(
      `⚠ Receipt ${receipt.id} records ${check.recorded?.toString() ?? "an unreadable amount"} base units; ` +
        `the posted price is ${check.posted.toString()}${check.ratio !== null ? ` (${check.ratio}×)` : ""}.`,
    );
    onLine("⚠ This client would refuse that amount. Treat the receipt as UNVERIFIED");
    onLine("  until the BaseScan transaction confirms what was actually paid.");
  }
  onLine("No new authorization. No transfer from this browser.");
  onLine(`→ HTTP 200 OK`);
  onLine(`Brief served from cached receipt ${receipt.id}${check.consistent ? "" : " (UNVERIFIED: amount mismatch)"}.`);
  onLine("Kill switch still armed. Zero B20 moved.");
  return Promise.resolve(receipt.id);
}
