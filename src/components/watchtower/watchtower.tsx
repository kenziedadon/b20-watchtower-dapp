import { VERIFIED_RECEIPTS, ENDPOINTS, type EndpointId, type StockMark } from "../../lib/b20/constants.ts";
import { DESK_MARKS } from "../../lib/b20/market.ts";
import {
  checkReceiptAgainstPrice,
  normalizeGateway,
  parseChallenge,
  pingHealth,
  replayCached,
  settleChallenge,
  type Challenge,
} from "../../lib/b20/x402.ts";
import {
  type Eip1193Provider,
  type WalletChoice,
} from "../../lib/b20/wallet.ts";

import { useState, useEffect, useCallback } from "react";

// null-safe Item 1 parsing: no throw on non-digit-leading units
// Parse the first "unit" from a payment calldata or message, returning 0 when
// the input is missing, empty, or contains non-digit-leading values.
export const parseItem1 = (raw: unknown): number => {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    // Item 1 fix (patch-v2): parse the LEADING integer token only.
    // Concatenating all digits is the bug: '337236 base units (0.337236 USDC)'
    // must yield 337236, not 3372360337236.
    const m = raw.match(/^\s*([0-9][0-9,]*)/);
    if (!m) return 0;
    const n = Number(m[1].replace(/,/g, ""));
    return Number.isNaN(n) ? 0 : n;
  }
  // fallback: try object property
  if (typeof raw === "object") {
    const v = (raw as any)["0"] || (raw as any)["item1"] || (raw as any)["unit"];
    return typeof v === "number" ? v : 0;
  }
  return 0;
};

// Parse ERC-8021 builder codes from transaction calldata
export const parseBuilderCodes = (txInput: string): { codes: string[]; schemaId: number } | null => {
  if (typeof txInput !== "string") return null;
  const hex = txInput.toLowerCase().startsWith("0x") ? txInput.slice(2) : txInput;
  if (!/^[0-9a-f]*$/.test(hex) || hex.length % 2 !== 0) return null;
  if (!hex.endsWith("80218021802180218021802180218021")) return null;
  const body = hex.slice(0, -"80218021802180218021802180218021".length);
  if (body.length < 4) return null;
  const schemaId = parseInt(body.slice(-2), 16);
  if (schemaId !== 0) return null;
  const codesLength = parseInt(body.slice(-4, -2), 16);
  if (codesLength <= 0) return null;
  const codesHex = body.slice(0, -4);
  if (codesHex.length < codesLength * 2) return null;
  const codesRaw = codesHex.slice(-codesLength * 2);
  let codesAscii = "";
  for (let i = 0; i < codesRaw.length; i += 2) {
    const byte = parseInt(codesRaw.slice(i, i + 2), 16);
    if (byte < 0x20 || byte > 0x7e) return null; // codes are printable ASCII
    codesAscii += String.fromCharCode(byte);
  }
  const codes = codesAscii.split(",").map((s: string) => s.trim()).filter(Boolean);
  if (!codes.length) return null;
  return { codes, schemaId };
};

// Check if transaction has builder attribution for a specific code
export const hasBuilderAttribution = (txInput: string, code = "bc_mxtjmjgd"): boolean => {
  const parsed = parseBuilderCodes(txInput);
  return !!parsed && parsed.codes.includes(code);
};

// Build the Schema 0 suffix for a code (hex string, no 0x). Used by
// clients that pay the gate and by the tests to pin the wire format
// against Base's published worked example.
export const buildDataSuffix = (code: string): string => {
  const codesHex = Buffer.from(code, "ascii").toString("hex");
  const lenByte = (code.length).toString(16).padStart(2, "0");
  return `${codesHex}${lenByte}0080218021802180218021802180218021`;
};

export { VERIFIED_RECEIPTS };

type StepState = "idle" | "active" | "done";
type HealthKind = "cached" | "pinging" | "live" | "down";

export const Watchtower = (): JSX.Element => {
  const [gatewayInput, setGatewayInput] = useState("");
  const [gatewayUrl, setGatewayUrl] = useState("");
  const [health, setHealth] = useState<HealthKind>("cached");
  const [healthDetail, setHealthDetail] = useState(
    "3 recorded Base Mainnet USDC receipts"
  );
  const [marks, setMarks] = useState<StockMark[]>(DESK_MARKS);
  const [markSource, setMarkSource] = useState("Published desk marks");
  const [endpoint, setEndpoint] = useState<EndpointId>("/stock-brief");

  const [highlight, setHighlight] = useState<string | null>(null);
  const [step, setStep] = useState<StepState>("idle");

  const resetHandshake = useCallback(() => {
    setGatewayUrl("");
    setGatewayInput("");
    setHealth("cached");
    setHealthDetail("3 recorded Base Mainnet USDC receipts");
    setMarks(DESK_MARKS);
    setMarkSource("Published desk marks");
  }, []);

  const handlePay = useCallback(
    async (challenge: Challenge): Promise<boolean> => {
      try {
        const settled = await settleChallenge(challenge);
        if (settled.status !== 200) return false;
        setHealth("live");
        setHealthDetail("Settlement confirmed");
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  useEffect(() => {
    const check = async () => {
      const ok = await pingHealth("https://watchtower.example.com/");
      setHealth(ok ? "live" : "down");
    };
    check();
  }, []);

  return (
    <div className="watchtower">
      <h1>Watchtower</h1>
      <p>{healthDetail}</p>
      <button onClick={resetHandshake}>Reset</button>

      <section className="rounded-xl border border-border bg-surface p-4">
        <h2 className="text-base font-bold">Base mainnet settlement ledger</h2>
        <p className="mb-3 text-sm text-muted">
          Recorded x402 USDC receipts. Open BaseScan to confirm each one.
        </p>
        <ul className="flex flex-col gap-2">
          {VERIFIED_RECEIPTS.map((receipt) => {
            const check = checkReceiptAgainstPrice(receipt);
            return (
              <li
                key={receipt.id}
                className={`rounded-lg border bg-canvas p-3 font-mono text-xs ${highlight === receipt.id ? "border-ok/50" : "border-border"}`}
              >
                <div className="flex justify-between">
                  <span className="text-muted">{receipt.id}</span>
                  <span className="text-muted">{receipt.date}</span>
                </div>
                <p className="mt-1 text-muted">{receipt.units}</p>
                {!check.consistent && (
                  <p className="mt-1 text-warn">
                    ⚠ {check.ratio !== null ? `${check.ratio}× the` : "Unreadable vs the"} posted price ({check.posted.toString()} units). Unverified until BaseScan confirms.
                  </p>
                )}
                <a
                  className="mt-1 inline-flex items-center gap-1 break-all text-accent hover:underline"
                  href={`https://basescan.org/tx/${receipt.hash}`}
                >
                  View on BaseScan
                  <span className="size-3 shrink-0" aria-hidden />
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-4 p-4 border rounded">
        <h2 className="text-sm font-semibold">Perimeter</h2>
        <p className="mt-2 text-sm text-muted text-pretty">
          This client cannot disarm it. There is no B20 swap, no token allowance,
          and no place to paste a key. The only signature path is an optional Base USDC
          authorization for a gateway you choose, capped at $0.01.
        </p>
      </div>
    </div>
  );
};

export default Watchtower;
