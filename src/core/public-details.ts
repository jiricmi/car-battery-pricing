// A Public Session's optional details (docs/spec.md §3, §4): its Place,
// Operator, Rated power and Duration, as typed. Shared by logging on Zápis and the
// Session editor: each detail's typed field in `PublicDetailsDraft`, its
// empty value, how a stored Session fills it, and how it is checked into
// the stored `PublicDetails` (doc.ts).
import { rejected } from "./command.ts";
import type { PublicDetails, PublicSession } from "./doc.ts";
import { checkDuration, durationDraft } from "./duration.ts";
import { formatTyped } from "./format.ts";
import { canonicalOperator } from "./operators.ts";
import { decimalPlaces, isBlank, parseDecimal } from "./parse.ts";

/** The Public Session details as typed. */
export type PublicDetailsDraft = {
  /** Místo, free text. */
  place: string;
  /** Provozovatel: the picked name, or the "＋ Jiný…" text when `operatorOther`. */
  operator: string;
  /** "＋ Jiný…" is picked: `operator` is free text. */
  operatorOther: boolean;
  /** Výkon stanice in kW, as typed or picked ("" = not filled in). */
  power: string;
  /** Výkon stanice: the `jiný` chip is selected, `power` is its typed field. */
  powerOther: boolean;
  /** Doba in minutes, h:mm or h:mm:ss, as typed ("" = not filled in). */
  duration: string;
};

/** Nothing filled in: a new Zápis form, or a Home Session switched to Public. */
export function emptyPublicDetails(): PublicDetailsDraft {
  return { place: "", operator: "", operatorOther: false, power: "", powerOther: false, duration: "" };
}

/** A stored Public Session's details as typed, for the Session editor. */
export function publicDetailsDraft(session: PublicSession): PublicDetailsDraft {
  return {
    place: session.place,
    operator: session.operator,
    operatorOther: false,
    ...ratedPowerDraft(session.power),
    duration: durationDraft(session.duration),
  };
}

/** The Výkon stanice quick picks in kW, in chip order. */
export const RATED_POWER_PICKS: readonly number[] = [22, 50, 75, 150, 350];

/** The Výkon stanice chip of `pick` shows picked: it is the value and `jiný` isn't selected. */
export function isPickedRatedPower(pick: number, details: PublicDetailsDraft): boolean {
  return !details.powerOther && details.power === formatTyped(pick);
}

/** A stored Rated power as a quick pick when it equals one, otherwise as `jiný` with the value. */
export function ratedPowerDraft(power: number | null): Pick<PublicDetailsDraft, "power" | "powerOther"> {
  if (power === null) return { power: "", powerOther: false };
  return { power: formatTyped(power), powerOther: !RATED_POWER_PICKS.includes(power) };
}

export type PublicDetailsCheck = { ok: true; details: PublicDetails } | { ok: false; error: string };

/**
 * The details as stored: texts trimmed ("" when empty), a "Jiný…" Operator
 * equal to a built-in one saved as its built-in name, Rated power and
 * Duration checked (`null` when empty).
 */
export function checkPublicDetails({ place, operator, operatorOther, power, duration }: PublicDetailsDraft): PublicDetailsCheck {
  const ratedPower = checkRatedPower(power);
  if (!ratedPower.ok) return ratedPower;
  const checkedDuration = checkDuration(duration);
  if (!checkedDuration.ok) return checkedDuration;
  return {
    ok: true,
    details: {
      place: place.trim(),
      operator: typedOperator({ operator, operatorOther }),
      power: ratedPower.power,
      duration: checkedDuration.duration,
    },
  };
}

/** Provozovatel as stored, "" when empty. */
export function typedOperator({ operator, operatorOther }: Pick<PublicDetailsDraft, "operator" | "operatorOther">): string {
  return operatorOther ? canonicalOperator(operator) : operator.trim();
}

/** Výkon stanice as typed: empty, or more than 0 and at most 1000 kW with at most 1 decimal. */
export function checkRatedPower(raw: string): { ok: true; power: number | null } | { ok: false; error: string } {
  if (isBlank(raw)) return { ok: true, power: null };
  const power = parseDecimal(raw);
  if (power === null) return rejected("Výkon musí být číslo, např. 150.");
  if (power <= 0 || power > 1000) return rejected("Výkon musí být větší než 0 a nejvýš 1000 kW.");
  if (decimalPlaces(raw) > 1) return rejected("Výkon může mít nejvýš 1 desetinné místo.");
  return { ok: true, power };
}
