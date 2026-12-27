import assert from 'node:assert';
import { VERIFIED_RECEIPTS, ENDPOINTS, BUILDER_CODE, ERC8021_MARKER, BASE_USDC, WATCHTOWER_SIGNER } from './src/lib/b20/constants.ts';
import { checkReceiptAgainstPrice, parseChallenge, buildTransferWithAuthorization, encodeXPaymentHeader, requestXPaymentSignature, type Challenge } from './src/lib/b20/x402.ts';
import { parseItem1, hasBuilderAttribution, buildDataSuffix } from './src/components/watchtower/watchtower.tsx';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`  ✗ ${name}: ${e.message}`);
  }
}

function describe(name: string, fn: () => void) {
  console.log(`\n${name}`);
  fn();
}

// --- VERIFIED_RECEIPTS array ---
describe('VERIFIED_RECEIPTS array', () => {
  test('has 3 recorded receipts', () => {
    assert.strictEqual(VERIFIED_RECEIPTS.length, 3);
  });

  test('each receipt has required fields', () => {
    for (const receipt of VERIFIED_RECEIPTS) {
      assert.ok(receipt.id);
      assert.ok(receipt.endpoint);
      assert.ok(receipt.units);
      assert.ok(receipt.date);
      assert.ok(receipt.hash);
    }
  });

  test('all receipts reference valid endpoints', () => {
    for (const receipt of VERIFIED_RECEIPTS) {
      assert.ok(receipt.endpoint === '/stock-brief' || receipt.endpoint === '/premium-scan');
    }
  });
});

// --- checkReceiptAgainstPrice ---
describe('checkReceiptAgainstPrice', () => {
  const posted = ENDPOINTS['/stock-brief'].units;

  test('consistent receipt: recorded <= posted and > 0', () => {
    const check = checkReceiptAgainstPrice({
      id: 'test-1',
      endpoint: '/stock-brief',
      units: '10000 base units (0.01 USDC)',
      date: '2026-12-05',
      hash: '0xtest',
    });
    assert.strictEqual(check.consistent, true);
    assert.strictEqual(check.recorded, 10000n);
    assert.strictEqual(check.posted, posted);
  });

  test('inconsistent receipt: recorded > posted', () => {
    const check = checkReceiptAgainstPrice({
      id: 'test-2',
      endpoint: '/stock-brief',
      units: '999999999 base units',
      date: '2026-12-05',
      hash: '0xtest',
    });
    assert.strictEqual(check.consistent, false);
    assert.ok(check.recorded > posted);
  });

  test('unreadable units: recorded is null', () => {
    const check = checkReceiptAgainstPrice({
      id: 'test-3',
      endpoint: '/stock-brief',
      units: 'no units here',
      date: '2026-12-05',
      hash: '0xtest',
    });
    assert.strictEqual(check.consistent, false);
    assert.strictEqual(check.recorded, null);
  });

  test('leading integer parsed from comma-formatted units', () => {
    const check = checkReceiptAgainstPrice({
      id: 'test-4',
      endpoint: '/stock-brief',
      units: '337,236 base units (0.337236 USDC)',
      date: '2026-12-05',
      hash: '0xtest',
    });
    assert.strictEqual(check.recorded, 337236n);
    assert.strictEqual(check.consistent, false);
  });
});

// --- parseItem1 ---
describe('parseItem1', () => {
  test('returns 0 on null', () => assert.strictEqual(parseItem1(null), 0));
  test('returns 0 on undefined', () => assert.strictEqual(parseItem1(undefined), 0));
  test('returns number when given a number', () => assert.strictEqual(parseItem1(42), 42));
  test('cleans string of non-digit chars', () => assert.strictEqual(parseItem1('00123abc'), 123));
  test('returns 0 for empty string', () => assert.strictEqual(parseItem1(''), 0));
});

// --- builder codes ---
describe('ERC-8021 builder codes', () => {
  test('hasBuilderAttribution detects bc_mxtjmjgd', () => {
    const suffix = buildDataSuffix(BUILDER_CODE);
    assert.ok(hasBuilderAttribution(suffix));
  });
  test('buildDataSuffix produces correct format', () => {
    const suffix = buildDataSuffix(BUILDER_CODE);
    assert.ok(suffix.match(/80218021802180218021802180218021$/));
  });
});

// --- ENDPOINTS pricing ---
describe('ENDPOINTS', () => {
  test('both endpoints priced at $0.01 (10_000n units)', () => {
    assert.strictEqual(ENDPOINTS['/stock-brief'].units, 10_000n);
    assert.strictEqual(ENDPOINTS['/stock-brief'].usd, '$0.01');
    assert.strictEqual(ENDPOINTS['/premium-scan'].units, 10_000n);
    assert.strictEqual(ENDPOINTS['/premium-scan'].usd, '$0.01');
  });
});

// --- Constants ---
describe('constants', () => {
  test('BUILDER_CODE is set', () => assert.strictEqual(BUILDER_CODE, 'bc_mxtjmjgd'));
  test('ERC8021_MARKER is 16 bytes of 0x8021', () => assert.strictEqual(ERC8021_MARKER, '80218021802180218021802180218021'));
});

// --- x402 v2 challenge parsing ---
const V2_BODY = JSON.stringify({
  x402Version: 2,
  error: 'Payment Required',
  accepts: [
    {
      scheme: 'exact',
      network: 'eip155:8453',
      amount: '10000',
      asset: BASE_USDC,
      payTo: WATCHTOWER_SIGNER,
      maxTimeoutSeconds: 60,
      extra: { name: 'USD Coin', version: '2' },
    },
  ],
  resource: 'https://gate.example/stock-brief',
  mimeType: 'application/json',
});

describe('parseChallenge — x402 v2 accepts[] shape', () => {
  test('parses accepts[] offer into a Challenge', () => {
    const c = parseChallenge('/stock-brief', 'https://gate.example/stock-brief', 402, V2_BODY, null);
    assert.strictEqual(c.fromAccepts, true);
    assert.strictEqual(c.x402Version, 2);
    assert.strictEqual(c.value, 10_000n);
    assert.strictEqual(c.network, 'eip155:8453');
    assert.strictEqual(c.scheme, 'exact');
    assert.strictEqual(c.maxTimeoutSeconds, 60);
  });

  test('rejects an accepts[] offer naming a non-USDC asset', () => {
    const bad = JSON.stringify({
      x402Version: 2,
      accepts: [
        {
          scheme: 'exact',
          network: 'eip155:8453',
          amount: '10000',
          asset: '0x4200000000000000000000000000000000000006',
          payTo: WATCHTOWER_SIGNER,
        },
      ],
    });
    assert.throws(
      () => parseChallenge('/stock-brief', 'https://gate.example/stock-brief', 402, bad, null),
      /only Base USDC/i,
    );
  });

  test('rejects an accepts[] offer with an off-allowlist payTo', () => {
    const bad = JSON.stringify({
      x402Version: 2,
      accepts: [
        {
          scheme: 'exact',
          network: 'eip155:8453',
          amount: '10000',
          asset: BASE_USDC,
          payTo: '0x000000000000000000000000000000000000dEaD',
        },
      ],
    });
    assert.throws(
      () => parseChallenge('/stock-brief', 'https://gate.example/stock-brief', 402, bad, null),
      /pinned recipient list/i,
    );
  });

  test('parses a v2 challenge delivered in the base64 Payment-Required header', () => {
    const b64 = Buffer.from(V2_BODY, 'utf8').toString('base64');
    const c = parseChallenge('/premium-scan', 'https://gate.example/premium-scan', 402, '', b64);
    assert.strictEqual(c.fromAccepts, true);
    assert.strictEqual(c.value, 10_000n);
  });
});

// --- x402 v2 payment payload ---
const CHALLENGE: Challenge = {
  asset: BASE_USDC,
  payTo: WATCHTOWER_SIGNER,
  value: 10_000n,
  network: 'eip155:8453',
  scheme: 'exact',
  x402Version: 2,
  fromAccepts: true,
  maxTimeoutSeconds: 60,
};
const PAYER = '0x1111111111111111111111111111111111111111';

describe('x402 v2 EIP-3009 payment payload', () => {
  test('buildTransferWithAuthorization uses the exact challenged amount', () => {
    const auth = buildTransferWithAuthorization(CHALLENGE, PAYER, 1_000_000);
    assert.strictEqual(auth.from, PAYER);
    assert.strictEqual(auth.to, WATCHTOWER_SIGNER);
    assert.strictEqual(auth.value, 10_000n);
    assert.strictEqual(auth.validAfter, 1_000_000n);
    assert.strictEqual(auth.validBefore, 1_000_060n);
    assert.ok(auth.nonce.match(/^0x[0-9a-f]{64}$/));
  });

  test('buildTransferWithAuthorization rejects a malformed payer', () => {
    assert.throws(() => buildTransferWithAuthorization(CHALLENGE, 'not-an-address', 0), /payer address/i);
  });

  test('encodeXPaymentHeader round-trips through base64url JSON', () => {
    const auth = buildTransferWithAuthorization(CHALLENGE, PAYER, 1_000_000);
    const header = encodeXPaymentHeader(CHALLENGE, auth, '0xdeadbeef');
    assert.ok(!/[+/=]/.test(header));
    const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
    assert.strictEqual(decoded.x402Version, 2);
    assert.strictEqual(decoded.scheme, 'exact');
    assert.strictEqual(decoded.network, 'eip155:8453');
    assert.strictEqual(decoded.payload.signature, '0xdeadbeef');
    assert.strictEqual(decoded.payload.authorization.value, '10000');
  });

  test('requestXPaymentSignature drives eth_signTypedData_v4 and returns a header', async () => {
    const calls = [];
    const provider = {
      request: async (args) => {
        calls.push(args);
        return '0xsigned';
      },
    };
    const { auth, header } = await requestXPaymentSignature(provider, PAYER, CHALLENGE, 1_000_000);
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].method, 'eth_signTypedData_v4');
    const typedData = JSON.parse(String(calls[0].params[1]));
    assert.strictEqual(typedData.domain.verifyingContract.toLowerCase(), BASE_USDC.toLowerCase());
    assert.strictEqual(typedData.primaryType, 'TransferWithAuthorization');
    const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
    assert.strictEqual(decoded.payload.signature, '0xsigned');
  });
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
