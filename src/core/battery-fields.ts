// Capacity and losses as typed, checked into a Battery (docs/spec.md §5.5
// validation): Nastavení's Battery, or the snapshot of a pct Session in
// the Session editor.
import { rejected } from "./command.ts";
import type { SessionMode } from "./doc.ts";
import { parseDecimal } from "./parse.ts";

export type CheckedCapLoss = { ok: true; cap: number; loss: number } | { ok: false; error: string };

/** Capacity (1–200 kWh) and losses (0–50 %) as typed, e.g. "52,5" and "12". */
export function checkCapLoss(input: { cap: string; loss: string }): CheckedCapLoss {
  if (input.cap.trim() === "") return rejected("Zadejte kapacitu baterie.");
  const cap = parseDecimal(input.cap);
  if (cap === null) return rejected("Kapacita musí být číslo, např. 52,5.");
  if (cap < 1 || cap > 200) return rejected("Kapacita musí být od 1 do 200 kWh.");

  if (input.loss.trim() === "") return rejected("Zadejte ztráty při nabíjení.");
  const loss = parseDecimal(input.loss);
  if (loss === null) return rejected("Ztráty musí být číslo, např. 12.");
  if (loss < 0 || loss > 50) return rejected("Ztráty musí být od 0 do 50 %.");

  return { ok: true, cap, loss };
}

/** A Session's capacity and losses: checked in pct mode, unused (0) in the other modes. */
export function checkModeCapLoss(mode: SessionMode, input: { cap: string; loss: string }): CheckedCapLoss {
  return mode === "pct" ? checkCapLoss(input) : { ok: true, cap: 0, loss: 0 };
}
