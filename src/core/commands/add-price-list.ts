import { rejected, type Command } from "../command.ts";
import { isCalendarDate } from "../dates.ts";
import { formatDay } from "../format.ts";
import { withTypedTerms, type PriceListDraft } from "../own-price-lists.ts";
import { priceListName } from "../price-list-format.ts";
import { planPriceLists, withOwnPriceList } from "../price-lists.ts";

/**
 * Adds the user's own Price list to a Plan: a copy of its newest one with
 * the typed terms, from the typed day on. The previous one's end isn't
 * stored but follows from it, see `planPriceLists`.
 */
export const addPriceList: Command<PriceListDraft> = (doc, { operator, plan, validFrom, bands: drafts }) => {
  const newest = planPriceLists(doc.settings, operator, plan)[0];
  if (!newest) return rejected(`Tarif ${priceListName({ operator, plan })} neznám.`);
  if (validFrom === null || validFrom.trim() === "") return rejected("Zadejte, od kdy ceník platí.");
  if (!isCalendarDate(validFrom)) return rejected("Zadejte platné datum.");
  if (newest.validFrom !== null && validFrom <= newest.validFrom) {
    return rejected(`Nový ceník musí začínat později než poslední (${formatDay(newest.validFrom)}).`);
  }
  const bands = withTypedTerms(newest.bands, drafts);
  if (!bands.ok) return bands;
  const added = { ...newest, validFrom, validTo: null, source: null, bands: bands.bands };
  return { ok: true, doc: { ...doc, settings: withOwnPriceList(doc.settings, added) } };
};
