import { rejected, type Command } from "../command.ts";
import type { Doc, Session } from "../doc.ts";
import { pastDateError } from "../dates.ts";
import {
  calculatePublic,
  calculateSession,
  currentSnapshot,
  isPublicInputs,
  publicSession,
  type SessionInputs,
} from "../session-calc.ts";

export type LogSessionInput = {
  /** "YYYY-MM-DD" from the date field. */
  date: string;
  note: string;
  /** Home: the active mode and its fields; Public: kWh, amount, details and what picks the Price band. As typed. */
  inputs: SessionInputs;
};

/**
 * Logs a new Session. Home is priced at the current Price per kWh (and in
 * pct mode snapshots the Battery's capacity and losses); Public stores the
 * amount entered, or an Estimate from the Price list, and doesn't need the price.
 */
export const logSession: Command<LogSessionInput> = (doc, input, ctx) => {
  const dateError = pastDateError(input.date, ctx.now);
  if (dateError) return rejected(dateError);

  const common = {
    id: ctx.newId(),
    date: input.date,
    note: input.note.trim(),
    created: ctx.now.toISOString(),
  };
  if (isPublicInputs(input.inputs)) {
    const calc = calculatePublic(doc.settings, input.date, input.inputs);
    if (!calc.ok) return rejected(calc.error);
    return withSession(doc, publicSession(common, calc));
  }

  const calc = calculateSession(input.inputs, currentSnapshot(doc.settings));
  if (!calc.ok) return rejected(calc.error);
  return withSession(doc, { ...common, kind: "home", kwh: calc.kwh, price: calc.price, ...calc.fields });
};

function withSession(doc: Doc, session: Session): ReturnType<Command<LogSessionInput>> {
  return { ok: true, doc: { ...doc, sessions: [...doc.sessions, session] } };
}
