export type StockMark = {
  ticker: string;
  dex: number;
  nav: number;
};

export const DESK_MARKS: StockMark[] = [
  { ticker: "AAPL.b", dex: 224.5, nav: 223.9 },
  { ticker: "AMZN.b", dex: 189.2, nav: 188.7 },
  { ticker: "GOOGL.b", dex: 167.8, nav: 167.1 },
  { ticker: "META.b", dex: 534.1, nav: 533.2 },
  { ticker: "MSFT.b", dex: 412.6, nav: 411.8 },
  { ticker: "MSTR.b", dex: 345.9, nav: 344.5 },
  { ticker: "NVDA.b", dex: 142.85, nav: 141.66 },
  { ticker: "SNDK.b", dex: 98.4, nav: 97.9 },
  { ticker: "SPCX.b", dex: 67.3, nav: 66.8 },
  { ticker: "TSLA.b", dex: 312.7, nav: 311.4 },
];

export function parseRemoteMarks(marks: unknown[]): StockMark[] | null {
  if (!Array.isArray(marks)) return null;
  return marks
    .map((m) => {
      if (typeof m !== "object" || m === null) return null;
      const r = m as Record<string, unknown>;
      const ticker = typeof r.ticker === "string" ? r.ticker : null;
      const dex = typeof r.dex === "number" ? r.dex : null;
      const nav = typeof r.nav === "number" ? r.nav : null;
      if (!ticker || dex === null || nav === null) return null;
      return { ticker, dex, nav };
    })
    .filter((m): m is StockMark => m !== null);
}
