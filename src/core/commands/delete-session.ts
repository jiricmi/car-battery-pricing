import { rejected, type Command } from "../command.ts";

export type DeleteSessionInput = {
  id: string;
};

/**
 * "Smazat nabíjení". The month's Payment stays: a paid month that got
 * smaller is overpaid, which lowers Outstanding.
 */
export const deleteSession: Command<DeleteSessionInput> = (doc, input) => {
  if (!doc.sessions.some((session) => session.id === input.id)) return rejected("Nabíjení už neexistuje.");
  return { ok: true, doc: { ...doc, sessions: doc.sessions.filter((session) => session.id !== input.id) } };
};
