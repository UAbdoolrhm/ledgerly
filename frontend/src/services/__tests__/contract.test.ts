import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toSaleCreatePayload } from "../sales";
import type { CreateSaleInput } from "@/types/api";
import {
  DELIVERY_STATUSES,
  PAYMENT_RECORD_STATUSES,
  PAYMENT_STATUSES,
  SALE_STATUSES,
} from "@/lib/units";

// Shared with backend/tests/test_contract.py — change both sides together.
const contract = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../../contracts/sale-create.json"), "utf-8"),
) as { form_input: CreateSaleInput; api_payload: Record<string, unknown> };

describe("sale-create contract", () => {
  it("turns the form's input into exactly the payload the backend expects", () => {
    expect(toSaleCreatePayload(contract.form_input)).toEqual(contract.api_payload);
  });

  it("never sends the form-only field names", () => {
    const payload = toSaleCreatePayload(contract.form_input);
    expect(payload).not.toHaveProperty("order_discount");
    expect(payload).not.toHaveProperty("delivery_expected_date");
  });
});

describe("status vocabulary contract", () => {
  const statuses = JSON.parse(
    readFileSync(path.resolve(__dirname, "../../../../contracts/statuses.json"), "utf-8"),
  ) as Record<string, string[]>;

  it("matches the backend's lists (PRD §5.9)", () => {
    expect([...PAYMENT_STATUSES]).toEqual(statuses.payment_status);
    expect([...SALE_STATUSES]).toEqual(statuses.sale_status);
    expect([...PAYMENT_RECORD_STATUSES]).toEqual(statuses.payment_record_status);
    expect([...DELIVERY_STATUSES]).toEqual(statuses.delivery_status);
  });
});
