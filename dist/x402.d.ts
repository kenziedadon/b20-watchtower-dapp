export declare const base64urlToInt: (input: string) => number;
export declare const normaliseBase64url: (input: string) => string | null;
export declare const driftReport: (details: {
    file: string;
    expected: string;
    actual: string;
    hint?: string;
}) => void;
export declare const checkGateStatus: (endpoint: string) => Promise<{
    healthy: boolean;
    price: string;
    payTo: string;
}>;
export declare const probeStockBrief: (symbol?: string) => Promise<{
    url: string;
    price: string;
}>;
export declare const probePremiumScan: () => Promise<{
    url: string;
    price: string;
}>;
