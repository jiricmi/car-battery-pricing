// The Price lists (docs/spec.md §3, §4): the ones bundled with the app, the
// user's own on top of them, and which one is valid for a Public Session.
import { shiftDay } from "./dates.ts";
import type { PriceBand, PriceList, Settings } from "./doc.ts";
import bundled from "./price-lists.json";

/** The Plan of each Operator with a bundled Price list, until the user picks another. */
export const DEFAULT_PLANS: Readonly<Record<string, string>> = {
  PRE: "START",
  "E.ON": "Drive",
  "ČEZ": "Basic",
  Shell: "Recharge",
};

/** What a Price band charges; a stored `pricing` has the same terms. */
export type Terms = Pick<PriceBand, "pricePerKwh" | "freeMinutes" | "feePerMinute">;

export function sameTerms(a: Terms, b: Terms): boolean {
  return a.pricePerKwh === b.pricePerKwh && a.freeMinutes === b.freeMinutes && a.feePerMinute === b.feePerMinute;
}

/** What identifies a Price list. */
export type PriceListId = Pick<PriceList, "operator" | "plan" | "validFrom">;

/** The Price lists that come with the app, whatever the user edited. */
export function bundledPriceLists(): PriceList[] {
  // JSON has no literal types; a test checks the shape.
  return bundled as PriceList[];
}

/** Every Price list the app knows: the bundled ones, each replaced by the user's with the same identity, then the user's others. */
export function knownPriceLists({ priceLists }: Pick<Settings, "priceLists">): PriceList[] {
  const own = (list: PriceList): PriceList | undefined => priceLists.find((candidate) => samePriceList(candidate, list));
  const added = priceLists.filter((list) => !bundledPriceLists().some((candidate) => samePriceList(candidate, list)));
  return [...bundledPriceLists().map((list) => own(list) ?? list), ...added];
}

/** The Price list as stored or bundled, its own `validTo` included; `undefined` when the app doesn't know it. */
export function findPriceList(settings: Pick<Settings, "priceLists">, id: PriceListId): PriceList | undefined {
  return knownPriceLists(settings).find((list) => samePriceList(list, id));
}

/** The user's version of a Price list: an edited bundled one, or one they added. Derived, as an app update can bundle an added one. */
export function ownKind({ priceLists }: Pick<Settings, "priceLists">, id: PriceListId): "edited" | "added" | null {
  if (!priceLists.some((list) => samePriceList(list, id))) return null;
  return bundledPriceLists().some((list) => samePriceList(list, id)) ? "edited" : "added";
}

/** Whether a Price list has the same bands and terms as the bundled one it replaces. */
export function isAsBundled(list: PriceList): boolean {
  const bundledOne = bundledPriceLists().find((candidate) => samePriceList(candidate, list));
  return (
    bundledOne?.bands.length === list.bands.length &&
    bundledOne.bands.every((band, index) => {
      const own = list.bands[index]!;
      return band.name === own.name && sameTerms(band, own);
    })
  );
}

/** The settings with `list` as the user's own, replacing their previous version of it. */
export function withOwnPriceList(settings: Settings, list: PriceList): Settings {
  return { ...settings, priceLists: [...withoutOwnPriceList(settings, list).priceLists, list] };
}

/** The settings without the user's version of a Price list; a bundled one is back as it came. */
export function withoutOwnPriceList(settings: Settings, id: PriceListId): Settings {
  return { ...settings, priceLists: settings.priceLists.filter((list) => !samePriceList(list, id)) };
}

/** The same Price list: equal Operator, Plan and `validFrom`. */
function samePriceList(a: PriceListId, b: PriceListId): boolean {
  return a.operator === b.operator && a.plan === b.plan && a.validFrom === b.validFrom;
}

/** The Operator's Plan: the user's, else the default one; `null` for an Operator without Price lists. */
export function currentPlan({ plans }: Pick<Settings, "plans">, operator: string): string | null {
  // An Operator can be any typed text, "constructor" too.
  if (Object.hasOwn(plans, operator)) return plans[operator]!;
  return Object.hasOwn(DEFAULT_PLANS, operator) ? DEFAULT_PLANS[operator]! : null;
}

/**
 * The Price lists of one Plan, newest first. Each ends at the latest the day
 * before the next one starts, whoever added that one: worked out here, never
 * stored, so it stays right when Price lists come and go.
 */
export function planPriceLists(settings: Pick<Settings, "priceLists">, operator: string, plan: string | null): PriceList[] {
  // "YYYY-MM-DD" strings compare in calendar order; no date is the earliest.
  return knownPriceLists(settings)
    .filter((list) => list.operator === operator && list.plan === plan)
    .sort((a, b) => ((a.validFrom ?? "") < (b.validFrom ?? "") ? 1 : -1))
    .map((list, index, newestFirst) => endedBy(newestFirst[index - 1], list));
}

function endedBy(next: PriceList | undefined, list: PriceList): PriceList {
  if (!next?.validFrom) return list;
  const dayBefore = shiftDay(next.validFrom, -1);
  return list.validTo !== null && list.validTo <= dayBefore ? list : { ...list, validTo: dayBefore };
}

/** The Price list of the Operator's current Plan valid on `date` ("YYYY-MM-DD"), or `null`. */
export function priceListOn(
  settings: Pick<Settings, "plans" | "priceLists">,
  operator: string,
  date: string,
): PriceList | null {
  return validOn(planPriceLists(settings, operator, currentPlan(settings, operator)), date);
}

/** The one of a Plan's Price lists, newest first, that is valid on `date`, or `null`. */
export function validOn(newestFirst: PriceList[], date: string): PriceList | null {
  const latest = newestFirst.find((list) => (list.validFrom ?? "") <= date);
  return latest === undefined || (latest.validTo !== null && latest.validTo < date) ? null : latest;
}
