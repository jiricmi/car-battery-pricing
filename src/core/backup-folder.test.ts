import { describe, expect, it } from "vitest";
import {
  backupFolderView,
  loadDocument,
  newerSide,
  nothingToLose,
  pickOutcome,
  preImportCopyNeeded,
  serializeDocument,
  type CommandContext,
  type Doc,
} from "./index.ts";

const ctx: CommandContext = { now: new Date("2026-12-22T14:30:05Z"), newId: () => "id" };

function doc(overrides: Partial<Doc> = {}): Doc {
  const loaded = loadDocument(null, ctx);
  if (!loaded.ok) throw new Error("default document");
  return { ...loaded.doc, ...overrides };
}

const session: Doc["sessions"][number] = {
  id: "s1",
  kind: "home",
  mode: "kwh",
  date: "2026-12-20",
  kwh: 30,
  price: 4.5,
  note: "",
  created: "2026-12-20T20:00:00.000Z",
};

// Test 38: what picking a folder leads to, from the folder's `zaloha.json`.
describe("pick outcome for the folder's zaloha.json", () => {
  it("uses the folder when zaloha.json is missing", () => {
    expect(pickOutcome({ kind: "missing" }, doc({ sessions: [session] }), ctx)).toEqual({
      kind: "use-folder",
      reason: "missing",
    });
  });

  it("uses the folder when zaloha.json holds the same data, saved at another time", () => {
    const current = doc({ savedAt: "2026-12-22T14:00:00.000Z", sessions: [session] });
    const text = serializeDocument({ ...current, savedAt: "2026-12-14T09:12:00.000Z" });
    expect(pickOutcome({ kind: "found", text }, current, ctx)).toEqual({
      kind: "use-folder",
      reason: "same-content",
    });
  });

  it("treats the same data written with another key order as the same", () => {
    const current = doc({ sessions: [session] });
    const { sessions, settings, ...rest } = current;
    const text = JSON.stringify({ sessions, settings, ...rest });
    expect(pickOutcome({ kind: "found", text }, current, ctx)).toMatchObject({ kind: "use-folder" });
  });

  it("offers restore, overwrite or cancel for different data when the app has Sessions", () => {
    const current = doc({ sessions: [session] });
    const other = doc({ sessions: [{ ...session, kwh: 31 }] });
    expect(pickOutcome({ kind: "found", text: serializeDocument(other) }, current, ctx)).toEqual({
      kind: "choose",
      backup: other,
    });
  });

  it("offers only restore or cancel on a first run, even with a price already set", () => {
    const current = doc({ settings: { ...doc().settings, price: 5 } });
    const backup = doc({ sessions: [session] });
    expect(pickOutcome({ kind: "found", text: serializeDocument(backup) }, current, ctx)).toEqual({
      kind: "restore-or-cancel",
      backup,
    });
  });

  it("offers only cancel for a Backup from a newer app version", () => {
    const text = JSON.stringify({ ...doc(), schemaVersion: 99 });
    expect(pickOutcome({ kind: "found", text }, doc({ sessions: [session] }), ctx)).toEqual({
      kind: "cancel-only",
      message: "Záloha je z novější verze aplikace",
    });
  });

  it.each([
    ["invalid JSON", "{ not json", "Data nejsou platný JSON."],
    ["a wrong format", JSON.stringify({ format: "something-else" }), "Nejde o data aplikace Nabito."],
  ])("offers overwrite or cancel for %s, also on a first run", (_case, text, message) => {
    for (const current of [doc({ sessions: [session] }), doc()]) {
      expect(pickOutcome({ kind: "found", text }, current, ctx)).toEqual({ kind: "overwrite-or-cancel", message });
    }
  });

  it("offers overwrite or cancel when the file can't be read", () => {
    expect(pickOutcome({ kind: "unreadable" }, doc(), ctx)).toEqual({
      kind: "overwrite-or-cancel",
      message: "Soubor nejde přečíst.",
    });
  });
});

// While stored data is unreadable (`current` null) a pick must never
// overwrite a Backup: the app has nothing readable to write there.
describe("pick outcome while stored data is unreadable", () => {
  it("uses the folder when zaloha.json is missing", () => {
    expect(pickOutcome({ kind: "missing" }, null, ctx)).toEqual({ kind: "use-folder", reason: "missing" });
  });

  it("offers only restore or cancel for a valid Backup, even the default document", () => {
    for (const backup of [doc({ sessions: [session] }), doc()]) {
      expect(pickOutcome({ kind: "found", text: serializeDocument(backup) }, null, ctx)).toEqual({
        kind: "restore-or-cancel",
        backup,
      });
    }
  });

  it.each([
    ["invalid JSON", { kind: "found", text: "{ not json" }, "Data nejsou platný JSON."],
    ["a newer version", { kind: "found", text: JSON.stringify({ ...doc(), schemaVersion: 99 }) }, "Záloha je z novější verze aplikace"],
    ["an unreadable file", { kind: "unreadable" }, "Soubor nejde přečíst."],
  ] as const)("offers only cancel for %s", (_case, file, message) => {
    expect(pickOutcome(file, null, ctx)).toEqual({ kind: "cancel-only", message });
  });
});

// Test 39: which side of the choice panel gets the `novější` tag.
describe("novější tag", () => {
  const saved = (savedAt: string): Doc => doc({ savedAt });

  it("tags the Backup when it was saved later", () => {
    expect(newerSide(saved("2026-12-22T18:31:00.000Z"), saved("2026-12-14T09:12:00.000Z"))).toBe("backup");
  });

  it("tags the app's data when it was saved later", () => {
    expect(newerSide(saved("2026-12-14T09:12:00.000Z"), saved("2026-12-22T18:31:00.000Z"))).toBe("current");
  });

  it("tags neither when both were saved at the same time", () => {
    expect(newerSide(saved("2026-12-22T18:31:00.000Z"), saved("2026-12-22T18:31:00.000Z"))).toBeNull();
  });

  it("counts an unparseable savedAt as older", () => {
    expect(newerSide(saved("yesterday"), saved("2026-12-14T09:12:00.000Z"))).toBe("current");
    expect(newerSide(saved("2026-12-14T09:12:00.000Z"), saved(""))).toBe("backup");
  });

  it("tags neither when no savedAt parses", () => {
    expect(newerSide(saved("yesterday"), saved(""))).toBeNull();
  });
});

// Test 40: no pre-import copy when replacing the default document.
describe("nothing to lose", () => {
  it("is true for the default document, whenever it was saved", () => {
    expect(nothingToLose(doc())).toBe(true);
    expect(nothingToLose(doc({ savedAt: "2026-12-14T09:12:00.000Z" }))).toBe(true);
  });

  it("is false once a price is set", () => {
    expect(nothingToLose(doc({ settings: { ...doc().settings, price: 5 } }))).toBe(false);
  });

  it("is false once the Battery is changed", () => {
    expect(nothingToLose(doc({ settings: { ...doc().settings, battery: { cap: 64, loss: 12 } } }))).toBe(false);
    expect(nothingToLose(doc({ settings: { ...doc().settings, battery: { cap: 77, loss: 10 } } }))).toBe(false);
  });

  it("is false once a Plan is picked", () => {
    expect(nothingToLose(doc({ settings: { ...doc().settings, plans: { PRE: "GOLD" } } }))).toBe(false);
  });

  it("is false with any Session", () => {
    expect(nothingToLose(doc({ sessions: [session] }))).toBe(false);
  });
});

// Whether a restore or "start empty" writes a pre-import copy, and so
// whether the preview and the "start empty" panel mention it.
describe("pre-import copy needed", () => {
  it("is needed for data with something to lose", () => {
    expect(preImportCopyNeeded(serializeDocument(doc({ sessions: [session] })))).toBe(true);
  });

  it("is not needed for the default document", () => {
    expect(preImportCopyNeeded(serializeDocument(doc({ savedAt: "2026-12-14T09:12:00.000Z" })))).toBe(false);
  });

  it("is needed for unreadable stored text, so it is kept", () => {
    expect(preImportCopyNeeded("{ not json")).toBe(true);
  });

  it("is not needed when storage couldn't be read at all, as there is no text to copy", () => {
    expect(preImportCopyNeeded(null)).toBe(false);
  });
});

// The Záloha card's folder line and hint (docs/spec.md §5.5).
describe("Backup folder as the Záloha card shows it", () => {
  const ON_PHONE = (folder: string): string =>
    `Po každé změně se data uloží jen do tohoto telefonu (${folder}). Při ztrátě nebo výměně telefonu by se ztratila; ` +
    "vyberte složku na Disku Google nebo jinde mimo telefon. Vytvořte pro zálohy vlastní podsložku.";

  it("shows the default folder on the phone and nudges to pick one", () => {
    expect(backupFolderView(null)).toEqual({
      picked: false,
      name: "Dokumenty/Nabijeni",
      where: "v telefonu",
      hint: ON_PHONE("Dokumenty/Nabijeni"),
    });
  });

  it("keeps the nudge for a picked folder on the phone", () => {
    expect(backupFolderView({ uri: "content://x", name: "Nabijeni", where: "phone" })).toEqual({
      picked: true,
      name: "Nabijeni",
      where: "v telefonu",
      hint: ON_PHONE("Nabijeni"),
    });
  });

  it("names the provider app for a folder elsewhere", () => {
    expect(backupFolderView({ uri: "content://x", name: "Nabito zálohy", where: "Disk Google" })).toEqual({
      picked: true,
      name: "Nabito zálohy",
      where: "Disk Google",
      hint: "Po každé změně se data uloží do této složky. Nahrání mimo telefon zajišťuje aplikace Disk Google.",
    });
  });

  it("leaves the provider out when it is unknown", () => {
    expect(backupFolderView({ uri: "content://x", name: "Zálohy", where: null })).toEqual({
      picked: true,
      name: "Zálohy",
      where: null,
      hint: "Po každé změně se data uloží do této složky.",
    });
  });
});
