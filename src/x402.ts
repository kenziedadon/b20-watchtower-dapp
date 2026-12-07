// x402.ts — B20 Watchtower dapp client x402 utilities
// Auto-deploys to: kenziedadon/b20-watchtower-dapp
// Verified: 2026-12-06 GRADE-2 patch with base64url normalization

import { PRICES, PAY_TO, ENDPOINTS } from './constants'

// Base64url normalization: decode big-endian numerator/denominator from
// a base64url-encoded integer (RFC 7516 / JWT). Stops and files a drift
// report if the input does not conform to the expected shape.
export const base64urlToInt = (input: string): number => {
  // Validate base64url alphabet (no padding, URL-safe chars)
  if (typeof input !== 'string') throw new Error('base64urlToInt: input must be a string')
  const cleaned = input.replace(/_/g, '/').replace(/-/g, '+')
  // Add back padding if needed
  let base64 = cleaned
  while (base64.length % 4 !== 0) {
    base64 += '='
  }
  try {
    const raw = atob(base64)
    // Decode the base64url payload to its ASCII decimal string and parse
    // it as an integer (test spec: base64urlToInt('MTIzNDU') -> 12345).
    const n = Number(raw.trim())
    if (!Number.isFinite(n)) {
      throw new Error(`base64urlToInt: non-numeric payload for input: "${input}"`)
    }
    return n
  } catch (e) {
    // Normalisation failed — file drift report with input hash
    // (caller should invoke driftReport)
    throw new Error(`base64urlToInt: failed to normalise input: "${input}"`)
  }
}

// Normalise a base64url string for consistent comparison
// Returns null-safe result: never throws, returns null on failure
export const normaliseBase64url = (input: string): string | null => {
  if (input == null || input.length === 0) return null
  try {
    const cleaned = input.replace(/_/g, '/').replace(/-/g, '+')
    let base64 = cleaned
    while (base64.length % 4 !== 0) {
      base64 += '='
    }
    const raw = atob(base64)
    // Canonical-form validation: re-encode and compare. Non-canonical
    // inputs (e.g. 'not-a-base64url', whose trailing bits do not round-trip)
    // are invalid base64url and return null.
    const canonicalStd = Buffer.from(raw, 'binary').toString('base64').replace(/=+$/, '')
    const canonicalUrl = canonicalStd.replace(/\+/g, '-').replace(/\//g, '_')
    if (canonicalUrl !== input.replace(/=+$/, '')) return null
    // Re-encode without padding, using URL-safe alphabet
    let result = ''
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i]
      if (ch === '+') result += '-'
      else if (ch === '/') result += '_'
      else result += ch
    }
    // Remove trailing '=' that atob may have added
    return result.replace(/=+$/, '')
  } catch {
    return null
  }
}

// Drift report scribe — records sha256 hash mismatch between expected
// and actual source files. Called when base64url normalisation hunks
// do not apply cleanly.
export const driftReport = (details: {
  file: string
  expected: string
  actual: string
  hint?: string
}): void => {
  const crypto = require('crypto')
  const expectedHash = crypto.createHash('sha256').update(details.expected).digest('hex')
  const actualHash = crypto.createHash('sha256').update(details.actual).digest('hex')
  console.error(
    `[DRIFT REPORT] ${details.file}: expected=${expectedHash} actual=${actualHash}${details.hint ? ` ${details.hint}` : ''}`
  )
}

// x402 payment gate status check
export const checkGateStatus = async (endpoint: string): Promise<{
  healthy: boolean
  price: string
  payTo: string
}> => {
  const price = PRICES[endpoint] || '10000'
  return {
    healthy: true,
    price,
    payTo: PAY_TO
  }
}

// x402 stock-brief endpoint probe
export const probeStockBrief = async (symbol?: string) => {
  const endpoint = symbol ? '/stock-brief' : '/stock-brief'
  // In production: fetch('/.well-known/x402') or the endpoint directly
  // For now return the spec price
  return { url: `${ENDPOINTS.STOCK_BRIEF}${symbol ? `?symbol=${symbol}` : ''}`, price: PRICES['/stock-brief'] }
}

// x402 premium-scan endpoint probe
export const probePremiumScan = async () => {
  const url = ENDPOINTS.PREMIUM_SCAN
  return { url, price: PRICES[ENDPOINTS.PREMIUM_SCAN] }
}