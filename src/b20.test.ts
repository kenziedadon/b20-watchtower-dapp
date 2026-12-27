// b20.test.ts — B20 Watchtower dapp client full test suite
// Run with: npx tsx src/b20.test.ts
// Verified: 2026-12-12 patch-v3 applied from origin

import { VERIFIED_RECEIPTS, ENDPOINTS, BUILDER_CODE, ERC8021_MARKER, type Receipt } from './lib/b20/constants.ts';
import { checkReceiptAgainstPrice, parseChallenge, buildTransferWithAuthorization, encodeXPaymentHeader, requestXPaymentSignature, type ReceiptCheck, type Challenge } from './lib/b20/x402.ts';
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

  // --- x402 v2 challenge parsing ---
  describe('parseChallenge — x402 v2 accepts[] shape', () => {
    const v2Body = JSON.stringify({
      x402Version: 2,
      error: 'Payment Required',
      accepts: [
        {
          scheme: 'exact',
          network: 'eip155:8453',
          amount: '10000',
          asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
          payTo: '0xe7a16Be2aF1eCE8922d9d3aD55C03e29004e540F',
          maxTimeoutSeconds: 60,
          extra: { name: 'USD Coin', version: '2' },
        },
      ],
      resource: 'https://gate.example/stock-brief',
      mimeType: 'application/json',
    })

    test('parses accepts[] offer into a Challenge', () => {
      const c = parseChallenge('/stock-brief', 'https://gate.example/stock-brief', 402, v2Body, null)
      expect(c.fromAccepts).toBe(true)
      expect(c.x402Version).toBe(2)
      expect(c.value).toBe(10_000n)
      expect(c.payTo).toBe('0xe7a16Be2aF1eCE8922d9d3aD55C03e29004e540F')
      expect(c.network).toBe('eip155:8453')
      expect(c.scheme).toBe('exact')
      expect(c.maxTimeoutSeconds).toBe(60)
    })

    test('rejects an accepts[] offer naming a non-USDC asset', () => {
      const bad = JSON.stringify({
        x402Version: 2,
        accepts: [
          {
            scheme: 'exact',
            network: 'eip155:8453',
            amount: '10000',
            asset: '0x4200000000000000000000000000000000000006',
            payTo: '0xe7a16Be2aF1eCE8922d9d3aD55C03e29004e540F',
          },
        ],
      })
      expect(() =>
        parseChallenge('/stock-brief', 'https://gate.example/stock-brief', 402, bad, null)
      ).toThrow(/only Base USDC/i)
    })

    test('rejects an accepts[] offer with an off-allowlist payTo', () => {
      const bad = JSON.stringify({
        x402Version: 2,
        accepts: [
          {
            scheme: 'exact',
            network: 'eip155:8453',
            amount: '10000',
            asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
            payTo: '0x000000000000000000000000000000000000dEaD',
          },
        ],
      })
      expect(() =>
        parseChallenge('/stock-brief', 'https://gate.example/stock-brief', 402, bad, null)
      ).toThrow(/pinned recipient list/i)
    })

    test('parses a v2 challenge delivered in the base64 Payment-Required header', () => {
      const b64 = Buffer.from(v2Body, 'utf8').toString('base64')
      const c = parseChallenge(
        '/premium-scan',
        'https://gate.example/premium-scan',
        402,
        '',
        b64
      )
      expect(c.fromAccepts).toBe(true)
      expect(c.value).toBe(10_000n)
    })
  })

  // --- x402 v2 payment payload ---
  describe('x402 v2 EIP-3009 payment payload', () => {
    const challenge: Challenge = {
      asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      payTo: '0xe7a16Be2aF1eCE8922d9d3aD55C03e29004e540F',
      value: 10_000n,
      network: 'eip155:8453',
      scheme: 'exact',
      x402Version: 2,
      fromAccepts: true,
      maxTimeoutSeconds: 60,
    }
    const payer = '0x1111111111111111111111111111111111111111'

    test('buildTransferWithAuthorization uses the exact challenged amount', () => {
      const auth = buildTransferWithAuthorization(challenge, payer, 1_000_000)
      expect(auth.from).toBe(payer)
      expect(auth.to).toBe(challenge.payTo)
      expect(auth.value).toBe(10_000n)
      expect(auth.validAfter).toBe(1_000_000n)
      expect(auth.validBefore).toBe(1_000_060n) // challenge maxTimeoutSeconds
      expect(auth.nonce).toMatch(/^0x[0-9a-f]{64}$/)
    })

    test('buildTransferWithAuthorization rejects a malformed payer', () => {
      expect(() => buildTransferWithAuthorization(challenge, 'not-an-address', 0)).toThrow(
        /payer address/i,
      )
    })

    test('encodeXPaymentHeader round-trips through base64url JSON', () => {
      const auth = buildTransferWithAuthorization(challenge, payer, 1_000_000)
      const header = encodeXPaymentHeader(challenge, auth, '0xdeadbeef')
      expect(header).not.toMatch(/[+/=]/) // base64url
      const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'))
      expect(decoded.x402Version).toBe(2)
      expect(decoded.scheme).toBe('exact')
      expect(decoded.network).toBe('eip155:8453')
      expect(decoded.payload.signature).toBe('0xdeadbeef')
      expect(decoded.payload.authorization.value).toBe('10000')
      expect(decoded.payload.authorization.from).toBe(payer)
    })

    test('requestXPaymentSignature drives eth_signTypedData_v4 and returns a header', async () => {
      const calls: Array<{ method: string; params?: unknown[] }> = []
      const provider = {
        request: async (args: { method: string; params?: unknown[] }) => {
          calls.push(args)
          return '0xsigned'
        },
      }
      const { auth, header } = await requestXPaymentSignature(
        provider,
        payer,
        challenge,
        1_000_000,
      )
      expect(calls).toHaveLength(1)
      expect(calls[0].method).toBe('eth_signTypedData_v4')
      const typedData = JSON.parse(String(calls[0].params![1]))
      expect(typedData.domain.verifyingContract.toLowerCase()).toBe(
        '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
      )
      expect(typedData.primaryType).toBe('TransferWithAuthorization')
      expect(auth.value).toBe(10_000n)
      const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'))
      expect(decoded.payload.signature).toBe('0xsigned')
    })
  })
})
