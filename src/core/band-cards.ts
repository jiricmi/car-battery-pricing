// The Price band cards of a Public Session's form (docs/spec.md §5.1): what
// each band would cost, which one the Estimate uses, and what is missing.
import { isCalendarDate } from "./dates.ts";
import type { Doc, PriceList, PublicPricing, PublicSession } from "./doc.ts";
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
  type Terms,
} from "./estimate.ts";
import { formatCost, formatDay, formatPriceListPrice } from "./format.ts";
import { isBlank } from "./parse.ts";
import { priceListOn } from "./price-lists.ts";
import { checkRatedPower, typedOperator } from "./public-details.ts";
import { checkKwh, keptTerms } from "./session-calc.ts";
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

/** A Public Session's form; `id` is the Session being edited, `undefined` in Zápis. */
export type PublicForm = SessionModeDraft & { date: string; id?: string };

/**
 * The cards for a form as typed; `null` when there's nothing to show. An
 * edited Session has them only as an Estimate, or when it was a Home one.
 */
export function bandCards(doc: Doc, draft: PublicForm): BandCards | null {
  const operator = typedOperator(draft.details);
  if (draft.kind !== "public" || operator === "" || !isCalendarDate(draft.date)) return null;
  const edited = editedPublicSession(doc, draft);
  if (edited && !edited.estimate) return null;

  const entered = !isBlank(draft.amount);
  const checkedPower = checkRatedPower(draft.details.power);
  const power = checkedPower.ok ? checkedPower.power : null;
  const list = priceListOn(doc.settings, operator, draft.date);
  const kept = keptTerms(edited, draft.date, { operator, power });
  const own = kept.pricing && !isIn(list, kept.pricing) ? kept.pricing : null;
  if (list === null && own === null) {
    if (entered) return null;
    return { title: null, cards: [], hint: missingPriceListText(doc.settings, operator, draft.date), freeMinutes: null };
  }

  const bands = offeredBands(list, own);
  const picked = draft.band || kept.band;
  let chosen: OfferedBand | null = null;
  if (!entered) {
    chosen =
      bands.find((band) => band.name === picked) ??
      (list && chosenBand(list, { power, band: picked, current: draft.current }));
  }
  const charged = chargedAsTyped(draft);
  const needsDuration = chosen !== null && chosen.feePerMinute !== 0 && isBlank(draft.details.duration);
  let hint: string | null = null;
  if (needsDuration) hint = missingDurationText(chosen!);
  else if (chosen === null && !entered) hint = PICK_BAND;
  return {
    title: list === null || chosen?.own ? `Pásmo: ceník ${own!.priceList}, ${OWN_TERMS}` : title(list),
    cards: bands.map((band) => card(band, band.name === chosen?.name, charged)),
    hint,
    freeMinutes:
      needsDuration && chosen!.freeMinutes > 0
        ? { label: `do ${chosen!.freeMinutes} min (zdarma)`, duration: durationDraft(chosen!.freeMinutes * 60) }
        : null,
  };
}

/** The Public Session the form edits, as stored. */
export function editedPublicSession(doc: Doc, { id }: PublicForm): PublicSession | undefined {
  const edited = id === undefined ? undefined : doc.sessions.find((session) => session.id === id);
  return edited?.kind === "public" ? edited : undefined;
}

/** A Price band as a card offers it; `own`: by the edited Estimate's terms, which the valid Price list hasn't got. */
type OfferedBand = Terms & { name: string; own?: boolean };

/** Marks the edited Estimate's own terms. */
const OWN_TERMS = "podle zápisu";

function isIn(list: PriceList | null, pricing: PublicPricing): boolean {
  return (
    list !== null &&
    priceListName(list) === pricing.priceList &&
    list.bands.some(
      (band) =>
        band.name === pricing.band &&
        band.pricePerKwh === pricing.pricePerKwh &&
        band.freeMinutes === pricing.freeMinutes &&
        band.feePerMinute === pricing.feePerMinute,
    )
  );
}

/** The Price list's bands, the edited Estimate's own one in place of its namesake, else first. */
function offeredBands(list: PriceList | null, own: PublicPricing | null): OfferedBand[] {
  const bands: OfferedBand[] = list?.bands ?? [];
  if (own === null) return bands;
  const ownBand = { ...own, name: own.band, own: true };
  return bands.some(({ name }) => name === own.band)
    ? bands.map((band) => (band.name === own.band ? ownBand : band))
    : [ownBand, ...bands];
}

/** What the form charges for so far; `null` without valid kWh or with an invalid Idle amount. */
function chargedAsTyped({ publicKwh, details, idle: typedIdle = "" }: SessionModeDraft): Charged | null {
  const kwh = checkKwh(publicKwh);
  const duration = checkDuration(details.duration);
  const idle = checkIdle(typedIdle);
  if (!kwh.ok || !idle.ok) return null;
  return { kwh: kwh.kwh, duration: duration.ok ? duration.duration : null, idle: idle.idle };
}

function card(band: OfferedBand, selected: boolean, charged: Charged | null): BandCard {
  const workedOut = charged && workOutAmount(band, charged);
  return {
    band: band.name,
    selected,
    amount: workedOut ? `≈ ${formatCost(workedOut.amount)}` : "–",
    terms: band.own ? `${bandTerms(band)} · ${OWN_TERMS}` : bandTerms(band),
    over: workedOut && workedOut.over > 0 ? `z toho ${workedOut.over} min navíc = ${formatCost(workedOut.fee)}` : null,
  };
}

/** "14 Kč/kWh · 30 min zdarma, pak 2 Kč/min" */
export function bandTerms({ pricePerKwh, freeMinutes, feePerMinute }: Terms): string {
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
