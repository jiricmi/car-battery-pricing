// Nastavení → Ceníky veřejného nabíjení (docs/spec.md §5.5): what each
// Operator charges now and later, and its Plans to pick from.
import { localDate } from "./dates.ts";
import type { Doc, PriceBand, PriceList } from "./doc.ts";
import { formatDay, formatPriceListPrice } from "./format.ts";
import { bandPrice, minuteTerms, priceListName, validity } from "./price-list-format.ts";
import { currentPlan, knownPriceLists, ownKind, planPriceLists, validOn, type PriceListId } from "./price-lists.ts";

/** One Operator with a Price list, on its current Plan. */
export type OperatorPriceListRow = {
  operator: string;
  /** "PRE START" */
  name: string;
  /** "9 / 12 / 14 Kč/kWh"; `null` when no Price list is valid today. */
  prices: string | null;
  /** "platí od 1. 12. 2025", or that no Price list is valid today. */
  validity: string;
  /** "Nový ceník od 1. 1. 2027": the next one to come; `null` without one. */
  upcoming: string | null;
};

export function operatorPriceListRows({ settings }: Doc, now: Date): OperatorPriceListRow[] {
  const today = localDate(now);
  const operators = new Set(knownPriceLists(settings).map((list) => list.operator));
  return [...operators].map((operator) => {
    const plan = currentPlan(settings, operator);
    const lists = planPriceLists(settings, operator, plan);
    const current = validOn(lists, today);
    const next = nextOne(lists, today);
    return {
      operator,
      name: priceListName({ operator, plan: plan ?? "" }),
      prices: current && prices(current),
      validity: current ? validity(current) : "Dnes žádný ceník neplatí",
      upcoming: next?.validFrom ? `Nový ceník od ${formatDay(next.validFrom)}` : null,
    };
  });
}

/** One Price list on the Operator's page. */
export type PriceListVersion = {
  id: PriceListId;
  /** The user's version: an edited bundled one, or one they added; `null` for a bundled one. */
  own: "edited" | "added" | null;
  /** How the user's version is marked: "upraveno" or "vlastní". */
  mark: string | null;
  /** "platí od 1. 12. 2025" */
  validity: string;
  state: "platí teď" | "bude platit" | "už neplatí";
  bands: {
    name: string;
    /** "14 Kč/kWh" */
    price: string;
    /** "30 min zdarma, pak 2 Kč/min" */
    terms: string;
    /** "V noci 20:00–08:00: 10 Kč/kWh, 2 Kč/min"; `null` without a night rate. */
    night: string | null;
  }[];
};

const OWN_MARKS = { edited: "upraveno", added: "vlastní" } as const;

export type OperatorPage = {
  /** The Plans to pick from; empty when there's nothing to pick. */
  plans: { plan: string; label: string; selected: boolean }[];
  /** Of the current Plan; `null` when it has no Price list. */
  planNote: string | null;
  /** The current Plan's Price lists, newest first. */
  versions: PriceListVersion[];
};

export function operatorPage({ settings }: Doc, operator: string, now: Date): OperatorPage {
  const today = localDate(now);
  const current = currentPlan(settings, operator);
  const known = knownPriceLists(settings).filter((list) => list.operator === operator);
  const plans = [...new Set(known.map((list) => list.plan))];
  // A restored document can be on a Plan the app doesn't know (any more): offer the way out.
  const pickable = plans.length > 1 || plans.some((plan) => plan !== current);
  const lists = planPriceLists(settings, operator, current);
  const valid = validOn(lists, today);
  return {
    plans: pickable
      ? plans.map((plan) => ({
          plan,
          label: planLabel(plan, closest(planPriceLists(settings, operator, plan), today)),
          selected: plan === current,
        }))
      : [],
    planNote: closest(lists, today)?.planNote ?? null,
    versions: lists.map((list) => {
      const own = ownKind(settings, list);
      return {
        id: { operator: list.operator, plan: list.plan, validFrom: list.validFrom },
        own,
        mark: own && OWN_MARKS[own],
        validity: validity(list),
        state: list === valid ? "platí teď" : isUpcoming(list, today) ? "bude platit" : "už neplatí",
        bands: list.bands.map((band) => ({
          name: band.name,
          price: bandPrice(band),
          terms: minuteTerms(band),
          night: nightTerms(band),
        })),
      };
    }),
  };
}

/** The Price list that tells what the Plan is like today: the valid one, else the next one, else the last one. */
function closest(newestFirst: PriceList[], today: string): PriceList | undefined {
  return validOn(newestFirst, today) ?? nextOne(newestFirst, today) ?? newestFirst[0];
}

/** "GOLD · 150 Kč/měs.", without a monthly fee just "START". */
function planLabel(plan: string, list: PriceList | undefined): string {
  return list?.monthlyFee ? `${plan} · ${formatPriceListPrice(list.monthlyFee)} Kč/měs.` : plan;
}

function nightTerms({ night }: PriceBand): string | null {
  if (!night) return null;
  const fee = night.feePerMinute === 0 ? "bez poplatku za minuty" : `${formatPriceListPrice(night.feePerMinute)} Kč/min`;
  return `V noci ${night.from}–${night.to}: ${formatPriceListPrice(night.pricePerKwh)} Kč/kWh, ${fee}`;
}

/** The earliest Price list still to come. */
function nextOne(newestFirst: PriceList[], today: string): PriceList | undefined {
  return newestFirst.filter((list) => isUpcoming(list, today)).at(-1);
}

function isUpcoming({ validFrom }: PriceList, today: string): boolean {
  return validFrom !== null && validFrom > today;
}

/** "9 / 12 / 14 Kč/kWh", one for each Price band. */
function prices({ bands }: PriceList): string {
  return `${bands.map((band) => formatPriceListPrice(band.pricePerKwh)).join(" / ")} Kč/kWh`;
}
