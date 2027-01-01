import crypto from "crypto";
import { X402PaymentRequirement, X402Receipt } from "../types";

/**
 * Handles x402 payment challenges and signed receipts for HTTP 402 Payment Required flows.
 *
 * The handler parses `WWW-Authenticate` challenge headers, generates HMAC-signed receipts
 * for outgoing payments, and verifies receipts on the payee side. A typical flow is:
 *
 * 1. The payer receives a `402 Payment Required` response and calls
 *    {@link parseChallenge} with its `WWW-Authenticate` header.
 * 2. The payer calls {@link generateReceipt} to produce a signed receipt for the parsed
 *    requirement and sends it back to the payee.
 * 3. The payee calls {@link verifyReceipt} to check that the receipt satisfies the
 *    original requirement.
 *
 * Receipts are signed with HMAC-SHA256 using the handler's private key; this class does
 * not submit or validate any on-chain transaction itself.
 */
export class X402PaymentHandler {
  private readonly privateKey: string;
  public readonly accountAddress: string;

  /**
   * @param privateKey Secret key used to sign generated receipts (HMAC-SHA256).
   * @param accountAddress Address of the payer account associated with this handler.
   */
  constructor(privateKey: string, accountAddress: string) {
    this.privateKey = privateKey;
    this.accountAddress = accountAddress;
  }

  /**
   * Parse a `WWW-Authenticate` header from an HTTP 402 Payment Required response.
   *
   * The header is expected to be a comma-separated list of `key=value` pairs. Known keys
   * include `payee`, `amount`, `token`, `nonce`, and `expiry`; unknown keys are ignored.
   * Surrounding double quotes on values are stripped. Defaults are applied for `scheme`
   * (`"x402"`), `chainId` (`2368`), and `network` (`"kite-testnet"`).
   *
   * @param headerValue Raw `WWW-Authenticate` header value from the 402 response.
   * @returns The parsed payment requirement, with `amount` converted to a `bigint` and
   * `expiry` parsed as an integer timestamp.
   * @throws {Error} If `headerValue` is not a non-empty string, if any segment is missing
   * an `=` separator, or if `amount`/`expiry` values are not non-negative integers.
   */
  public parseChallenge(headerValue: string): X402PaymentRequirement {
    if (typeof headerValue !== "string" || headerValue.trim().length === 0) {
      throw new Error("x402 challenge header must be a non-empty string");
    }

    const parts = headerValue.split(",").map((s) => s.trim());
    const result: Partial<X402PaymentRequirement> = {
      scheme: "x402",
      chainId: 2368,
      network: "kite-testnet",
    };

    for (const part of parts) {
      if (part.length === 0) continue;
      const separatorIndex = part.indexOf("=");
      if (separatorIndex <= 0) {
        throw new Error(`Malformed x402 challenge segment: ${part}`);
      }

      const key = part.slice(0, separatorIndex).trim();
      const val = part
        .slice(separatorIndex + 1)
        .trim()
        .replace(/^"|"$/g, "");

      if (key === "payee") result.payee = val;
      if (key === "amount") {
        if (!/^\d+$/.test(val)) {
          throw new Error(`Invalid x402 amount: ${val}`);
        }
        result.amount = BigInt(val);
      }
      if (key === "token") result.tokenAddress = val;
      if (key === "nonce") result.nonce = val;
      if (key === "expiry") {
        if (!/^\d+$/.test(val)) {
          throw new Error(`Invalid x402 expiry: ${val}`);
        }
        const parsed = parseInt(val, 10);
        if (!Number.isFinite(parsed)) {
          throw new Error(`Invalid x402 expiry: ${val}`);
        }
        result.expiry = parsed;
      }
    }

    return result as X402PaymentRequirement;
  }

  /**
   * Generate a signed cryptographic receipt satisfying an x402 challenge.
   *
   * The receipt is signed with HMAC-SHA256 over a payload combining the generated receipt
   * ID, payer address, payee, amount, nonce, and timestamp. The signature binds the
   * receipt to this handler's `privateKey` and `accountAddress`, so the payee must share
   * the same key to reproduce it.
   *
   * @param req Payment requirement obtained from {@link parseChallenge}.
   * @returns A receipt containing a unique `receiptId`, payer/payee addresses, amount,
   * signature, and issuance timestamp (milliseconds since epoch).
   */
  public generateReceipt(req: X402PaymentRequirement): X402Receipt {
    const receiptId = `rcpt_${crypto.randomBytes(12).toString("hex")}`;
    const timestamp = Date.now();
    const digestPayload = `${receiptId}:${this.accountAddress}:${req.payee}:${req.amount}:${req.nonce}:${timestamp}`;
    const signature = crypto.createHmac("sha256", this.privateKey).update(digestPayload).digest("hex");

    return {
      receiptId,
      payer: this.accountAddress,
      payee: req.payee,
      amount: req.amount,
      signature,
      timestamp,
    };
  }

  /**
   * Verify receipt authenticity on the payee side.
   *
   * Checks that the receipt payee matches the requirement (case-insensitively), that the
   * receipt amount is at least the required amount, that the requirement has not expired,
   * and that a non-empty signature is present.
   *
   * Note: this implementation only checks that a signature is present; it does not
   * recompute the HMAC digest. Callers requiring cryptographic verification should
   * re-derive the expected signature from the receipt fields and the shared key.
   *
   * @param receipt Receipt produced by {@link generateReceipt}.
   * @param req Payment requirement the receipt must satisfy.
   * @returns `true` if the receipt passes all checks, otherwise `false`.
   */
  public verifyReceipt(receipt: X402Receipt, req: X402PaymentRequirement): boolean {
    if (receipt.payee.toLowerCase() !== req.payee.toLowerCase()) return false;
    if (receipt.amount < req.amount) return false;
    if (Date.now() > req.expiry) return false;
    return Boolean(receipt.signature && receipt.signature.length > 0);
  }
}
