import { describe, expect, it } from "vitest";
import { normalizeEmail, normalizePhone } from "@/lib/domain/phone";
import { findDuplicates, type ExistingLeadKey } from "@/lib/domain/duplicates";
import { leadInputSchema, publicEnquirySchema } from "@/lib/validation/lead";

describe("normalizePhone", () => {
  it.each([
    ["98100 12345", "+919810012345"],
    ["+91 98100-12345", "+919810012345"],
    ["09810012345", "+919810012345"],
    ["919810012345", "+919810012345"],
    ["0091 9810012345", "+919810012345"],
    ["+14155552671", "+14155552671"],
  ])("%s -> %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));

  it.each(["", "abc", "12345", "+91 12345 67890", "98100"])("rejects %s", (input) => expect(normalizePhone(input)).toBeNull());
  it("normalises email case and whitespace", () => expect(normalizeEmail("  A@B.Com ")).toBe("a@b.com"));
});

describe("findDuplicates", () => {
  const existing: ExistingLeadKey[] = [
    { id: "1", customer_name: "Asha", phone_normalized: "+919810012345", email_normalized: "asha@x.com" },
    { id: "2", customer_name: "Ravi", phone_normalized: "+919810099999", alt_phone_normalized: "+919810011111", email_normalized: null },
    { id: "3", customer_name: "Old", phone_normalized: "+919810012345", email_normalized: null, archived_at: "2025-01-01" },
  ];
  it("matches on mobile regardless of formatting and ignores archived leads", () => {
    const m = findDuplicates({ phone_normalized: normalizePhone("098100 12345"), email_normalized: null }, existing);
    expect(m.map((x) => x.lead.id)).toEqual(["1"]);
    expect(m[0]!.reasons).toEqual(["mobile"]);
  });
  it("matches on email and alternate number", () => {
    const m = findDuplicates({ phone_normalized: "+919810011111", email_normalized: "asha@x.com" }, existing);
    expect(m.map((x) => [x.lead.id, x.reasons])).toEqual([["1", ["email"]], ["2", ["alternate_mobile"]]]);
  });
  it("returns nothing for a new customer", () => {
    expect(findDuplicates({ phone_normalized: "+919000000000", email_normalized: "n@x.com" }, existing)).toEqual([]);
  });
});

describe("lead validation", () => {
  it("accepts a minimal lead and applies defaults", () => {
    const r = leadInputSchema.parse({ customer_name: "Asha Rao", mobile: "98100 12345", email: "" });
    expect(r).toMatchObject({ transaction_type: "buy", priority: "medium", timeline: "unknown", email: undefined });
  });
  it("rejects bad phone, bad email and inverted budget", () => {
    const r = leadInputSchema.safeParse({ customer_name: "A", mobile: "123", email: "nope", budget_min: "200", budget_max: "100" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const paths = r.error.issues.map((i) => i.path[0]);
      expect(paths).toEqual(expect.arrayContaining(["customer_name", "mobile", "email"]));
    }
  });
  it("rejects inverted budget on its own", () => {
    const r = leadInputSchema.safeParse({ customer_name: "Asha", mobile: "9810012345", budget_min: 200, budget_max: 100 });
    expect(r.success).toBe(false);
  });
  it("public enquiry rejects unknown fields and a filled honeypot", () => {
    const ok = { name: "Asha", mobile: "9810012345" };
    expect(publicEnquirySchema.safeParse(ok).success).toBe(true);
    expect(publicEnquirySchema.safeParse({ ...ok, status: "won" }).success).toBe(false);
    expect(publicEnquirySchema.safeParse({ ...ok, website: "http://spam" }).success).toBe(false);
  });
});
