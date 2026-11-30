/**
 * Pure money helpers for refunds. Kept out of the service so the cap rules are
 * unit-testable without a database, and so every caller rounds identically.
 */

export interface RefundLike {
  amount: unknown;
  status?: string | null;
}

const round = (value: number) => Math.round(value * 100) / 100;

export function normalizeRefundAmount(input: unknown): number | null {
  const value = typeof input === "string" ? Number(input) : Number(input);
  if (!Number.isFinite(value)) return null;
  const rounded = round(value);
  return rounded > 0 ? rounded : null;
}

export function refundableSummary(paymentAmount: unknown, refunds: RefundLike[] = []) {
  const paid = round(Number(paymentAmount) || 0);
  const refunded = round(
    refunds
      .filter((refund) => (refund.status ?? "PROCESSED") === "PROCESSED")
      .reduce((sum, refund) => sum + (Number(refund.amount) || 0), 0),
  );
  const remaining = round(Math.max(0, paid - refunded));
  return { paid, refunded, remaining, fullyRefunded: paid > 0 && refunded >= paid - 0.005 };
}

/** True when `amount` fits into what is still refundable (0.01 tolerance). */
export function fitsWithinRemaining(amount: number, remaining: number) {
  return amount <= round(remaining) + 0.001;
}
