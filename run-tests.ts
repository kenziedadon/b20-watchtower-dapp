import assert from 'node:assert';
import { VERIFIED_RECEIPTS, ENDPOINTS, BUILDER_CODE, ERC8021_MARKER } from './src/lib/b20/constants.ts';
import { checkReceiptAgainstPrice } from './src/lib/b20/x402.ts';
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

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
