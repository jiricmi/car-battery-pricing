import { rejected, type Command } from "../command.ts";
import type { Session } from "../doc.ts";
import { pastDateError } from "../dates.ts";
import { calculateSession, type SessionInputs } from "../session-calc.ts";

export type LogSessionInput = {
  /** "YYYY-MM-DD" from the date field. */
  date: string;
  note: string;
  /** The active mode and its fields as typed. */
  inputs: SessionInputs;
};

/**
 * Logs a new Session at the current Price per kWh; in pct mode it also
 * snapshots the Battery's capacity and losses.
 */
export const logSession: Command<LogSessionInput> = (doc, input, ctx) => {
  const dateError = pastDateError(input.date, ctx.now);
  if (dateError) return rejected(dateError);

  const { price, battery } = doc.settings;
  const calc = calculateSession(input.inputs, { price, cap: battery.cap, loss: battery.loss });
  if (!calc.ok) return rejected(calc.error);

  const session: Session = {
    id: ctx.newId(),
    date: input.date,
    kind: "home",
    kwh: calc.kwh,
    price: calc.price,
    note: input.note.trim(),
    created: ctx.now.toISOString(),
    ...calc.fields,
  };
  return { ok: true, doc: { ...doc, sessions: [...doc.sessions, session] } };
};
