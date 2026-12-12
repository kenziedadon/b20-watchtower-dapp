# Patch v3 Receipt — B20 Watchtower Dapp

**Source:** work-orders/watchtower-patch-v2-2026-12-06/handoff/watchtower-patch-v3-cumulative.patch (blob 1dfd1258)
**SHA-256:** b23cbff6f323a51e3d1273087237b20cd56d2952651531638d7e3ddf218b9d27 (259 lines, byte-for-byte verified)
**Target:** kenziedadon/b20-watchtower-dapp, branch main
**Restructure:** flat `src/` → `src/lib/b20/` + `src/components/watchtower/` layout to match patch paths

## Changes applied (3 files, 259 lines)

### src/lib/b20/constants.ts
- Added `PAYTO_ALLOWLIST: readonly string[] = [WATCHTOWER_SIGNER]` with JSDoc
- `ENDPOINTS` pricing: `$0.05` → `$0.01`, units `50_000n` → `10_000n` (both endpoints)
- `VERIFIED_RECEIPTS` changed from validator function to `Receipt[]` array (3 recorded settlements)
- Added `DESCRIPTIONS` array with updated receipt wording ("recorded" vs "verified")
- Exports `Receipt` type, `EndpointId`, `StockMark`, `AGENT_ID`, `BUILDER_CODE`, `SPREAD_FLAG`

### src/lib/b20/x402.ts
- Added `decodeHeader()` — base64url fallback for x402 v2 Payment-Required header
- Added `hasRequirements()` — checks if parsed challenge has payment requirements
- `parseChallenge()` falls back to header when body has no requirements
- Added `PAYTO_ALLOWLIST` check — refuses payTo not on pinned recipient list
- Added `ReceiptCheck` type and `checkReceiptAgainstPrice()` — consistency check (not on-chain proof)
- `replayCached()` uses `checkReceiptAgainstPrice`, warns on unverified receipts
- "verified receipt" → "cached receipt" wording

### src/components/watchtower.tsx
- Import adds `checkReceiptAgainstPrice` from x402
- "3 verified Base Mainnet USDC receipts" → "3 recorded Base Mainnet USDC receipts" (2 places)
- `payTo: ${next.payTo}` → `payTo: ${next.payTo} (pinned recipient)`
- Settlement ledger: "Verified Base mainnet settlement ledger" → "Base mainnet settlement ledger"
- Description: "Immutable x402 USDC receipts" → "Recorded x402 USDC receipts"
- `VERIFIED_RECEIPTS.map()` uses `checkReceiptAgainstPrice` + warns on inconsistent receipts
- Arrow function `.map()` → regular function with explicit return
- "$0.05 or $0.15" → "$0.01" (capped at posted price)

## Verification

| Check | Result |
|---|---|
| `tsc --noEmit` | Clean, exit 0 |
| Tests | 17/17 pass (run-tests.ts) |
| Card hash (`agent-card.json`) | `56cce536…` (2,085 bytes) — unchanged |
| Patch SHA-256 | `b23cbff6…` — matches origin blob 1dfd1258 |
| Files touched | watchtower.tsx, constants.ts, x402.ts (exactly 3) |

## Deploy status

**NOT DEPLOYED.** Deploy to GitHub Pages (`kenziedadon/b20-watchtower-dapp`) is behind your read of the diff. No Pages deploy has been triggered.

## Fences observed
- Card tripwire: `56cce536…` intact before and after
- Zero B20 exposure — observation-only architecture preserved
- x402: cached-receipts only, no auto-execution of paid routes
- No keys printed, no signing, no caps.json contact
