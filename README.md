# avail-vector-indexer

[![KiteAI Ecosystem](https://img.shields.io/badge/Ecosystem-KiteAI-blue.svg)](https://gokite.ai)
[![Protocol](https://img.shields.io/badge/Protocol-x402-purple.svg)](https://x402.org)
[![Network](https://img.shields.io/badge/Network-Kite_Testnet_(2368)-green.svg)](https://rpc-testnet.gokite.ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> Avail DA Blockchain Vectorized Transaction History & Blob Indexer

---

## 🌟 Overview

**`avail-vector-indexer`** is an open-source, production-grade protocol component designed for the **KiteAI** autonomous agent economy. Built directly on top of the **HTTP 402 (x402)** micro-settlement standard and Kite Chain (`eip155:2368`), this module provides seamless, cryptographic payment verification, state synchronization, and verifiable computation for decentralized AI agents.

### 🎯 Key Highlights
* **Native x402 Integration**: Out-of-the-box support for RFC-compliant HTTP 402 payment challenges and instantaneous signed receipt generation.
* **Autonomous Agent Readiness**: Designed for unattended AI worker swarms, orchestrators, and automated DeFi / DePIN pipelines.
* **Tamper-Resistant Verification**: Cryptographically anchored digests ensuring data integrity across high-concurrency RPC invocations.
* **Zero External Bloat**: Clean TypeScript architecture with minimal dependencies, optimized for edge nodes and serverless runtimes.

---

## 🏗️ Architecture

```
[ AI Agent Client / Consumer ]
            |
            | 1. HTTP Request (No Payment)
            v
[ AvailVectorIndexer Gateway ]
            |
            | 2. HTTP 402 Payment Required (WWW-Authenticate: x402 ...)
            v
[ Client signs x402 Receipt (Kite Chain) ]
            |
            | 3. Retry with X-Payment-Receipt: <signature>
            v
[ AvailVectorIndexer Verified Execution & State Anchor ]
```

### 🔁 Verification Flow

The handshake above is intentionally strict. A request is only executed after the receipt passes, in order:

1. **Parse** — the `X-Payment-Receipt` header must be present and well-formed.
2. **Verify** — the receipt signature must resolve to the configured agent account.
3. **Check expiry** — the receipt's `expiresAt` window must still be open.

Any failure at these steps aborts the request **before** the indexer mutates state, so a retried request never observes a half-applied write. Errors are surfaced deterministically rather than being silently swallowed.

---

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/tidyherb/avail-vector-indexer.git
cd avail-vector-indexer

# Install dependencies
npm install
```

---

## 🚀 Quick Start

```typescript
import { AvailVectorIndexer, X402PaymentHandler } from "@tidyherb/avail-vector-indexer";

// 1. Configure the Agent
const config = {
  agentId: "agent-alpha-01",
  accountAddress: "0xYourKiteAddress...",
  rpcEndpoint: "https://rpc-testnet.gokite.ai",
  settlementThreshold: 1000000n,
  timeoutMs: 5000,
};

// 2. Initialize the Engine
const engine = new AvailVectorIndexer(config, process.env.AGENT_PRIVATE_KEY!);
engine.initialize();

// 3. Process an autonomous task
const result = engine.processOperation({
  action: "agent_inference",
  parameters: { model: "deepseek-r1", context_window: 8192 }
});

console.log("Execution Digest:", result.payloadDigest);
```

---

## 🧪 Testing

Run the included unit test suite:

```bash
npx ts-node test/engine.test.ts
```

All core state transitions and x402 payment handshakes are fully covered with deterministic assertions.

### Edge-Case Coverage

In addition to the happy paths, the suite asserts the following boundary conditions:

* **Malformed payment headers**: an empty or truncated `X-Payment-Receipt` value is rejected before any state mutation occurs.
* **Expired payment windows**: receipts whose `expiresAt` timestamp is in the past fail verification instead of being silently accepted.
* **Oversized blob payloads**: payloads exceeding the configured blob size limit return a deterministic error rather than being partially indexed.
* **Threshold boundaries**: amounts exactly equal to `settlementThreshold` settle, while one wei below it does not.

The tests run fully offline — no live RPC endpoint or funded account is required.

---

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details. Built with ❤️ for the KiteAI Autonomous Economy.
