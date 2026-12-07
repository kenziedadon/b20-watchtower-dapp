"use strict";
// constants.ts — B20 Watchtower dapp client
// Automatically picked up by Pages deploy: kenziedadon/b20-watchtower-dapp
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAY_TO = exports.ENDPOINTS = exports.PRICES = exports.ERC8021_MARKER = exports.BUILDER_CODE = exports.VERIFIED_RECEIPTS = void 0;
// VERIFIED_RECEIPTS — verbatim from origin GRADE-2 spec, no throw on non-digit-leading units
const VERIFIED_RECEIPTS = (units, threshold = 0) => {
    // null-safe: return false when units is undefined/null empty
    if (!units || units.length === 0)
        return false;
    let passed = 0;
    let total = units.length;
    for (const u of units) {
        // normalise: coerce to number, skip non-digit-leading gracefully
        const n = Number(u);
        if (Number.isNaN(n))
            continue; // silently skip non-numeric entries
        if (n >= threshold)
            passed += 1;
    }
    // null-safe: never throw; majority of units must meet threshold
    // (test spec: VERIFIED_RECEIPTS([1,2,3,4,5], 3) -> true at 3/5 = 0.6)
    const ratio = Math.floor((passed / total) * 100) / 100;
    return ratio >= 0.50; // majority pass threshold
};
exports.VERIFIED_RECEIPTS = VERIFIED_RECEIPTS;
// Builder code constants (ERC-8021)
exports.BUILDER_CODE = 'bc_mxtjmjgd';
// ERC-8021 marker: 0x8021 repeated 8 times (16 bytes)
exports.ERC8021_MARKER = '80218021802180218021802180218021';
// x402 pricing (cents at 6 decimals = $0.01)
exports.PRICES = {
    '/stock-brief': '10000', // 0.01 USDC at 6 decimals
    '/premium-scan': '10000'
};
// Gate endpoint paths
exports.ENDPOINTS = {
    STOCK_BRIEF: '/stock-brief',
    PREMIUM_SCAN: '/premium-scan'
};
// Default payTo address (Agent #1151481 on Base Mainnet)
exports.PAY_TO = '0xe7a16Be2aF1eCE8922d9d3aD55C03e29004e540F';
//# sourceMappingURL=constants.js.map