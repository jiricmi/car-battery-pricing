// The app controller: holds the document in memory and runs every change
// through one path: core command → persist the whole document → hooks
// (automatic Backup) → re-render.
import {
  loadDocument,
  markSaved,
  serializeDocument,
  type Command,
  type CommandContext,
  type CommandResult,
  type Doc,
} from "../core/index.ts";

/** Where the document lives (see `adapters/storage.ts`). Must never throw. */
export type DocumentStorage = {
  /** The stored text, `null` when nothing is stored yet. */
  read(): Promise<{ ok: true; text: string | null } | { ok: false }>;
  write(text: string): Promise<{ ok: true } | { ok: false }>;
};

/**
 * `unreadable`: storage couldn't be read or held data the core rejected.
 * The app then shows an error banner and never writes to storage
 * automatically, so the stored data stays as it was for a later recovery.
 */
export type StorageStatus = { kind: "ok" } | { kind: "unreadable"; message: string };

/** What a hook gets right after the document was persisted. */
export type PersistedChange = {
  doc: Doc;
  /** The exact text written to storage (reuse it for Backup files). */
  text: string;
  now: Date;
};

/** Runs after every successful persist. Its failure never undoes the change. */
export type AfterPersistHook = (change: PersistedChange) => void | Promise<void>;

/**
 * Saves a copy of the current data before `replace` overwrites it. Gets
 * the current document's text, or the raw stored text while it is
 * unreadable. Must never throw.
 */
export type KeepCopy = (text: string, now: Date) => Promise<{ ok: true } | { ok: false }>;

export type AppController = {
  /** The current document; replaced (never mutated) by each change. */
  readonly doc: Doc;
  readonly status: StorageStatus;
  /** A fresh clock + ID generator for core queries that need "now". */
  context(): CommandContext;
  /**
   * Runs `command` on the current document with raw form `input`. On
   * success persists the whole document, runs the after-persist hooks and
   * re-renders. Returns the core's result, or an error if saving failed.
   */
  apply<Input>(command: Command<Input>, input: Input): Promise<CommandResult>;
  /**
   * Like `apply`, for a command that replaces the whole document (restore
   * from a Backup, start empty). It also runs while stored data is
   * unreadable and is the only way out of that state. First `keepCopy`
   * saves the current data; if that fails nothing is replaced.
   */
  replace<Input>(command: Command<Input>, input: Input, keepCopy: KeepCopy): Promise<CommandResult>;
  /** Registers a hook run after every persist, e.g. the automatic Backup. */
  onPersisted(hook: AfterPersistHook): void;
  /** Called after every successful change; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

export type ControllerOptions = {
  storage: DocumentStorage;
  clock?: () => Date;
  newId?: () => string;
};

const UNREADABLE_STORAGE = "Uložená data nejdou přečíst.";
const BLOCKED = "Uložená data nejdou načíst, proto se změny neukládají.";
const SAVE_FAILED = "Změnu se nepodařilo uložit.";
const COPY_FAILED = "Současná data se nepodařilo zazálohovat, proto se nic nezměnilo.";

export async function createController({
  storage,
  clock = () => new Date(),
  newId = () => crypto.randomUUID(),
}: ControllerOptions): Promise<AppController> {
  const context = (): CommandContext => ({ now: clock(), newId });
  const hooks: AfterPersistHook[] = [];
  const listeners = new Set<() => void>();

  // `unreadableText`: the stored text the core rejected, kept so `replace`
  // can save a copy of it (null when storage couldn't be read at all).
  let { doc, status, unreadableText } = await initialState(storage, context());
  let queue: Promise<unknown> = Promise.resolve();

  async function runCommand<Input>(
    command: Command<Input>,
    input: Input,
    keepCopy?: KeepCopy,
  ): Promise<CommandResult> {
    if (status.kind !== "ok" && !keepCopy) return { ok: false, error: BLOCKED };

    const ctx = context();
    const result = command(doc, input, ctx);
    if (!result.ok) return result;

    if (keepCopy) {
      const current = status.kind === "ok" ? serializeDocument(doc) : unreadableText;
      if (current !== null && !(await keepCopy(current, ctx.now)).ok) return { ok: false, error: COPY_FAILED };
    }

    const saved = markSaved(result.doc, ctx.now);
    const text = serializeDocument(saved);
    const written = await storage.write(text);
    if (!written.ok) return { ok: false, error: SAVE_FAILED };
    doc = saved;
    status = { kind: "ok" };
    unreadableText = null;

    // Hook point: the automatic Backup (#23) registers here via
    // `onPersisted`. It runs only after the document is safely stored and
    // a failure never blocks or rolls back the change.
    for (const hook of hooks) {
      try {
        await hook({ doc, text, now: ctx.now });
      } catch (error) {
        console.error("After-persist hook failed", error);
      }
    }

    for (const listener of listeners) listener();
    return { ok: true, doc };
  }

  // One change at a time, so a double tap can't apply to a stale document.
  function enqueue(change: () => Promise<CommandResult>): Promise<CommandResult> {
    const run = queue.then(change);
    queue = run.catch(() => undefined);
    return run;
  }

  return {
    get doc() {
      return doc;
    },
    get status() {
      return status;
    },
    context,
    apply(command, input) {
      return enqueue(() => runCommand(command, input));
    },
    replace(command, input, keepCopy) {
      return enqueue(() => runCommand(command, input, keepCopy));
    },
    onPersisted(hook) {
      hooks.push(hook);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

async function initialState(
  storage: DocumentStorage,
  ctx: CommandContext,
): Promise<{ doc: Doc; status: StorageStatus; unreadableText: string | null }> {
  // Something to render while storage is unreadable; it is never saved.
  const fallback = (): Doc => {
    const empty = loadDocument(null, ctx);
    if (!empty.ok) throw new Error("The default document always loads");
    return empty.doc;
  };

  const read = await storage.read();
  if (!read.ok) {
    return { doc: fallback(), status: { kind: "unreadable", message: UNREADABLE_STORAGE }, unreadableText: null };
  }

  const loaded = loadDocument(read.text, ctx);
  if (!loaded.ok) {
    return { doc: fallback(), status: { kind: "unreadable", message: loaded.message }, unreadableText: read.text };
  }
  return { doc: loaded.doc, status: { kind: "ok" }, unreadableText: null };
}
