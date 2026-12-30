// The Price lists (docs/spec.md §3, §4): the ones bundled with the app, the
// user's own on top of them, and which one is valid for a Public Session.
import type { PriceList, Settings } from "./doc.ts";
import bundled from "./price-lists.json";

/** The Plan of each Operator with a bundled Price list, until the user picks another. */
export const DEFAULT_PLANS: Readonly<Record<string, string>> = {
  PRE: "START",
  "E.ON": "Drive",
  "ČEZ": "Basic",
  Shell: "Recharge",
};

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

/** The same Price list: equal Operator, Plan and `validFrom`. */
function samePriceList(a: PriceList, b: PriceList): boolean {
  return a.operator === b.operator && a.plan === b.plan && a.validFrom === b.validFrom;
}

/** The Operator's Plan: the user's, else the default one; `null` for an Operator without Price lists. */
export function currentPlan({ plans }: Pick<Settings, "plans">, operator: string): string | null {
  // An Operator can be any typed text, "constructor" too.
  if (Object.hasOwn(plans, operator)) return plans[operator]!;
  return Object.hasOwn(DEFAULT_PLANS, operator) ? DEFAULT_PLANS[operator]! : null;
}

/** The Price lists of one Plan, newest first. */
export function planPriceLists(settings: Pick<Settings, "priceLists">, operator: string, plan: string | null): PriceList[] {
  // "YYYY-MM-DD" strings compare in calendar order; no date is the earliest.
  return knownPriceLists(settings)
    .filter((list) => list.operator === operator && list.plan === plan)
    .sort((a, b) => ((a.validFrom ?? "") < (b.validFrom ?? "") ? 1 : -1));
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
