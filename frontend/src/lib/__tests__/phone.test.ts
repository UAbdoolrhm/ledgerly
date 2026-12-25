import { describe, expect, it } from "vitest";
import { formatPhone, isValidPhone, toE164, whatsappLink } from "../phone";

// Same cases as backend/tests/test_phone.py — the two must agree.
describe("toE164", () => {
  it.each([
    ["08031234567", "+2348031234567"],
    ["0803 123 4567", "+2348031234567"],
    ["8031234567", "+2348031234567"],
    ["2348031234567", "+2348031234567"],
    ["+234 803 123 4567", "+2348031234567"],
    ["002348031234567", "+2348031234567"],
    ["+44 20 7946 0958", "+442079460958"],
    ["(0803) 123-4567", "+2348031234567"],
  ])("%s -> %s", (raw, expected) => {
    expect(toE164(raw)).toBe(expected);
  });

  it("treats blank input as no number", () => {
    expect(toE164("")).toBeNull();
    expect(toE164("   ")).toBeNull();
    expect(toE164(null)).toBeNull();
  });

  it.each(["0803123", "080312345678", "phone", "+0123456789", "12"])("rejects %s", (raw) => {
    expect(isValidPhone(raw)).toBe(false);
  });
});

describe("formatPhone", () => {
  it("shows Nigerian numbers in local form", () => {
    expect(formatPhone("+2348031234567")).toBe("0803 123 4567");
  });
  it("leaves international numbers in E.164", () => {
    expect(formatPhone("+442079460958")).toBe("+442079460958");
  });
});

describe("whatsappLink", () => {
  it("uses E.164 digits without the plus", () => {
    expect(whatsappLink("0803 123 4567", "Hi")).toBe("https://wa.me/2348031234567?text=Hi");
  });
});
