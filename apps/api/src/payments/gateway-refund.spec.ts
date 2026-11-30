import { SandboxGateway } from "./sandbox.gateway";
import { ZarinpalGateway } from "./zarinpal.gateway";

describe("refund support per gateway", () => {
  it("sandbox moves the money and returns a reference id", async () => {
    const gateway = new SandboxGateway("http://localhost:3000");
    const result = await gateway.refund({ authority: "SBX-1", amount: 120000, currency: "IRR" });
    expect(gateway.refundSupported).toBe(true);
    expect(result.status).toBe("PROCESSED");
    expect(result.refId).toMatch(/^SBXRF/);
  });

  it("zarinpal reports UNSUPPORTED instead of pretending to refund", async () => {
    const gateway = new ZarinpalGateway({ merchantId: "zzz-test", sandbox: true });
    const result = await gateway.refund({ authority: "A0000001", amount: 120000, currency: "IRR" });
    expect(gateway.refundSupported).toBe(false);
    expect(result.status).toBe("UNSUPPORTED");
    expect(result.message).toContain("refund");
  });
});
