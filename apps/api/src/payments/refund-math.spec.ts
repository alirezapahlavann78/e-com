import { fitsWithinRemaining, normalizeRefundAmount, refundableSummary } from "./refund-math";

describe("normalizeRefundAmount", () => {
  it("rounds to two decimals and rejects non-money input", () => {
    expect(normalizeRefundAmount("125000.456")).toBe(125000.46);
    expect(normalizeRefundAmount(0)).toBeNull();
    expect(normalizeRefundAmount(-5)).toBeNull();
    expect(normalizeRefundAmount("abc")).toBeNull();
    expect(normalizeRefundAmount(null)).toBeNull();
  });
});

describe("refundableSummary", () => {
  it("counts only PROCESSED refunds against the paid amount", () => {
    const summary = refundableSummary("500000", [
      { amount: "100000", status: "PROCESSED" },
      { amount: "50000", status: "FAILED" },
      { amount: 25000.5, status: "PROCESSED" },
    ]);
    expect(summary).toEqual({ paid: 500000, refunded: 125000.5, remaining: 374999.5, fullyRefunded: false });
  });

  it("treats a fully refunded payment as closed without going negative", () => {
    const summary = refundableSummary(200000, [
      { amount: 120000, status: "PROCESSED" },
      { amount: 80000, status: "PROCESSED" },
    ]);
    expect(summary.fullyRefunded).toBe(true);
    expect(summary.remaining).toBe(0);
  });

  it("ignores refunds of orders that were never paid", () => {
    expect(refundableSummary(0, [{ amount: 1000, status: "PROCESSED" }])).toMatchObject({ paid: 0, fullyRefunded: false });
  });
});

describe("fitsWithinRemaining", () => {
  it("allows the exact remaining amount and blocks one toman more", () => {
    expect(fitsWithinRemaining(374999.5, 374999.5)).toBe(true);
    expect(fitsWithinRemaining(375000.5, 374999.5)).toBe(false);
  });
});
