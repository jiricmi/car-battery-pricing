// The Price band cards of a Public Session's form (docs/spec.md §5.1): what
// each band would cost, which one the Estimate uses, and what is missing.
import { isCalendarDate } from "./dates.ts";
import type { Doc, PriceBand, PriceList } from "./doc.ts";
import { checkDuration, durationDraft } from "./duration.ts";
import {
  checkIdle,
  chosenBand,
  missingDurationText,
  missingPriceListText,
  PICK_BAND,
  priceListName,
  workOutAmount,
  type Charged,
} from "./estimate.ts";
import { formatCost, formatDay, formatPriceListPrice } from "./format.ts";
import { isBlank } from "./parse.ts";
import { priceListOn } from "./price-lists.ts";
import { checkRatedPower, typedOperator } from "./public-details.ts";
import { checkKwh } from "./session-calc.ts";
import type { SessionModeDraft } from "./session-draft.ts";

export type BandCard = {
  /** The Price band's name; tapping the card picks it. */
  band: string;
  /** The Estimate uses this band. */
  selected: boolean;
  /** "≈ 545,60 Kč", "–" until known. */
  amount: string;
  /** "14 Kč/kWh · 30 min zdarma, pak 2 Kč/min" */
  terms: string;
  /** "z toho 4 min navíc = 8,00 Kč"; `null` within the free minutes. */
  over: string | null;
};

export type BandCards = {
  /** "Pásmo: ceník PRE START, platí od 1. 12. 2025"; `null` without a Price list. */
  title: string | null;
  cards: BandCard[];
  /** What keeps the Estimate from being worked out, Czech; `null` when nothing does or the amount is entered. */
  hint: string | null;
  /** While the Duration is missing: a chip that fills it in, as typed, with the free minutes. */
  freeMinutes: { label: string; duration: string } | null;
};

/** The cards for a form as typed; `null` when there's nothing to show. */
export function bandCards(doc: Doc, draft: SessionModeDraft & { date: string }): BandCards | null {
  const operator = typedOperator(draft.details);
  if (draft.kind !== "public" || operator === "" || !isCalendarDate(draft.date)) return null;
  const entered = !isBlank(draft.amount);
  const list = priceListOn(doc.settings, operator, draft.date);
  if (list === null) {
    if (entered) return null;
    return { title: null, cards: [], hint: missingPriceListText(doc.settings, operator, draft.date), freeMinutes: null };
  }

  const power = checkRatedPower(draft.details.power);
  const chosen = entered
    ? null
    : chosenBand(list, { power: power.ok ? power.power : null, band: draft.band, current: draft.current });
  const charged = chargedAsTyped(draft);
  const needsDuration = chosen !== null && chosen.feePerMinute !== 0 && isBlank(draft.details.duration);
  let hint: string | null = null;
  if (needsDuration) hint = missingDurationText(chosen);
  else if (chosen === null && !entered) hint = PICK_BAND;
  return {
    title: title(list),
    cards: list.bands.map((band) => card(band, band === chosen, charged)),
    hint,
    freeMinutes:
      needsDuration && chosen.freeMinutes > 0
        ? { label: `do ${chosen.freeMinutes} min (zdarma)`, duration: durationDraft(chosen.freeMinutes * 60) }
        : null,
  };
}

/** What the form charges for so far; `null` without valid kWh or with an invalid Idle amount. */
function chargedAsTyped({ publicKwh, details, idle: typedIdle = "" }: SessionModeDraft): Charged | null {
  const kwh = checkKwh(publicKwh);
  const duration = checkDuration(details.duration);
  const idle = checkIdle(typedIdle);
  if (!kwh.ok || !idle.ok) return null;
  return { kwh: kwh.kwh, duration: duration.ok ? duration.duration : null, idle: idle.idle };
}

function card(band: PriceBand, selected: boolean, charged: Charged | null): BandCard {
  const workedOut = charged && workOutAmount(band, charged);
  return {
    band: band.name,
    selected,
    amount: workedOut ? `≈ ${formatCost(workedOut.amount)}` : "–",
    terms: bandTerms(band),
    over: workedOut && workedOut.over > 0 ? `z toho ${workedOut.over} min navíc = ${formatCost(workedOut.fee)}` : null,
  };
}

/** "14 Kč/kWh · 30 min zdarma, pak 2 Kč/min" */
export function bandTerms({ pricePerKwh, freeMinutes, feePerMinute }: PriceBand): string {
  const price = `${formatPriceListPrice(pricePerKwh)} Kč/kWh`;
  if (feePerMinute === 0) return `${price} · poplatek za minuty neuvádí`;
  const fee = `${formatPriceListPrice(feePerMinute)} Kč/min`;
  return freeMinutes === 0 ? `${price} · ${fee}` : `${price} · ${freeMinutes} min zdarma, pak ${fee}`;
}

function title(list: PriceList): string {
  return `Pásmo: ceník ${priceListName(list)}, ${validity(list)}`;
}

/** "platí od 1. 12. 2025", "platí 1. 11. 2026 – 31. 12. 2026", "bez uvedeného data". */
export function validity({ validFrom, validTo }: PriceList): string {
  if (validFrom === null) return validTo === null ? "bez uvedeného data" : `platí do ${formatDay(validTo)}`;
  return validTo === null ? `platí od ${formatDay(validFrom)}` : `platí ${formatDay(validFrom)} – ${formatDay(validTo)}`;
}
