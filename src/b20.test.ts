// b20.test.ts — B20 Watchtower dapp client full test suite
// Run with: npx tsx src/b20.test.ts
// Verified: 2026-12-12 patch-v3 applied from origin

import { VERIFIED_RECEIPTS, ENDPOINTS, BUILDER_CODE, ERC8021_MARKER, type Receipt } from './lib/b20/constants.ts';
import { checkReceiptAgainstPrice, type ReceiptCheck } from './lib/b20/x402.ts';
import { parseItem1, hasBuilderAttribution, buildDataSuffix } from './components/watchtower/watchtower.tsx';

describe('B20 Watchtower dapp client — patch-v3', () => {
  // --- VERIFIED_RECEIPTS is now a Receipt[] array ---
  describe('VERIFIED_RECEIPTS array', () => {
    test('has 3 recorded receipts', () => {
      expect(VERIFIED_RECEIPTS).toHaveLength(3)
    })

    test('each receipt has required fields', () => {
      for (const receipt of VERIFIED_RECEIPTS) {
        expect(receipt.id).toBeDefined()
        expect(receipt.endpoint).toBeDefined()
        expect(receipt.units).toBeDefined()
        expect(receipt.date).toBeDefined()
        expect(receipt.hash).toBeDefined()
      }
    })

    test('all receipts reference valid endpoints', () => {
      for (const receipt of VERIFIED_RECEIPTS) {
        expect(receipt.endpoint).toMatch(/^\/stock-brief$|^\/premium-scan$/)
      }
    })
  })

  // --- checkReceiptAgainstPrice ---
  describe('checkReceiptAgainstPrice', () => {
    const posted = ENDPOINTS['/stock-brief'].units

    test('consistent receipt: recorded <= posted and > 0', () => {
      const check: ReceiptCheck = checkReceiptAgainstPrice({
        id: 'test-1',
        endpoint: '/stock-brief',
        units: '10000 base units (0.01 USDC)',
        date: '2026-12-05',
        hash: '0xtest',
      } as Receipt)
      expect(check.consistent).toBe(true)
      expect(check.recorded).toBe(10000n)
      expect(check.posted).toBe(posted)
      expect(check.ratio).toBeGreaterThanOrEqual(0)
      expect(check.ratio).toBeLessThanOrEqual(1)
    })

    test('inconsistent receipt: recorded > posted', () => {
      const check: ReceiptCheck = checkReceiptAgainstPrice({
        id: 'test-2',
        endpoint: '/stock-brief',
        units: '999999999 base units',
        date: '2026-12-05',
        hash: '0xtest',
      } as Receipt)
      expect(check.consistent).toBe(false)
      expect(check.recorded).toBeGreaterThan(posted)
    })

    test('unreadable units: recorded is null', () => {
      const check: ReceiptCheck = checkReceiptAgainstPrice({
        id: 'test-3',
        endpoint: '/stock-brief',
        units: 'no units here',
        date: '2026-12-05',
        hash: '0xtest',
      } as Receipt)
      expect(check.consistent).toBe(false)
      expect(check.recorded).toBeNull()
    })

    test('leading integer parsed correctly from comma-formatted units', () => {
      const check: ReceiptCheck = checkReceiptAgainstPrice({
        id: 'test-4',
        endpoint: '/stock-brief',
        units: '337,236 base units (0.337236 USDC)',
        date: '2026-12-05',
        hash: '0xtest',
      } as Receipt)
      expect(check.recorded).toBe(337236n)
      expect(check.consistent).toBe(false) // 337236 > posted cap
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

  // --- ENDPOINTS pricing ---
  describe('ENDPOINTS', () => {
    test('both endpoints priced at $0.01 (10_000n units)', () => {
      expect(ENDPOINTS['/stock-brief'].units).toBe(10_000n)
      expect(ENDPOINTS['/stock-brief'].usd).toBe('$0.01')
      expect(ENDPOINTS['/premium-scan'].units).toBe(10_000n)
      expect(ENDPOINTS['/premium-scan'].usd).toBe('$0.01')
    })
  })

  // --- Constants ---
  describe('constants', () => {
    test('BUILDER_CODE is set', () => {
      expect(BUILDER_CODE).toBe('bc_mxtjmjgd')
    })
    test('ERC8021_MARKER is 16 bytes of 0x8021', () => {
      expect(ERC8021_MARKER).toBe('80218021802180218021802180218021')
    })
  })
})
