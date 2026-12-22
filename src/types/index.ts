/**
 * Core Type Definitions for avail-vector-indexer
 * Compatible with KiteAI x402 Protocol Specifications (eip155:2368)
 */

export interface X402PaymentRequirement {
  scheme: "x402";
  network: "kite-testnet" | "kite-mainnet";
  chainId: number; // 2368 for Kite Testnet
  payee: string;
  amount: bigint;
  tokenAddress: string;
  nonce: string;
  expiry: number;
}

export interface X402Receipt {
  receiptId: string;
  payer: string;
  payee: string;
  amount: bigint;
  signature: string;
  timestamp: number;
  blockNumber?: number;
}

export interface AgentConfig {
  agentId: string;
  accountAddress: string;
  rpcEndpoint: string;
  settlementThreshold: bigint;
  timeoutMs: number;
}

export interface ExecutionRecord {
  id: string;
  status: "PENDING" | "VERIFIED" | "FAILED";
  timestamp: number;
  payloadDigest: string;
  receipt?: X402Receipt;
}

/**
 * Expiry values are unix epoch seconds and must be strictly positive.
 * Kept as a branded number so callers cannot accidentally pass milliseconds.
 */
export type X402ExpirySeconds = number & { readonly __brand: "X402ExpirySeconds" };

export function asExpirySeconds(value: number): X402ExpirySeconds {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`Invalid x402 expiry: ${value}`);
  }
  return value as X402ExpirySeconds;
}

/**
 * A payment requirement is still valid at `now` only while `now < expiry`.
 * Expiry is exclusive to match the x402 spec's strict deadline semantics.
 */
export function isRequirementExpired(
  requirement: Pick<X402PaymentRequirement, "expiry">,
  now: number
): boolean {
  return now >= requirement.expiry;
}

// Compile-time guards: receipts must remain optional on non-verified records,
// and expiry values must stay numeric so downstream serializers behave.
type Assert<T extends true> = T;
type _ReceiptOptionalOnPending = Assert<
  undefined extends ExecutionRecord["receipt"] ? true : false
>;
type _ExpiryIsNumber = Assert<
  X402PaymentRequirement["expiry"] extends number ? true : false
>;
