// The Price band cards of a Public Session's form (docs/spec.md §5.1): what
// each band would cost, which one the Estimate uses, and what is missing.
import type { BarLabel, BarSegment } from "./cell-bar.ts";
import { isCalendarDate } from "./dates.ts";
import type { Doc, PriceList, PublicPricing, PublicSession } from "./doc.ts";
import { checkDuration, durationDraft } from "./duration.ts";
import { checkIdle, minutesOver, missingDurationText, missingPriceListText, PICK_BAND, workOutAmount, type Charged } from "./estimate.ts";
import { formatCost, formatEstimate } from "./format.ts";
import { isBlank } from "./parse.ts";
import { bandTerms, priceListName, validity } from "./price-list-format.ts";
import { sameTerms, type Terms } from "./price-lists.ts";
import { checkRatedPower, typedOperator } from "./public-details.ts";
import { checkKwh, pickPricing, type PricingPick } from "./session-calc.ts";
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
  const picked = pickedPricing(doc, draft);
  if (picked === null) return null;
  const { operator, list, kept, pricing } = picked;
  const entered = !isBlank(draft.amount);
  const asLogged = kept && !isIn(list, kept) ? kept : null;
  if (list === null && asLogged === null) {
    if (entered) return null;
    return { title: null, cards: [], hint: missingPriceListText(doc.settings, operator, draft.date), freeMinutes: null };
  }

  const chosen = entered ? null : pricing;
  const charged = chargedAsTyped(draft);
  const needsDuration = chosen !== null && chosen.feePerMinute !== 0 && isBlank(draft.details.duration);
  let hint: string | null = null;
  if (needsDuration) hint = missingDurationText(chosen);
  else if (chosen === null && !entered) hint = PICK_BAND;
  return {
    title: `Pásmo: ceník ${list ? `${priceListName(list)}, ${validity(list)}` : `${asLogged!.priceList}, ${AS_LOGGED}`}`,
    cards: offeredBands(list, asLogged).map((offered) => card(offered, offered.name === chosen?.band, charged)),
    hint,
    freeMinutes:
      needsDuration && chosen.freeMinutes > 0
        ? { label: `do ${chosen.freeMinutes} min (zdarma)`, duration: durationDraft(chosen.freeMinutes * 60) }
        : null,
  };
}

/** What a form's Estimate would be by; `null` when the form can't have one. */
function pickedPricing(doc: Doc, draft: PublicForm): (PricingPick & { operator: string }) | null {
  const operator = typedOperator(draft.details);
  if (draft.kind !== "public" || operator === "" || !isCalendarDate(draft.date)) return null;
  const edited = editedPublicSession(doc, draft);
  if (edited && !edited.estimate) return null;
  const checkedPower = checkRatedPower(draft.details.power);
  const power = checkedPower.ok ? checkedPower.power : null;
  const { band, current } = draft;
  return { operator, ...pickPricing(doc.settings, draft.date, { operator, power, band, current }, edited) };
}

/** What the display's cell bar shows. */
export type MinutesBar = { segments: BarSegment[]; labels: BarLabel[] };

/**
 * The free minutes used and the minutes over, as the Estimate charges them:
 * the bar ends with the free minutes, or with the last minute over. `null`
 * without a valid Duration or a selected Price band with a minute fee.
 */
export function minutesBar(doc: Doc, draft: PublicForm): MinutesBar | null {
  const pricing = isBlank(draft.amount) ? pickedPricing(doc, draft)?.pricing : null;
  const checked = checkDuration(draft.details.duration);
  if (!pricing || pricing.feePerMinute === 0 || !checked.ok || checked.duration === null) return null;
  const { freeMinutes } = pricing;
  const over = minutesOver(pricing, checked.duration);
  const free = (at: number): BarLabel => ({ text: `${freeMinutes} min zdarma`, at });
  if (over === 0) return { segments: [{ to: checked.duration / 60 / freeMinutes, look: "lit" }], labels: [free(1)] };
  const overLabel: BarLabel = { text: `${over} min navíc`, at: 1, over: true };
  if (freeMinutes === 0) return { segments: [{ to: 1, look: "over" }], labels: [overLabel] };
  const share = freeMinutes / (freeMinutes + over);
  return { segments: [{ to: share, look: "lit" }, { to: 1, look: "over" }], labels: [free(share), overLabel] };
}

/** The Public Session the form edits, as stored. */
export function editedPublicSession(doc: Doc, { id }: PublicForm): PublicSession | undefined {
  const edited = id === undefined ? undefined : doc.sessions.find((session) => session.id === id);
  return edited?.kind === "public" ? edited : undefined;
}

/** A Price band as a card offers it; `asLogged`: by the edited Estimate's terms, which the valid Price list hasn't got. */
type OfferedBand = Terms & { name: string; asLogged?: boolean };

/** Marks the edited Estimate's own terms. */
const AS_LOGGED = "podle zápisu";

function isIn(list: PriceList | null, pricing: PublicPricing): boolean {
  if (list === null || priceListName(list) !== pricing.priceList) return false;
  return list.bands.some((band) => band.name === pricing.band && sameTerms(band, pricing));
}

/** The Price list's bands, the edited Estimate's one in place of its namesake, else first. */
function offeredBands(list: PriceList | null, asLogged: PublicPricing | null): OfferedBand[] {
  const bands: OfferedBand[] = list?.bands ?? [];
  if (asLogged === null) return bands;
  const loggedBand = { ...asLogged, name: asLogged.band, asLogged: true };
  return bands.some(({ name }) => name === loggedBand.name)
    ? bands.map((band) => (band.name === loggedBand.name ? loggedBand : band))
    : [loggedBand, ...bands];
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
    amount: workedOut ? formatEstimate(workedOut.amount) : "–",
    terms: band.asLogged ? `${bandTerms(band)} · ${AS_LOGGED}` : bandTerms(band),
    over: workedOut && workedOut.over > 0 ? `z toho ${workedOut.over} min navíc = ${formatCost(workedOut.fee)}` : null,
  };
}
