// "Obnovit ze zálohy" (docs/spec.md §6): pick a Backup file, preview it,
// confirm, save the current data to a pre-import copy, then replace
// everything. Used by Nastavení, the first-run panel in Zápis and the
// unreadable-storage banner, which also offers starting empty.
import "./restore.css";
import { backupFolder, backupFolderUnavailable, FOLDER_UNAVAILABLE, writeToBackupFolder } from "./auto-backup.ts";
import {
  backupFolderView,
  backupSummary,
  formatDateTime,
  formatDay,
  loadDocument,
  preImportBackupFile,
  preImportCopyNeeded,
  restoreBackup,
  serializeDocument,
  SESSION_KIND_IN_TEXT,
  startEmpty,
  type BackupSummary,
  type Doc,
} from "../core/index.ts";
import type { AppController, KeepCopy } from "./controller.ts";
import { button as plainButton, buttonStack } from "./button.ts";
import { h } from "./dom.ts";
import { errorLine } from "./error-line.ts";
import { factPart, facts } from "./facts.ts";
import { panel as raisedPanel } from "./panel.ts";
import { pickFile } from "./pick-file.ts";
import { showToast } from "./toast.ts";
import { twoStepButton } from "./two-step-button.ts";

/**
 * Writes the current data to `zaloha-pred-importem-….json` in the (then
 * current) Backup folder, unless there's nothing to lose (the default
 * document). Unreadable stored text is always kept.
 */
export const keepPreImportCopy: KeepCopy = async (text, now) => {
  if (!preImportCopyNeeded(text)) return { ok: true };
  return writeToBackupFolder(preImportBackupFile(now), text);
};

/**
 * `<subject> do složky pro zálohy (<name>).` for the import preview and
 * "start empty"; `null` when `replace` will write no copy: nothing to
 * lose, or storage couldn't be read at all (no text to copy). While
 * stored data is unreadable `app.doc` is only a placeholder.
 */
function preImportNote(app: AppController, subject = "Předtím se uloží"): string | null {
  const text = app.status.kind === "ok" ? serializeDocument(app.doc) : app.status.text;
  if (!preImportCopyNeeded(text)) return null;
  return `${subject} do složky pro zálohy (${backupFolderView(backupFolder()).name}).`;
}

/** A button and the panel it opens; the caller places both. */
export type ActionWithPanel = { button: HTMLButtonElement; panel: HTMLElement };

/**
 * "Obnovit ze zálohy" ("Obnovit ze souboru" on the first-run panel): the
 * panel shows the picked file's preview (with Obnovit / Zrušit) or why it
 * was rejected.
 */
export function restoreFromBackup(app: AppController, label = "Obnovit ze zálohy"): ActionWithPanel {
  const button = plainButton(label);
  const panel = h("div", { class: "restore__slot" });

  button.addEventListener("click", async () => {
    // The pre-import copy couldn't be written; only a new pick helps.
    if (await backupFolderUnavailable()) {
      panel.replaceChildren();
      showToast(FOLDER_UNAVAILABLE, "error");
      return;
    }
    // No `accept` filter: Android greys out Backups that chat or mail apps
    // saved as `application/octet-stream`, and the core rejects anything
    // that isn't a Backup anyway.
    const file = await pickFile();
    if (!file) return;

    let text: string;
    try {
      text = await file.text();
    } catch (error) {
      console.error("Reading the picked file failed", error);
      panel.replaceChildren(rejection("Soubor nejde přečíst."));
      return;
    }

    const loaded = loadDocument(text, app.context());
    if (!loaded.ok) {
      panel.replaceChildren(rejection(loaded.message));
      return;
    }
    panel.replaceChildren(preview(app, file.name, text, loaded.doc, () => panel.replaceChildren()));
  });

  return { button, panel };
}

/**
 * "Začít s prázdnými daty" for the unreadable-storage banner: opens (or
 * closes) a panel explaining what happens, with the two-step "Smazat a
 * začít znovu" that replaces the stored data with the default document.
 */
export function startEmptyAction(app: AppController): ActionWithPanel {
  const button = plainButton("Začít s prázdnými daty");
  const panel = h("div", { class: "restore__slot" });

  button.addEventListener("click", () => {
    if (panel.hasChildNodes()) {
      panel.replaceChildren();
      return;
    }
    const note = preImportNote(app, "Nečitelná data se předtím uloží");
    const confirm = twoStepButton({
      label: "Smazat a začít znovu",
      onConfirm: async () => {
        const result = await app.replace(startEmpty, undefined, keepPreImportCopy);
        showToast(result.ok ? "Začínáte s prázdnými daty" : result.error, result.ok ? "info" : "error");
      },
    });
    panel.replaceChildren(
      raisedPanel(
        { role: "group", "aria-label": "Začít s prázdnými daty" },
        h(
          "p",
          {},
          "Uložená data se přepíšou výchozími (žádná nabíjení, cena nenastavená).",
          note && ` ${note}`,
        ),
        confirm,
      ),
    );
  });

  return { button, panel };
}

function preview(app: AppController, fileName: string, text: string, backup: Doc, close: () => void): HTMLElement {
  const note = preImportNote(app);
  const confirm = plainButton("Obnovit", "primary");
  const cancel = plainButton("Zrušit");
  cancel.addEventListener("click", close);
  confirm.addEventListener("click", async () => {
    confirm.disabled = true;
    // Parsed again from the same text, so what is restored is what was previewed.
    const result = await app.replace(restoreBackup, { text }, keepPreImportCopy);
    if (result.ok) showToast("Data obnovena ze zálohy");
    else {
      confirm.disabled = false;
      showToast(result.error, "error");
    }
  });

  return raisedPanel(
    { role: "group", "aria-label": "Náhled zálohy" },
    h("h3", {}, fileName),
    h("p", { class: "hint" }, `Uloženo ${savedAt(backup.savedAt)}`),
    summaryList(backupSummary(backup)),
    h(
      "p",
      {},
      "Všechna současná data se nahradí obsahem zálohy, nic se neslučuje.",
      note && ` ${note}`,
    ),
    buttonStack(confirm, cancel),
  );
}

/** Today's preview list: Nabíjení (Home / Public split) and Období. */
export function summaryList({ sessions, home, public: publicCount, from, to }: BackupSummary): HTMLElement {
  return facts(
    // "42 (doma 30, veřejně 12)"
    sessions > 0
      ? ["Nabíjení", `${sessions} (${SESSION_KIND_IN_TEXT.home} ${home}, `, factPart(`${SESSION_KIND_IN_TEXT.public} ${publicCount})`)]
      : ["Nabíjení", "0"],
    from && to ? ["Období", factPart(`${formatDay(from)} –`), " ", factPart(formatDay(to))] : ["Období", "bez nabíjení"],
  );
}

/** `Zálohu nejde obnovit: <message>` */
export function rejection(message: string): HTMLElement {
  const sentence = /[.!?]$/.test(message) ? message : `${message}.`;
  const line = errorLine("alert");
  line.show(`Zálohu nejde obnovit: ${sentence}`);
  return line.element;
}

/** `savedAt` for `Uloženo …`; the raw text when it doesn't parse. */
export function savedAt(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : formatDateTime(date);
}
