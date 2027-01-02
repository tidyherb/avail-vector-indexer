import assert from "assert";
import { AvailVectorIndexer } from "../src/core/engine";
import { X402PaymentHandler } from "../src/x402/client";
import { X402PaymentRequirement } from "../src/types";

/**
 * Executes the end-to-end test suite for avail-vector-indexer.
 *
 * The suite validates four behaviors against a mock configuration:
 * 1. Unpaid operations are recorded as `PENDING` with generated `op_` identifiers.
 * 2. `X402PaymentHandler` produces receipts bound to the configured payer and
 *    verifies them against the original payment requirement.
 * 3. Operations submitted with a valid receipt transition to `VERIFIED` and are
 *    reflected in the engine statistics.
 * 4. Receipts whose payment requirement has already expired are rejected, so
 *    stale proofs cannot be replayed.
 *
 * The function is self-contained and synchronous: it builds a fresh engine per
 * run, performs assertions with Node's `assert` module, and throws on the first
 * failure. It returns `undefined` and relies on the final log line as a success
 * signal when invoked directly via `ts-node` or a test runner.
 */
function runTests() {
  console.log("Running test suite for avail-vector-indexer...");

  /**
   * Mock indexer configuration shared by the engine and the x402 handler.
   *
   * - `agentId`: identifier attached to operations processed by the engine.
   * - `accountAddress`: payer address expected on generated receipts.
   * - `rpcEndpoint`: placeholder RPC URL; no network calls are made in tests.
   * - `settlementThreshold`: minimum settlement amount in base units (bigint).
   * - `timeoutMs`: upper bound for simulated engine operations.
   */
  const config = {
    agentId: "test-agent-001",
    accountAddress: "0x1111111111111111111111111111111111111111",
    rpcEndpoint: "https://rpc-testnet.gokite.ai",
    settlementThreshold: 1000000n,
    timeoutMs: 5000,
  };

  const engine = new AvailVectorIndexer(config, "mock-private-key-12345");
  engine.initialize();

  // Test 1: Operation processing
  // An operation without a receipt should be queued as PENDING with a generated id.
  const op = engine.processOperation({ action: "test_inference", query: "kite-protocol" });
  assert.strictEqual(op.status, "PENDING");
  assert.ok(op.id.startsWith("op_"));

  // Test 2: x402 receipt generation & verification
  // The receipt must be payable by the configured account and verify against
  // the exact requirement it was generated for.
  const handler = new X402PaymentHandler("test-key", config.accountAddress);
  const requirement: X402PaymentRequirement = {
    scheme: "x402",
    network: "kite-testnet",
    chainId: 2368,
    payee: "0x2222222222222222222222222222222222222222",
    amount: 500000n,
    tokenAddress: "0x0000000000000000000000000000000000000000",
    nonce: "nonce-9988",
    expiry: Date.now() + 60000,
  };

  const receipt = handler.generateReceipt(requirement);
  assert.strictEqual(receipt.payer, config.accountAddress);
  assert.ok(handler.verifyReceipt(receipt, requirement));

  // Test 3: Verified operation processing
  // Submitting the same operation with a valid receipt should mark it VERIFIED
  // and increment the verified record count while keeping the total at two.
  const verifiedOp = engine.processOperation({ action: "paid_execution" }, receipt);
  assert.strictEqual(verifiedOp.status, "VERIFIED");

  const stats = engine.getStats();
  assert.strictEqual(stats.totalRecords, 2);
  assert.strictEqual(stats.verifiedCount, 1);

  // Test 4: Expired receipt rejection
  // A receipt bound to a requirement whose expiry is already in the past must
  // fail verification, guarding against replay of stale payment proofs. Note
  // that generation itself still succeeds; only verification rejects the proof.
  const expiredRequirement: X402PaymentRequirement = {
    ...requirement,
    nonce: "nonce-expired-0001",
    expiry: Date.now() - 1000,
  };
  const expiredReceipt = handler.generateReceipt(expiredRequirement);
  assert.strictEqual(handler.verifyReceipt(expiredReceipt, expiredRequirement), false);

  console.log("✅ All avail-vector-indexer test assertions passed successfully!");
}

runTests();
