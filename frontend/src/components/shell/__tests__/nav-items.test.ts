import { describe, expect, it } from "vitest";
import { ADD_SALE_HREF, PRIMARY_NAV, SECONDARY_NAV } from "../nav-items";

describe("navigation model (PRD §3.1)", () => {
  it("keeps the mobile primary destinations in order", () => {
    expect(PRIMARY_NAV.map((item) => item.href)).toEqual([
      "/dashboard",
      "/records",
      "/customers",
    ]);
  });

  it("makes Add Sale the prominent primary action", () => {
    expect(ADD_SALE_HREF).toBe("/sales/new");
  });

  it("holds every secondary destination from the More menu", () => {
    expect(SECONDARY_NAV.map((item) => item.href)).toEqual([
      "/payments",
      "/products",
      "/deliveries",
      "/reports",
      "/settings",
      "/help",
    ]);
  });

  it("uses only internal absolute routes", () => {
    for (const item of [...PRIMARY_NAV, ...SECONDARY_NAV]) {
      expect(item.href.startsWith("/")).toBe(true);
    }
  });
});
