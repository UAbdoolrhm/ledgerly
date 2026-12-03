import { describe, expect, it } from "vitest";
import {
  newSaleSchema,
  paymentExceedsBalance,
  recordPaymentSchema,
  saleItemSchema,
} from "../validation";

function validSale() {
  return {
    sale_date: "2026-12-03",
    customer_mode: "walk_in" as const,
    // Widened so individual tests can mutate/push arbitrary item fields;
    // the schema itself (safeParse) is what validates the shape.
    items: [
      { source: "custom" as const, custom_name: "Ankara fabric", quantity: "5", unit: "yard", unit_price: "2000" },
    ] as Array<Record<string, unknown>>,
    delivery_required: false,
  };
}

describe("newSaleSchema", () => {
  it("accepts a valid walk-in sale with one custom item", () => {
    const result = newSaleSchema.safeParse(validSale());
    expect(result.success).toBe(true);
  });

  it("accepts multiple items", () => {
    const sale = validSale();
    sale.items.push({
      source: "product" as const,
      product_name: "Plain cotton",
      quantity: "3",
      unit: "yard",
      unit_price: "1500",
    });
    expect(newSaleSchema.safeParse(sale).success).toBe(true);
  });

  it("rejects quantity of zero", () => {
    const sale = validSale();
    sale.items[0].quantity = "0";
    const result = newSaleSchema.safeParse(sale);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Quantity must be greater than zero");
  });

  it("rejects a negative unit price", () => {
    const sale = validSale();
    sale.items[0].unit_price = "-5";
    expect(newSaleSchema.safeParse(sale).success).toBe(false);
  });

  it("rejects a line discount larger than the line total", () => {
    const sale = validSale();
    sale.items[0].discount = "99999";
    const result = newSaleSchema.safeParse(sale);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Discount cannot exceed the line total");
  });

  it("requires a payment method when amount paid is positive", () => {
    const sale = { ...validSale(), amount_paid: "5000" };
    const result = newSaleSchema.safeParse(sale);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Choose a payment method");
  });

  it("accepts a positive payment with a method", () => {
    const sale = { ...validSale(), amount_paid: "5000", payment_method: "cash" };
    expect(newSaleSchema.safeParse(sale).success).toBe(true);
  });

  it("rejects payment above the amount due", () => {
    const sale = {
      ...validSale(),
      amount_paid: "99999",
      payment_method: "cash",
    };
    const result = newSaleSchema.safeParse(sale);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("cannot exceed the amount due");
  });

  it("requires a delivery address when delivery is requested", () => {
    const sale = { ...validSale(), delivery_required: true };
    const result = newSaleSchema.safeParse(sale);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Delivery address is required");
  });

  it("requires selecting a customer in 'existing' mode", () => {
    const sale = { ...validSale(), customer_mode: "existing" as const };
    const result = newSaleSchema.safeParse(sale);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Select a customer");
  });
});

describe("saleItemSchema", () => {
  it("requires a name for custom items", () => {
    const result = saleItemSchema.safeParse({
      source: "custom",
      quantity: "1",
      unit: "piece",
      unit_price: "100",
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("Enter an item name");
  });
});

describe("recordPaymentSchema", () => {
  it("requires a positive amount", () => {
    const result = recordPaymentSchema.safeParse({
      amount: "0",
      payment_method: "cash",
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain("greater than zero");
  });

  it("accepts a valid payment", () => {
    expect(
      recordPaymentSchema.safeParse({
        amount: "1500.50",
        payment_method: "bank_transfer",
        payment_date: "2026-12-03",
      }).success,
    ).toBe(true);
  });
});

describe("paymentExceedsBalance", () => {
  it("flags payments above the balance", () => {
    expect(paymentExceedsBalance("100", "99.99")).toBe(true);
    expect(paymentExceedsBalance("100", "100")).toBe(false);
    expect(paymentExceedsBalance("99.99", "100")).toBe(false);
  });
});
