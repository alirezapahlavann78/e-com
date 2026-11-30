import { buildTemplate, isNotificationTemplate } from "./templates";

describe("notification templates", () => {
  it("renders the refund email with amount and reference", () => {
    const rendered = buildTemplate("refund.processed", {
      orderNumber: "AGH-1001",
      amount: 350000,
      reference: "SBXRF-9",
      method: "GATEWAY",
    });
    expect(rendered.subject).toContain("AGH-1001");
    expect(rendered.text).toContain("AGH-1001");
    expect(rendered.text).toContain("SBXRF-9");
    expect(rendered.html).toContain("SBXRF-9");
  });

  it("renders both auth emails with their links", () => {
    const verify = buildTemplate("auth.verify", {
      link: "http://localhost:3000/account/verify-email?token=abc",
      expiresAt: new Date("2026-01-01T00:00:00Z").toISOString(),
    });
    expect(verify.text).toContain("verify-email?token=abc");
    expect(verify.html).toContain("verify-email?token=abc");

    const reset = buildTemplate("auth.password_reset", {
      link: "http://localhost:3000/account/reset-password?token=xyz",
    });
    expect(reset.text).toContain("reset-password?token=xyz");
  });

  it("rejects unknown template names", () => {
    expect(isNotificationTemplate("refund.processed")).toBe(true);
    expect(isNotificationTemplate("auth.verify")).toBe(true);
    expect(isNotificationTemplate("made.up")).toBe(false);
  });
});
