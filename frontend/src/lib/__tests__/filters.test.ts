import { describe, expect, it } from "vitest";
import { csvCell, matchesSearch, normalizePhone, telLink, toCsv, whatsappLink } from "../filters";

describe("whatsappLink", () => {
  it("converts an international Nigerian number", () => {
    expect(whatsappLink("+234 801 234 5678")).toBe("https://wa.me/2348012345678");
  });

  it("converts a local 0-prefixed number", () => {
    expect(whatsappLink("08031234567")).toBe("https://wa.me/2348031234567");
  });

  it("converts a 10-digit local number", () => {
    expect(whatsappLink("8031234567")).toBe("https://wa.me/2348031234567");
  });

  it("appends an encoded message", () => {
    expect(whatsappLink("08031234567", "Hello there")).toBe(
      "https://wa.me/2348031234567?text=Hello%20there",
    );
  });

  it("returns empty for missing numbers", () => {
    expect(whatsappLink(null)).toBe("");
    expect(whatsappLink("")).toBe("");
  });
});

describe("telLink", () => {
  it("normalizes to E.164", () => {
    expect(telLink("08031234567")).toBe("tel:+2348031234567");
    expect(telLink("+2348031234567")).toBe("tel:+2348031234567");
    expect(telLink("")).toBe("");
  });
});

describe("matchesSearch", () => {
  it("matches names case-insensitively", () => {
    expect(matchesSearch("ada", ["Ada Obi", "0803"])).toBe(true);
    expect(matchesSearch("zzz", ["Ada Obi"])).toBe(false);
  });

  it("matches phone numbers by digits", () => {
    expect(matchesSearch("803123", ["Ada", "+234 803 123 4567"])).toBe(true);
  });

  it("matches an empty query against everything", () => {
    expect(matchesSearch("", ["anything"])).toBe(true);
  });
});

describe("normalizePhone", () => {
  it("keeps digits and drops a redundant leading zero", () => {
    expect(normalizePhone("+234 803 123 4567")).toBe("2348031234567");
    expect(normalizePhone("08031234567")).toBe("8031234567");
    expect(normalizePhone(null)).toBe("");
  });
});

describe("CSV helpers", () => {
  it("quotes cells containing commas, quotes or newlines", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe("");
  });

  it("joins rows with CRLF", () => {
    const csv = toCsv(["Name", "Qty"], [["Ankara, fine", 2]]);
    expect(csv).toBe('Name,Qty\r\n"Ankara, fine",2');
  });
});
