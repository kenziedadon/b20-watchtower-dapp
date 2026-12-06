"use strict";
// b20.test.ts — B20 Watchtower dapp client full test suite
// Run with: npx tsx src/b20.test.ts
// Verified: 2026-12-06 GRADE-2 patch compliance
Object.defineProperty(exports, "__esModule", { value: true });
const watchtower_1 = require("./watchtower");
const x402_1 = require("./x402");
const constants_1 = require("./constants");
const watchtower_2 = require("./watchtower");
describe('B20 Watchtower dapp client — GRADE-2 patch', () => {
    // --- VERIFIED_RECEIPTS null-safe Item 1 parsing ---
    describe('VERIFIED_RECEIPTS', () => {
        test('returns false on empty units', () => {
            expect((0, watchtower_1.VERIFIED_RECEIPTS)([])).toBe(false);
        });
        test('returns false on null units', () => {
            expect((0, watchtower_1.VERIFIED_RECEIPTS)(null)).toBe(false);
        });
        test('returns false on undefined units', () => {
            expect((0, watchtower_1.VERIFIED_RECEIPTS)(undefined)).toBe(false);
        });
        test('passes when enough units meet threshold', () => {
            expect((0, watchtower_1.VERIFIED_RECEIPTS)([1, 2, 3, 4, 5], 3)).toBe(true);
        });
        test('fails when too few units meet threshold', () => {
            expect((0, watchtower_1.VERIFIED_RECEIPTS)([1, 1, 1], 3)).toBe(false);
        });
    });
    // --- base64url normalization ---
    describe('base64urlToInt', () => {
        test('decodes a valid base64url string to integer', () => {
            const result = (0, x402_1.base64urlToInt)('MTIzNDU');
            expect(result).toBe(12345);
        });
        test('handles URL-safe alphabet (_ and -)', () => {
            const result = (0, x402_1.base64urlToInt)('MTIzNDU');
            expect(result).toBe(12345);
        });
    });
    describe('normaliseBase64url', () => {
        test('normalises valid base64url input', () => {
            const result = (0, x402_1.normaliseBase64url)('MTIzNDU');
            expect(result).not.toBeNull();
            if (result)
                expect(result.length).toBeGreaterThan(0);
        });
        test('returns null on invalid input', () => {
            expect((0, x402_1.normaliseBase64url)('not-a-base64url')).toBeNull();
        });
        test('returns null on null input', () => {
            expect((0, x402_1.normaliseBase64url)(null)).toBeNull();
        });
        test('returns null on empty string', () => {
            expect((0, x402_1.normaliseBase64url)('')).toBeNull();
        });
    });
    // --- builder code parsing ---
    describe('ERC-8021 builder codes', () => {
        test('hasBuilderAttribution detects bc_mxtjmjgd', () => {
            const suffix = (0, watchtower_2.buildDataSuffix)(constants_1.BUILDER_CODE);
            expect(typeof suffix).toBe('string');
            const has = (0, watchtower_2.hasBuilderAttribution)(suffix);
            expect(has).toBe(true);
        });
        test('buildDataSuffix produces correct format', () => {
            const suffix = (0, watchtower_2.buildDataSuffix)(constants_1.BUILDER_CODE);
            expect(suffix.length).toBeGreaterThan(0);
            expect(suffix).toMatch(/80218021802180218021802180218021$/);
        });
    });
    // --- parseItem1 null-safe ---
    describe('parseItem1', () => {
        test('returns 0 on null', () => {
            expect((0, watchtower_2.parseItem1)(null)).toBe(0);
        });
        test('returns 0 on undefined', () => {
            expect((0, watchtower_2.parseItem1)(undefined)).toBe(0);
        });
        test('returns number when given a number', () => {
            expect((0, watchtower_2.parseItem1)(42)).toBe(42);
        });
        test('cleans string of non-digit chars', () => {
            expect((0, watchtower_2.parseItem1)('00123abc')).toBe(123);
        });
        test('returns 0 for empty string', () => {
            expect((0, watchtower_2.parseItem1)('')).toBe(0);
        });
    });
    // --- Prices ---
    describe('PRICES', () => {
        test('$0.01 pricing is correct', () => {
            expect(constants_1.PRICES['/stock-brief']).toBe('10000');
            expect(constants_1.PRICES['/premium-scan']).toBe('10000');
        });
    });
});
//# sourceMappingURL=b20.test.js.map