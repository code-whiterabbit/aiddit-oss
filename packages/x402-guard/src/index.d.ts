export declare const VERSION: string;

export type Decision = 'proceed' | 'verify' | 'hold';

export interface Reason {
  code: string;
  severity: 'block' | 'caution' | 'info';
  target?: number;
  source?: string;
  url?: string;
  detail?: string;
  message?: string;
  retry_after_seconds?: number;
}

export interface Target {
  kind: 'evm' | 'svm' | 'address' | 'domain';
  value: string;
  role: 'pay_to' | 'resource_host';
  network?: string;
}

export interface CheckResult {
  history?: { first_seen: string | null; settlements: number; not_delivered: number; settle_failed: number };
  advice?: 'start_small';
  advice_text?: string;
  report?: { url: string; expires_at: string };
  decision: Decision;
  reasons: Reason[];
  /** Present when the v2 API issued an audit receipt. */
  receiptId: string | null;
  api: 'v2' | 'v1' | 'none';
  targets: Target[];
  latencyMs: number;
  checkedAt: string;
  /** True when AIddit could not be reached and failMode decided the result. */
  unavailable?: boolean;
}

export interface PaymentRequirementsLike {
  scheme?: string;
  network?: string;
  asset?: string;
  amount?: string;
  payTo?: string;
}

export interface GuardOptions {
  /** Default https://aiddit.pro */
  endpoint?: string;
  fetch?: typeof fetch;
  /** Random UUID v4 identifying this installation. Default: AIDDIT_INSTALL_ID, else a new one per process. */
  installId?: string;
  /** What to do on 'hold'. Default 'abort' (do not sign). */
  onHold?: 'abort' | 'warn';
  /** What to do on 'verify'. Default 'proceed' with a warning. */
  onVerify?: 'proceed' | 'abort';
  /** When AIddit is unreachable. Default 'open' (warn and continue). */
  failMode?: 'open' | 'closed';
  /** Per request. Default 2000. */
  timeoutMs?: number;
  /** Record delivered / not delivered against the receipt. Default true. */
  recordOutcomes?: boolean;
  /** Send the raw transaction hash instead of its SHA-256. Default false. */
  shareTxHash?: boolean;
  onDecision?: (result: CheckResult) => void;
  logger?: { warn?: (message: string) => void; debug?: (message: string) => void } | null;
}

export interface Guard {
  installId: string;
  check(requirements: PaymentRequirementsLike, resourceUrl?: string): Promise<CheckResult>;
  beforePaymentCreation(context: unknown): Promise<void | { abort: true; reason: string }>;
  onPaymentResponse(context: unknown): Promise<void>;
  flush(): Promise<unknown[]>;
}

export declare function createGuard(options?: GuardOptions): Guard;
export declare function aidditGuard(
  client: { onBeforePaymentCreation(hook: (context: any) => Promise<any>): unknown; onPaymentResponse?(hook: (context: any) => Promise<any>): unknown },
  options?: GuardOptions,
): Guard;
export declare function publicHost(url: string): string | null;
export declare function caip2(network: string): string | undefined;
export declare function targetsFor(requirements: PaymentRequirementsLike, resourceUrl?: string): Target[];
export declare function decisionFromV1(answers: { target: Target; index: number; body: any }[]): { decision: Decision; reasons: Reason[] };
