import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SIGNATURE_TOLERANCE_SECONDS = 300;

export function signPayload(secret: string, timestamp: number, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}

/** Verifies `timestamp.body` HMAC and rejects stale timestamps (replay protection). */
export function verifySignature(
  secret: string,
  { timestamp, signature, body }: { timestamp: string | null; signature: string | null; body: string },
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!secret || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > SIGNATURE_TOLERANCE_SECONDS) return false;
  return safeEqualHex(signPayload(secret, ts, body), signature);
}

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function generateIntakeKey(): string {
  return `bf_${randomBytes(24).toString("base64url")}`;
}

export function verifyIntakeKey(provided: string | null, storedHash: string | null): boolean {
  if (!provided || !storedHash) return false;
  return safeEqualHex(hashKey(provided), storedHash);
}
