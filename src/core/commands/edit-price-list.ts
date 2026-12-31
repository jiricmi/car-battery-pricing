import { rejected, type Command } from "../command.ts";
import { withTypedTerms, type PriceListDraft } from "../own-price-lists.ts";
import { priceListName } from "../price-list-format.ts";
import { findPriceList, isAsBundled, withOwnPriceList, withoutOwnPriceList } from "../price-lists.ts";

/**
 * Changes the terms of a Price list's bands. A bundled one stays as it came
 * and the user's version replaces it; terms equal to the bundled ones leave
 * none. Logged Sessions keep their own snapshots.
 */
export const editPriceList: Command<PriceListDraft> = (doc, { bands: drafts, ...id }) => {
  const list = findPriceList(doc.settings, id);
  if (!list) return rejected(`Tento ceník ${priceListName(id)} neznám.`);
  const bands = withTypedTerms(list.bands, drafts);
  if (!bands.ok) return bands;
  const edited = { ...list, bands: bands.bands };
  const settings = isAsBundled(edited)
    ? withoutOwnPriceList(doc.settings, id)
    : withOwnPriceList(doc.settings, edited);
  return { ok: true, doc: { ...doc, settings } };
};
