import crypto from "crypto";
import { AgentConfig, ExecutionRecord, X402Receipt } from "../types";
import { X402PaymentHandler } from "../x402/client";

/**
 * AvailVectorIndexer
 * Avail DA Blockchain Vectorized Transaction History & Blob Indexer
 */
export class AvailVectorIndexer {
  private readonly config: AgentConfig;
  private readonly records: Map<string, ExecutionRecord> = new Map();
  private readonly paymentHandler: X402PaymentHandler;

  constructor(config: AgentConfig, privateKey: string) {
    this.config = config;
    this.paymentHandler = new X402PaymentHandler(privateKey, config.accountAddress);
  }

  public initialize(): void {
    console.log(`[AvailVectorIndexer] Initialized for agent ${this.config.agentId} on Kite Network (chainId: 2368)`);
  }

  public processOperation(payload: Record<string, unknown>, receipt?: X402Receipt): ExecutionRecord {
    if (payload === null || payload === undefined || typeof payload !== "object" || Array.isArray(payload)) {
      throw new TypeError("[AvailVectorIndexer] processOperation requires a non-null object payload");
    }

    if (receipt !== undefined && (receipt === null || typeof receipt !== "object")) {
      throw new TypeError("[AvailVectorIndexer] processOperation received an invalid receipt");
    }

    const id = `op_${crypto.randomBytes(8).toString("hex")}`;
    const payloadStr = JSON.stringify(payload);
    const digest = crypto.createHash("sha256").update(payloadStr).digest("hex");

    const record: ExecutionRecord = {
      id,
      status: receipt ? "VERIFIED" : "PENDING",
      timestamp: Date.now(),
      payloadDigest: digest,
      receipt,
    };

    this.records.set(id, record);
    return record;
  }

  public getRecord(id: string): ExecutionRecord | undefined {
    return this.records.get(id);
  }

  public getStats(): { totalRecords: number; verifiedCount: number } {
    let verified = 0;
    for (const rec of this.records.values()) {
      if (this.isVerified(rec)) verified++;
    }
    return { totalRecords: this.records.size, verifiedCount: verified };
  }

  private isVerified(record: ExecutionRecord): boolean {
    return record.status === "VERIFIED";
  }
}
