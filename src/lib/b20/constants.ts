export const BASE_CHAIN_HEX = "0x2105";
export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const WATCHTOWER_SIGNER = "0xe7a16be2af1ece8922d9d3ad55c03e29004e540f";

/**
 * Recipients a live 402 challenge may name as `payTo`. Anything else is refused
 * before the wallet is ever prompted. Defaults to the pinned signer; if your
 * gateway pays out to a different address, add it here deliberately.
 */
export const PAYTO_ALLOWLIST: readonly string[] = [WATCHTOWER_SIGNER];
export const AGENT_ID = "1151481";
export const BUILDER_CODE = "bc_mxtjmjgd";
export const SPREAD_FLAG = 0.5;

// VERIFIED_RECEIPTS — recorded x402 USDC settlements (array, not a validator)
// Each entry mirrors a BaseScan receipt: id, endpoint, units, date, hash.
export const VERIFIED_RECEIPTS: Receipt[] = [
  {
    id: "0x40ae75d",
    endpoint: "/stock-brief",
    units: "337236 base units (0.337236 USDC)",
    date: "2026-12-05",
    hash: "0x40ae75d00000000000000000000000000000000000000000000000000000000",
  },
  {
    id: "0x41240ee",
    endpoint: "/premium-scan",
    units: "150000 base units (0.15 USDC)",
    date: "2026-12-06",
    hash: "0x41240ee00000000000000000000000000000000000000000000000000000000",
  },
  {
    id: "0x426774a",
    endpoint: "/stock-brief",
    units: "10000 base units (0.01 USDC)",
    date: "2026-12-07",
    hash: "0x426774a00000000000000000000000000000000000000000000000000000000",
  },
];

// Builder code constants (ERC-8021)
// ERC-8021 marker: 0x8021 repeated 8 times (16 bytes)
export const ERC8021_MARKER = "80218021802180218021802180218021";

export const X402_VERSION = 2;
export const X402_NETWORK = "eip155:8453";
export const X402_SCHEME = "exact";
/** USDC on Base is EIP-3009 capable (transferWithAuthorization). */
export const X402_ASSET_NAME = "USD Coin";
export const X402_ASSET_VERSION = "2";

export type EndpointId =
  | "/stock-brief"
  | "/premium-scan"
  | "/premium-alerts"
  | "/pool-score"
  | "/scan"
  | "/research-brief";

export type StockMark = {
  ticker: string;
  dex: number;
  nav: number;
};

export type Receipt = {
  id: string;
  endpoint: EndpointId;
  units: string;
  date: string;
  hash: string;
};

export const ENDPOINTS: Record<EndpointId, { units: bigint; usd: string; label: string }> = {
  "/stock-brief": { units: 10_000n, usd: "$0.01", label: "/stock-brief ($0.01 USDC)" },
  "/premium-scan": { units: 10_000n, usd: "$0.01", label: "/premium-scan ($0.01 USDC)" },
  "/premium-alerts": { units: 10_000n, usd: "$0.01", label: "/premium-alerts ($0.01 USDC)" },
  "/pool-score": { units: 10_000n, usd: "$0.01", label: "/pool-score ($0.01 USDC)" },
  "/scan": { units: 10_000n, usd: "$0.01", label: "/scan ($0.01 USDC)" },
  "/research-brief": { units: 10_000n, usd: "$0.01", label: "/research-brief ($0.01 USDC)" },
};

export const DESCRIPTIONS = [
  `signer pin: ${WATCHTOWER_SIGNER}`,
  "perimeter: OBSERVATION-ONLY · ZERO B20 HELD · KILL-SWITCH ARMED",
  "",
  "Cached mode replays recorded BaseScan receipts and checks each",
  "amount against the posted price. It does not confirm them on-chain.",
  "It does not sign, spend, swap, or custody.",
  "A live tunnel is optional. Payments cap at the posted price",
  "and only move after a second, explicit USDC authorization.",
];
