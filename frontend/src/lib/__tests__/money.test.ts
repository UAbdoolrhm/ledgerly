import { describe, expect, it } from "vitest";
import {
  computeSaleTotals,
  derivePaymentState,
  formatMoney,
  sumPayments,
  toDecimal,
} from "../money";

describe("computeSaleTotals", () => {
  it("computes a single line sale", () => {
    const t = computeSaleTotals({ items: [{ quantity: "5", unitPrice: "1000" }] });
    expect(t.subtotal).toBe("5000.00");
    expect(t.total).toBe("5000.00");
    expect(t.balance).toBe("5000.00");
  });

  it("sums multiple lines with line discounts (PRD §4 Screen 4)", () => {
    const t = computeSaleTotals({
      items: [
        { quantity: "5", unitPrice: "1000", discount: "50" },
        { quantity: "3", unitPrice: "250.50" },
      ],
    });
    // line 1: 5000 − 50 = 4950 · line 2: 3 × 250.50 = 751.50
    expect(t.lines[0].net).toBe("4950.00");
    expect(t.lines[1].net).toBe("751.50");
    expect(t.subtotal).toBe("5701.50");
    expect(t.total).toBe("5701.50");
  });

  it("applies the order discount and clamps at zero", () => {
    const t = computeSaleTotals({
      items: [{ quantity: "1", unitPrice: "1000" }],
      orderDiscount: "1200",
    });
    expect(t.total).toBe("0.00");
    expect(t.balance).toBe("0.00");
  });

  it("derives balance from amount paid", () => {
    const t = computeSaleTotals({
      items: [{ quantity: "2", unitPrice: "1000" }],
      amountPaid: "1500",
    });
    expect(t.total).toBe("2000.00");
    expect(t.amountPaid).toBe("1500.00");
    expect(t.balance).toBe("500.00");
  });

  it("never produces binary floating-point artifacts", () => {
    expect(computeSaleTotals({ items: [{ quantity: "3", unitPrice: "0.1" }] }).total).toBe("0.30");
    expect(computeSaleTotals({ items: [{ quantity: "0.1", unitPrice: "3" }] }).total).toBe("0.30");
    expect(toDecimal("0.1").plus("0.2").toFixed(2)).toBe("0.30");
  });

  it("clamps balance at zero when overpaid locally (server still rejects)", () => {
    const t = computeSaleTotals({
      items: [{ quantity: "1", unitPrice: "100" }],
      amountPaid: "250",
    });
    expect(t.balance).toBe("0.00");
  });
});

describe("derivePaymentState", () => {
  it("reports unpaid when nothing was paid", () => {
    const s = derivePaymentState({ total_amount: "2000.00", amount_paid: "0" });
    expect(s.status).toBe("unpaid");
    expect(s.amountPaid).toBe("0.00");
    expect(s.balance).toBe("2000.00");
  });

  it("reports partial when paid < total", () => {
    const s = derivePaymentState({ total_amount: "2000.00", amount_paid: "500" });
    expect(s.status).toBe("partially_paid");
    expect(s.balance).toBe("1500.00");
  });

  it("reports paid when balance is zero", () => {
    const s = derivePaymentState({ total_amount: "2000.00", amount_paid: "2000" });
    expect(s.status).toBe("paid");
    expect(s.balance).toBe("0.00");
  });

  it("returns nulls (no invented numbers) without payment info", () => {
    const s = derivePaymentState({ total_amount: "2000.00" });
    expect(s.amountPaid).toBeNull();
    expect(s.balance).toBeNull();
    expect(s.status).toBeNull();
  });

  it("sums a payments array when amount_paid is absent, ignoring voided", () => {
    const s = derivePaymentState({
      total_amount: "2000.00",
      payments: [
        { amount: "500" },
        { amount: "300", status: "voided" },
        { amount: "500" },
      ],
    });
    expect(s.amountPaid).toBe("1000.00");
    expect(s.balance).toBe("1000.00");
    expect(s.status).toBe("partially_paid");
  });
});

describe("sumPayments", () => {
  it("excludes voided payments", () => {
    const sum = sumPayments([
      { amount: "100" },
      { amount: "50", status: "voided" },
      { amount: "25", status: "recorded" },
    ]);
    expect(sum.toFixed(2)).toBe("125.00");
  });
});

describe("formatMoney", () => {
  it("formats NGN with two decimals and tabular-friendly output", () => {
    expect(formatMoney("1500", "NGN")).toBe("₦1,500.00");
  });

  it("hides the symbol on request", () => {
    expect(formatMoney("1500", "NGN", { hideSymbol: true })).toBe("1,500.00");
  });
});
