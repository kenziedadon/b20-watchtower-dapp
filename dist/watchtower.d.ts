import { PRICES } from './constants';
export { VERIFIED_RECEIPTS } from './constants';
export declare const parseItem1: (raw: unknown) => number;
export declare const parseBuilderCodes: (txInput: string) => {
    codes: string[];
    schemaId: number;
} | null;
export declare const hasBuilderAttribution: (txInput: string, code?: string) => boolean;
export declare const buildDataSuffix: (code: string) => string;
export declare const useX402Payment: (endpoint: keyof typeof PRICES) => {
    handlePay: () => Promise<boolean>;
};
export declare const probeGate: (endpoint: keyof typeof PRICES) => Promise<{
    ok: boolean;
    price: string;
}>;
