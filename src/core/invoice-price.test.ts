import { describe, expect, it } from "vitest";
import { invoicePrice, type InvoicePriceInput } from "./index.ts";

/** Spec case 5: night-tariff items from the supply owner's invoice, CZK/MWh. */
const invoice: InvoicePriceInput = {
  energy: "2500",
  distribution: "271,40",
  systemServices: "170",
  electricityTax: "28,30",
  other: "0",
  pricesExcludeVat: true,
};

describe("invoice price calculator", () => {
  it("adds 21 % VAT to prices without VAT: 3,59 Kč/kWh", () => {
    expect(invoicePrice(invoice)).toEqual({ ok: true, price: 3.59 });
  });

  it("takes prices as they are when the VAT toggle is off: 2,97 Kč/kWh", () => {
    expect(invoicePrice({ ...invoice, pricesExcludeVat: false })).toEqual({
      ok: true,
      price: 2.97,
    });
  });

  it("counts an empty field as 0", () => {
    expect(invoicePrice({ ...invoice, other: "", electricityTax: "  " })).toEqual({
      ok: true,
      price: 3.56,
    });
  });

  it("rejects a field that isn't a number", () => {
    expect(invoicePrice({ ...invoice, distribution: "abc" })).toEqual({
      ok: false,
      error: "Položky musí být čísla, např. 271,40.",
    });
  });

  it("rejects a negative item", () => {
    expect(invoicePrice({ ...invoice, other: "-10" })).toEqual({
      ok: false,
      error: "Položky nemohou být záporné.",
    });
  });

  it("has no price until something is filled in", () => {
    const empty = { energy: "", distribution: "", systemServices: "", electricityTax: "", other: "" };

    expect(invoicePrice({ ...empty, pricesExcludeVat: true })).toEqual({
      ok: false,
      error: "Vyplňte položky z faktury.",
    });
  });
});
