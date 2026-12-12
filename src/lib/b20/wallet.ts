export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

export type WalletChoice = {
  name: string;
  provider: Eip1193Provider;
};

export function chainIsBase(chainId: number): boolean {
  return chainId === 8453;
}
