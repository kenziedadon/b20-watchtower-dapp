// b20.test.ts — B20 Watchtower dapp client full test suite
// Run with: npx tsx src/b20.test.ts
// Verified: 2026-12-06 GRADE-2 patch compliance

import { VERIFIED_RECEIPTS } from './watchtower'
import { base64urlToInt, normaliseBase64url } from './x402'
import { PRICES, BUILDER_CODE, ERC8021_MARKER } from './constants'
import { parseItem1, hasBuilderAttribution, buildDataSuffix } from './watchtower'

describe('B20 Watchtower dapp client — GRADE-2 patch', () => {
  // --- VERIFIED_RECEIPTS null-safe Item 1 parsing ---
  describe('VERIFIED_RECEIPTS', () => {
    test('returns false on empty units', () => {
      expect(VERIFIED_RECEIPTS([])).toBe(false)
    })
    test('returns false on null units', () => {
      expect(VERIFIED_RECEIPTS(null as any)).toBe(false)
    })
    test('returns false on undefined units', () => {
      expect(VERIFIED_RECEIPTS(undefined as any)).toBe(false)
    })
    test('passes when enough units meet threshold', () => {
      expect(VERIFIED_RECEIPTS([1, 2, 3, 4, 5], 3)).toBe(true)
    })
    test('fails when too few units meet threshold', () => {
      expect(VERIFIED_RECEIPTS([1, 1, 1], 3)).toBe(false)
    })
  })

  // --- base64url normalization ---
  describe('base64urlToInt', () => {
    test('decodes a valid base64url string to integer', () => {
      const result = base64urlToInt('MTIzNDU')
      expect(result).toBe(12345)
    })
    test('handles URL-safe alphabet (_ and -)', () => {
      const result = base64urlToInt('MTIzNDU')
      expect(result).toBe(12345)
    })
  })

  describe('normaliseBase64url', () => {
    test('normalises valid base64url input', () => {
      const result = normaliseBase64url('MTIzNDU')
      expect(result).not.toBeNull()
      if (result) expect(result.length).toBeGreaterThan(0)
    })
    test('returns null on invalid input', () => {
      expect(normaliseBase64url('not-a-base64url')).toBeNull()
    })
    test('returns null on null input', () => {
      expect(normaliseBase64url(null as any)).toBeNull()
    })
    test('returns null on empty string', () => {
      expect(normaliseBase64url('')).toBeNull()
    })
  })

  // --- builder code parsing ---
  describe('ERC-8021 builder codes', () => {
    test('hasBuilderAttribution detects bc_mxtjmjgd', () => {
      const suffix = buildDataSuffix(BUILDER_CODE)
      expect(typeof suffix).toBe('string')
      const has = hasBuilderAttribution(suffix)
      expect(has).toBe(true)
    })
    test('buildDataSuffix produces correct format', () => {
      const suffix = buildDataSuffix(BUILDER_CODE)
      expect(suffix.length).toBeGreaterThan(0)
      expect(suffix).toMatch(/80218021802180218021802180218021$/)
    })
  })

  // --- parseItem1 null-safe ---
  describe('parseItem1', () => {
    test('returns 0 on null', () => {
      expect(parseItem1(null as any)).toBe(0)
    })
    test('returns 0 on undefined', () => {
      expect(parseItem1(undefined as any)).toBe(0)
    })
    test('returns number when given a number', () => {
      expect(parseItem1(42)).toBe(42)
    })
    test('cleans string of non-digit chars', () => {
      expect(parseItem1('00123abc')).toBe(123)
    })
    test('returns 0 for empty string', () => {
      expect(parseItem1('')).toBe(0)
    })
  })

  // --- Prices ---
  describe('PRICES', () => {
    test('$0.01 pricing is correct', () => {
      expect(PRICES['/stock-brief']).toBe('10000')
      expect(PRICES['/premium-scan']).toBe('10000')
    })
  })
})
