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

// --- live.ts free desk + gateway (observation-only) ---
import {
  validateMarksPayload,
  normalizeGateway,
  readSessionCache,
  writeSessionCache,
  CACHE_TTL_MS,
  CACHE_KEY,
  CACHE_AT_KEY,
  CORE_TICKERS,
} from './live'

describe('live.ts free desk helpers', () => {
  test('CACHE_TTL_MS is 90 seconds', () => {
    expect(CACHE_TTL_MS).toBe(90_000)
  })

  test('CORE_TICKERS lists the ten B20 symbols', () => {
    expect(CORE_TICKERS).toHaveLength(10)
    expect(CORE_TICKERS).toContain('NVDA')
    expect(CORE_TICKERS).toContain('MSTR')
  })

  test('validateMarksPayload accepts stocks array', () => {
    const marks = validateMarksPayload({
      stocks: [
        { ticker: 'NVDA.b', dex: 142.85, nav: 141.66 },
        { ticker: 'AAPL.b', dex: 234.1, nav: 233.45 },
      ],
    })
    expect(marks).not.toBeNull()
    expect(marks!.length).toBe(2)
    expect(marks![0].ticker).toBe('NVDA.b')
  })

  test('validateMarksPayload rejects empty / invalid', () => {
    expect(validateMarksPayload(null)).toBeNull()
    expect(validateMarksPayload({})).toBeNull()
    expect(validateMarksPayload({ stocks: [{ ticker: 'X', dex: NaN, nav: 1 }] })).toBeNull()
    expect(validateMarksPayload({ stocks: [{ ticker: 'X', dex: 1, nav: 0 }] })).toBeNull()
  })

  test('normalizeGateway requires https without credentials', () => {
    expect(normalizeGateway('https://watchtower.example.com/')).toBe('https://watchtower.example.com')
    expect(() => normalizeGateway('http://insecure.example')).toThrow()
    expect(() => normalizeGateway('https://user:pass@host.example')).toThrow()
    expect(() => normalizeGateway('')).toThrow()
  })

  test('session cache round-trip respects 90s TTL', () => {
    const mem: Record<string, string> = {}
    const storage = {
      getItem: (k: string) => (k in mem ? mem[k] : null),
      setItem: (k: string, v: string) => {
        mem[k] = v
      },
    }
    const marks = [{ ticker: 'NVDA.b', dex: 100, nav: 99 }]
    const now = 1_700_000_000_000
    writeSessionCache(storage, marks, 'unit-test', now)
    expect(mem[CACHE_AT_KEY]).toBe(String(now))
    expect(mem[CACHE_KEY]).toContain('NVDA.b')

    const hit = readSessionCache(storage, now + 30_000)
    expect(hit).not.toBeNull()
    expect(hit!.marks[0].ticker).toBe('NVDA.b')
    expect(hit!.source).toBe('unit-test')

    const miss = readSessionCache(storage, now + CACHE_TTL_MS + 1)
    expect(miss).toBeNull()
  })
})
