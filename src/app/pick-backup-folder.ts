// The pick flow (docs/spec.md §6): "Vybrat složku pro zálohy" /
// "Změnit složku" / "Vybrat složku znovu". Picks a folder, reads its
// `zaloha.json` and lets the core decide (`pickOutcome`). Missing or same
// data → the folder becomes the Backup folder at once. A different, newer
// or invalid Backup opens the choice panel: restore from it, overwrite it,
// or cancel. Not tied to Nastavení: any card can place the button and the
// panel.
import { pickFolder, readFolderFile, releaseFolder } from "../adapters/backup-folder.ts";
import {
  backupSummary,
  LATEST_BACKUP_FILE,
  newerSide,
  pickOutcome,
  restoreBackup,
  serializeDocument,
  type Doc,
  type PickedBackupFolder,
  type PickOutcome,
} from "../core/index.ts";
import { backupFolder, FOLDER_NOT_SAVED, restoreIntoBackupFolder, useBackupFolder } from "./auto-backup.ts";
import type { AppController } from "./controller.ts";
import { h } from "./dom.ts";
import { keepPreImportCopy, rejection, savedAt, summaryList, type ActionWithPanel } from "./restore.ts";
import { showToast } from "./toast.ts";

export type PickFolderOptions = {
  label: string;
  primary?: boolean;
  /** Called after the Backup folder changed, e.g. `nav.refresh`. */
  onChange: () => void;
};

/** The outcomes that need the user's choice. */
type Choice = Exclude<PickOutcome, { kind: "use-folder" }>;

/**
 * The pick whose choice panel is open: its new grant is held until a
 * button is pressed, another pick starts or the panel leaves the screen.
 * Module-level, so a panel dropped by a re-render or navigation is found.
 */
let pending: { picked: PickedBackupFolder; panel: HTMLElement } | null = null;

/** Closes the open choice panel, if any, and gives up its grant (see `cancelPick`). */
async function releasePending(): Promise<void> {
  const open = pending;
  pending = null;
  if (!open) return;
  open.panel.replaceChildren();
  await cancelPick(open.picked);
}

/**
 * Call after every render: a choice panel no longer on screen (re-render,
 * navigation) gives up its grant, unless it became the Backup folder's.
 */
export async function releaseAbandonedPick(): Promise<void> {
  if (pending && !pending.panel.isConnected) await releasePending();
}

/** A button running the pick flow and the panel the flow opens; the caller places both. */
export function pickBackupFolder(app: AppController, { label, primary = false, onChange }: PickFolderOptions): ActionWithPanel {
  // Enabled while stored data is unreadable too: a re-pick is the only fix
  // for an unavailable folder, and the pre-import copy of the unreadable
  // data needs a writable folder. The core never offers overwriting then.
  const button = actionButton(label, primary);
  const panel = h("div", { class: "restore__slot" });

  const done = (): void => {
    if (pending?.panel === panel) pending = null;
    panel.replaceChildren();
    onChange();
  };

  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await releasePending();
      const picked = await pickFolder();
      if (!picked) return;

      // While stored data is unreadable `app.doc` is only a placeholder.
      const current = app.status.kind === "ok" ? app.doc : null;
      const outcome = pickOutcome(await readFolderFile(picked, LATEST_BACKUP_FILE), current, app.context());
      if (outcome.kind === "use-folder") {
        if (await adopt(app, picked)) onChange();
        return;
      }
      pending = { picked, panel };
      panel.replaceChildren(
        choicePanel(app, picked, outcome, {
          restored: done,
          overwritten: done,
          cancelled: () => void releasePending(),
        }),
      );
      // Dropped while the folder was being read.
      await releaseAbandonedPick();
    } finally {
      button.disabled = false;
    }
  });

  return { button, panel };
}

function actionButton(label: string, primary = false): HTMLButtonElement {
  return h("button", { class: primary ? "button button--primary" : "button", type: "button" }, label);
}

type ChoiceHandlers = { restored: () => void; overwritten: () => void; cancelled: () => void };

/**
 * The choice for a folder that already holds a different Backup (pick flow
 * step 2–3): `Obnovit ze zálohy` / `Přepsat aktuálními daty` / `Zrušit`,
 * fewer on a first run, for a newer version or an invalid file (those two
 * show `Zálohu nejde obnovit: <reason>` instead of the heading).
 */
function choicePanel(app: AppController, picked: PickedBackupFolder, choice: Choice, on: ChoiceHandlers): HTMLElement {
  const buttons: HTMLButtonElement[] = [];
  const action = (label: string, run: () => Promise<void>, primary = false): HTMLButtonElement => {
    const button = actionButton(label, primary);
    button.addEventListener("click", async () => {
      for (const each of buttons) each.disabled = true;
      try {
        await run();
      } finally {
        for (const each of buttons) each.disabled = false;
      }
    });
    buttons.push(button);
    return button;
  };

  const restore = (label: string, backup: Doc): HTMLButtonElement =>
    action(
      label,
      async () => {
        // The previewed document, so what is restored is what was shown.
        const text = serializeDocument(backup);
        const result = await restoreIntoBackupFolder(picked, () => app.replace(restoreBackup, { text }, keepPreImportCopy));
        if (!result.ok) {
          showToast(result.error, "error");
          return;
        }
        showToast("Data obnovena ze zálohy");
        on.restored();
      },
      true,
    );
  const overwrite = action("Přepsat aktuálními daty", async () => {
    if (await adopt(app, picked)) on.overwritten();
    else on.cancelled();
  });
  const cancel = action("Zrušit", async () => on.cancelled());

  const backupTitle = `Záloha ve složce ${picked.name}`;
  const heading = h("p", {}, h("strong", {}, `Ve složce ${picked.name} už je záloha.`));
  let body: (HTMLElement | null)[];
  let actions: HTMLButtonElement[];
  switch (choice.kind) {
    case "choose": {
      const newer = newerSide(choice.backup, app.doc);
      body = [
        heading,
        h(
          "div",
          { class: "pick-choice" },
          side(backupTitle, choice.backup, newer === "backup"),
          side("Data v aplikaci", app.doc, newer === "current"),
        ),
        h(
          "p",
          { class: "restore__warning" },
          "Obnovit: data v aplikaci se nahradí zálohou. Přepsat: záloha ve složce se nahradí daty z aplikace.",
        ),
      ];
      actions = [restore("Obnovit ze zálohy", choice.backup), overwrite, cancel];
      break;
    }
    case "restore-or-cancel":
      body = [
        heading,
        side(backupTitle, choice.backup, false),
        h("p", { class: "restore__warning" }, "Obnovit: data se načtou ze zálohy a aplikace do této složky začne zálohovat."),
      ];
      actions = [restore("Obnovit", choice.backup), cancel];
      break;
    case "cancel-only":
      body = [rejection(choice.message)];
      actions = [cancel];
      break;
    case "overwrite-or-cancel":
      body = [rejection(choice.message)];
      actions = [overwrite, cancel];
      break;
  }

  return h(
    "div",
    { class: "restore__panel", role: "group", "aria-label": "Složka už obsahuje zálohu" },
    ...body,
    h("div", { class: "restore__actions" }, ...actions),
  );
}

/** One summary: title (+ `novější`), `Uloženo …`, today's preview list. */
function side(title: string, doc: Doc, newer: boolean): HTMLElement {
  return h(
    "div",
    { class: "pick-choice__side" },
    h("p", {}, h("strong", {}, title), newer ? h("span", { class: "pick-choice__tag" }, "novější") : null),
    h("p", { class: "restore__meta" }, `Uloženo ${savedAt(doc.savedAt)}`),
    summaryList(backupSummary(doc)),
  );
}

/**
 * The folder becomes the Backup folder and gets the current state at once;
 * nothing is written while stored data is unreadable.
 */
async function adopt(app: AppController, picked: PickedBackupFolder): Promise<boolean> {
  const text = app.status.kind === "ok" ? serializeDocument(app.doc) : null;
  const ok = await useBackupFolder(picked, text, app.context().now);
  if (!ok) {
    await cancelPick(picked);
    showToast(FOLDER_NOT_SAVED, "error");
  }
  return ok;
}

/** "Zrušit": gives up the new grant unless it is the current Backup folder's. */
async function cancelPick(picked: PickedBackupFolder): Promise<void> {
  if (picked.uri !== backupFolder()?.uri) await releaseFolder(picked);
}
