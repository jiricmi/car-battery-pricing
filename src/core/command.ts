import type { CommandContext } from "./context.ts";
import type { Doc } from "./doc.ts";

/** A Czech user-facing validation error; `onCards`: it is also the Price band cards' hint. */
export type Rejection = { ok: false; error: string; onCards?: true };

/** Either the new document, or what is wrong with the input. */
export type CommandResult = { ok: true; doc: Doc } | Rejection;

/**
 * A change to the document. Takes the current document, the raw form input
 * (strings as typed) and the injected clock/ID generator. Never mutates
 * `doc`: on success it returns a new document, otherwise an error.
 *
 * Every command follows this shape (see `commands/set-price.ts`), so the
 * app controller can run them all through one path.
 */
export type Command<Input> = (doc: Doc, input: Input, ctx: CommandContext) => CommandResult;

/** A failed command or field check with its Czech error. */
export function rejected(error: string): Rejection {
  return { ok: false, error };
}

/** What an Estimate still needs, which the Price band cards ask for. */
export function rejectedOnCards(error: string): Rejection {
  return { ok: false, error, onCards: true };
}
