/**
 * What the caller injects into the core: the core never reads the clock or
 * generates randomness on its own, so every result is reproducible in tests.
 */
export type CommandContext = {
  /** The current moment ("now"; "today" is derived from it in local time). */
  now: Date;
  /** Returns a fresh unique ID, e.g. `crypto.randomUUID()`. */
  newId: () => string;
};
