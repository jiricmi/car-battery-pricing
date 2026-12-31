import { rejected, type Command } from "../command.ts";
import { priceListName } from "../price-list-format.ts";
import { ownKind, withoutOwnPriceList, type PriceListId } from "../price-lists.ts";

/**
 * Drops the user's version of a Price list: `Vrátit původní` on an edited
 * bundled one, `Smazat` on one they added.
 */
export const deleteOwnPriceList: Command<PriceListId> = (doc, id) =>
  ownKind(doc.settings, id) === null
    ? rejected(`Tento ceník ${priceListName(id)} není upravený ani vlastní.`)
    : { ok: true, doc: { ...doc, settings: withoutOwnPriceList(doc.settings, id) } };
