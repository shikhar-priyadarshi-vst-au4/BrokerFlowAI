import { describe, expect, it } from "vitest";
import { generateIntakeKey, hashKey, signPayload, verifyIntakeKey, verifySignature } from "@/lib/security/signature";
import { RateLimiter } from "@/lib/security/rate-limit";
import { dayBounds } from "@/lib/time";

describe("webhook signatures", () => {
  const secret = "s3cret";
  const now = 1_800_000_000;
  const body = '{"workflow":"follow_up_due"}';
  const sig = signPayload(secret, now, body);
  it("accepts a valid signature", () => expect(verifySignature(secret, { timestamp: String(now), signature: sig, body }, now)).toBe(true));
  it("rejects tampered body, wrong secret, missing headers", () => {
    expect(verifySignature(secret, { timestamp: String(now), signature: sig, body: body + " " }, now)).toBe(false);
    expect(verifySignature("other", { timestamp: String(now), signature: sig, body }, now)).toBe(false);
    expect(verifySignature(secret, { timestamp: null, signature: sig, body }, now)).toBe(false);
    expect(verifySignature("", { timestamp: String(now), signature: sig, body }, now)).toBe(false);
    expect(verifySignature(secret, { timestamp: String(now), signature: "zz", body }, now)).toBe(false);
  });
  it("rejects replays outside the tolerance window", () => {
    expect(verifySignature(secret, { timestamp: String(now), signature: sig, body }, now + 301)).toBe(false);
    expect(verifySignature(secret, { timestamp: String(now), signature: sig, body }, now + 299)).toBe(true);
  });
});

describe("intake keys", () => {
  it("verifies only the matching key", () => {
    const k = generateIntakeKey();
    expect(verifyIntakeKey(k, hashKey(k))).toBe(true);
    expect(verifyIntakeKey(k + "x", hashKey(k))).toBe(false);
    expect(verifyIntakeKey(null, hashKey(k))).toBe(false);
    expect(verifyIntakeKey(k, null)).toBe(false);
  });
});

describe("RateLimiter", () => {
  it("blocks after the limit and resets after the window", () => {
    const rl = new RateLimiter(2, 1000);
    expect(rl.check("ip", 0).allowed).toBe(true);
    expect(rl.check("ip", 1).allowed).toBe(true);
    const blocked = rl.check("ip", 2);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(1);
    expect(rl.check("other", 2).allowed).toBe(true);
    expect(rl.check("ip", 1001).allowed).toBe(true);
  });
});

describe("dayBounds", () => {
  it("returns IST midnight boundaries", () => {
    const { start, end } = dayBounds(new Date("2026-03-10T20:00:00Z"), "Asia/Kolkata"); // 01:30 on the 11th IST
    expect(start.toISOString()).toBe("2026-03-10T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-03-11T18:30:00.000Z");
  });
  it("handles a DST zone", () => {
    const { start, end } = dayBounds(new Date("2026-07-01T12:00:00Z"), "America/New_York");
    expect(start.toISOString()).toBe("2026-07-01T04:00:00.000Z");
    expect(end.toISOString()).toBe("2026-07-02T04:00:00.000Z");
  });
});
