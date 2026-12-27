import {
  BASE_USDC,
  ENDPOINTS,
  PAYTO_ALLOWLIST,
  VERIFIED_RECEIPTS,
  X402_ASSET_NAME,
  X402_ASSET_VERSION,
  X402_NETWORK,
  X402_SCHEME,
  X402_VERSION,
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
  /** x402 protocol version of the challenge; defaults to 1 for legacy flat bodies. */
  x402Version: number;
  /** True when parsed from the spec `accepts[]` shape rather than flat fields. */
  fromAccepts: boolean;
  maxTimeoutSeconds: number | null;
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

  const fromAccepts = Array.isArray(record.accepts) && record.accepts.length > 0;
  const offer = fromAccepts
    ? pickAcceptOffer(record.accepts, BASE_USDC, X402_NETWORK)
    : record;
  if (!offer) {
    // Surface a precise refusal when an exact/eip155:8453 offer exists but names
    // a different asset, instead of a generic "no acceptable offer".
    const other = firstExactOfferOnNetwork(record.accepts, X402_NETWORK);
    if (other && typeof other.asset === "string" && other.asset) {
      throw new Error(
        `402 challenge names asset ${other.asset}; only Base USDC (${BASE_USDC}) is authorized. Refused.`,
      );
    }
    throw new Error(
      `402 challenge has no acceptable x402 offer for USDC on ${X402_NETWORK} from ${endpoint}`,
    );
  }

  const asset = typeof offer.asset === "string" ? offer.asset : "";
  const payTo = typeof offer.payTo === "string" ? offer.payTo : "";
  const amountRaw =
    typeof offer.amount === "string"
      ? offer.amount
      : typeof offer.value === "string"
        ? offer.value
        : "";
  const value = amountRaw ? BigInt(amountRaw) : 0n;
  const x402Version = typeof record.x402Version === "number" ? record.x402Version : X402_VERSION;
  const maxTimeoutSeconds =
    typeof offer.maxTimeoutSeconds === "number" ? offer.maxTimeoutSeconds : null;

  if (!asset || asset.toLowerCase() !== BASE_USDC.toLowerCase()) {
    throw new Error(
      `402 challenge names asset ${asset || "(none)"}; only Base USDC (${BASE_USDC}) is authorized. Refused.`,
    );
  }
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

  return {
    asset,
    payTo,
    value,
    network: X402_NETWORK,
    scheme: X402_SCHEME,
    x402Version,
    fromAccepts,
    maxTimeoutSeconds,
  };
}

type AcceptOffer = Record<string, unknown>;

/** First "exact" offer on the given network, whatever asset it names. */
function firstExactOfferOnNetwork(accepts: unknown, network: string): AcceptOffer | null {
  if (!Array.isArray(accepts)) return null;
  for (const entry of accepts) {
    const offer = asRecord(entry);
    if (!offer) continue;
    if (offer.scheme !== X402_SCHEME) continue;
    if (offer.network !== network) continue;
    return offer;
  }
  return null;
}

/**
 * Pick the x402 `accepts[]` entry this client can pay: scheme "exact" on
 * eip155:8453 naming Base USDC. Returns null when nothing qualifies so the
 * caller refuses instead of guessing.
 */
function pickAcceptOffer(
  accepts: unknown,
  usdc: string,
  network: string
): AcceptOffer | null {
  if (!Array.isArray(accepts)) return null;
  for (const entry of accepts) {
    const offer = asRecord(entry);
    if (!offer) continue;
    if (offer.scheme !== X402_SCHEME) continue;
    if (offer.network !== network) continue;
    const asset = typeof offer.asset === "string" ? offer.asset.toLowerCase() : "";
    if (asset !== usdc.toLowerCase()) continue;
    return offer;
  }
  return null;
}

export type TransferWithAuthorization = {
  from: string;
  to: string;
  value: bigint;
  validAfter: bigint;
  validBefore: bigint;
  nonce: `0x${string}`;
};

/** EIP-712 domain Base USDC signs transferWithAuthorization under (EIP-3009). */
export const TRANSFER_AUTH_DOMAIN = {
  name: X402_ASSET_NAME,
  version: X402_ASSET_VERSION,
  chainId: 8453,
  verifyingContract: BASE_USDC,
} as const;

export const TRANSFER_AUTH_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

/**
 * Build the EIP-3009 message for a parsed challenge. `validBefore` leaves a
 * 10 minute signature window (challenge may carry its own maxTimeoutSeconds);
 * `validAfter` is effective immediately. The value is exactly the challenged
 * amount — the caller cannot be tricked into approving more.
 */
export function buildTransferWithAuthorization(
  challenge: Challenge,
  from: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): TransferWithAuthorization {
  if (!/^0x[0-9a-fA-F]{40}$/.test(from)) {
    throw new Error("buildTransferWithAuthorization: payer address is not a 20-byte hex address");
  }
  const window = challenge.maxTimeoutSeconds && challenge.maxTimeoutSeconds > 0
    ? challenge.maxTimeoutSeconds
    : 600;
  const nonce = crypto.getRandomValues(new Uint8Array(32));
  return {
    from,
    to: challenge.payTo,
    value: challenge.value,
    validAfter: BigInt(nowSeconds),
    validBefore: BigInt(nowSeconds + window),
    nonce: (
      "0x" +
      Array.from(nonce, (b) => b.toString(16).padStart(2, "0")).join("")
    ) as `0x${string}`,
  };
}

/**
 * Encode the x402 v2 X-PAYMENT header: base64url JSON of the signed payload.
 * Header form is `base64url(json.stringify(payload))` per the x402 v2 spec.
 */
export function encodeXPaymentHeader(
  challenge: Challenge,
  auth: TransferWithAuthorization,
  signature: string
): string {
  const payload = {
    x402Version: challenge.x402Version,
    scheme: X402_SCHEME,
    network: X402_NETWORK,
    resource: challenge.payTo,
    payload: {
      signature,
      authorization: {
        from: auth.from,
        to: auth.to,
        value: auth.value.toString(),
        validAfter: auth.validAfter.toString(),
        validBefore: auth.validBefore.toString(),
        nonce: auth.nonce,
      },
    },
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Ask the wallet to sign the EIP-3009 message and return the ready-to-send
 * X-PAYMENT header value. No transfer moves until the gateway settles the
 * signed authorization on-chain; this signs, it never broadcasts.
 */
export async function requestXPaymentSignature(
  provider: Eip1193Provider,
  account: string,
  challenge: Challenge,
  nowSeconds?: number
): Promise<{ auth: TransferWithAuthorization; header: string }> {
  const auth = buildTransferWithAuthorization(challenge, account, nowSeconds);
  const typedData = {
    types: TRANSFER_AUTH_TYPES,
    primaryType: "TransferWithAuthorization",
    domain: TRANSFER_AUTH_DOMAIN,
    message: {
      from: auth.from,
      to: auth.to,
      value: auth.value.toString(),
      validAfter: auth.validAfter.toString(),
      validBefore: auth.validBefore.toString(),
      nonce: auth.nonce,
    },
  };
  const signature = await provider.request({
    method: "eth_signTypedData_v4",
    params: [account, JSON.stringify(typedData)],
  });
  if (typeof signature !== "string" || !signature.startsWith("0x")) {
    throw new Error("wallet returned no usable signature; nothing was sent");
  }
  return { auth, header: encodeXPaymentHeader(challenge, auth, signature) };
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
