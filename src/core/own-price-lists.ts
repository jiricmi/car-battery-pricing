// The user's own Price lists as typed in Nastavení (docs/spec.md §5.5): the
// form's draft and its check into the terms of each Price band.
import { rejected } from "./command.ts";
import { localDate, shiftDay } from "./dates.ts";
import type { Doc, PriceBand, PriceList } from "./doc.ts";
import type { Terms } from "./estimate.ts";
import { formatTyped } from "./format.ts";
import { decimalPlaces, isBlank, parseDecimal } from "./parse.ts";
import { checkPrice } from "./price-field.ts";
import { currentPlan, findPriceList, planPriceLists, type PriceListId } from "./price-lists.ts";

/** One Price band's terms as typed. */
export type PriceBandDraft = {
  name: string;
  /** "Kč/kWh", e.g. "12,50". */
  pricePerKwh: string;
  /** "Min zdarma", e.g. "30". */
  freeMinutes: string;
  /** "Kč/min pak", e.g. "2"; "0" = no minute fee. */
  feePerMinute: string;
};

/** A Price list's form as typed; the Price bands in the Price list's order. */
export type PriceListDraft = Pick<PriceList, "operator" | "plan" | "validFrom"> & { bands: PriceBandDraft[] };

/** The form of `Upravit`; `null` when there's no such Price list. */
export function priceListDraft({ settings }: Doc, id: PriceListId): PriceListDraft | null {
  const list = findPriceList(settings, id);
  return list ? draftOf(list) : null;
}

/**
 * The form of `＋ Nový ceník od…`: a copy of the current Plan's newest Price
 * list from tomorrow, or from the first day it can start on. `null` when the
 * Plan has none.
 */
export function newPriceListDraft({ settings }: Doc, operator: string, now: Date): PriceListDraft | null {
  const newest = planPriceLists(settings, operator, currentPlan(settings, operator))[0];
  if (!newest) return null;
  const today = localDate(now);
  const after = newest.validFrom !== null && newest.validFrom > today ? newest.validFrom : today;
  return { ...draftOf(newest), validFrom: shiftDay(after, 1) };
}

function draftOf({ operator, plan, validFrom, bands }: PriceList): PriceListDraft {
  return {
    operator,
    plan,
    validFrom,
    bands: bands.map(({ name, pricePerKwh, freeMinutes, feePerMinute }) => ({
      name,
      pricePerKwh: formatTyped(pricePerKwh),
      freeMinutes: formatTyped(freeMinutes),
      feePerMinute: formatTyped(feePerMinute),
    })),
  };
}

/** `bands` with the typed terms, or what is wrong with them (Czech). */
export function withTypedTerms(
  bands: PriceBand[],
  drafts: PriceBandDraft[],
): { ok: true; bands: PriceBand[] } | { ok: false; error: string } {
  const typed: PriceBand[] = [];
  for (const [index, band] of bands.entries()) {
    const draft = drafts[index];
    if (draft?.name !== band.name) return rejected(`Zadejte pásmo ${band.name}.`);
    const terms = checkTerms(draft);
    if (!terms.ok) return rejected(`${band.name}: ${terms.error}`);
    typed.push({ ...band, ...terms.terms });
  }
  return { ok: true, bands: typed };
}

function checkTerms(draft: PriceBandDraft): { ok: true; terms: Terms } | { ok: false; error: string } {
  const price = checkPrice(draft.pricePerKwh);
  if (!price.ok) return price;

  if (isBlank(draft.freeMinutes)) return rejected("Zadejte minuty zdarma, nebo 0.");
  const freeMinutes = parseDecimal(draft.freeMinutes);
  if (freeMinutes === null) return rejected("Minuty zdarma musí být číslo, např. 30.");
  if (freeMinutes < 0) return rejected("Minuty zdarma nemůžou být záporné.");
  if (!Number.isInteger(freeMinutes)) return rejected("Minuty zdarma musí být celé číslo.");

  if (isBlank(draft.feePerMinute)) return rejected("Zadejte poplatek za minutu, nebo 0.");
  const feePerMinute = parseDecimal(draft.feePerMinute);
  if (feePerMinute === null) return rejected("Poplatek za minutu musí být číslo, např. 2.");
  if (feePerMinute < 0) return rejected("Poplatek za minutu nemůže být záporný.");
  if (decimalPlaces(draft.feePerMinute) > 2) return rejected("Poplatek za minutu může mít nejvýš 2 desetinná místa.");

  return { ok: true, terms: { pricePerKwh: price.price, freeMinutes, feePerMinute } };
}
