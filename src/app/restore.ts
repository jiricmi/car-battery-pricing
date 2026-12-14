// "Obnovit ze zálohy" (docs/spec.md §6): pick a Backup file, preview it,
// confirm, save the current data to a pre-import copy, then replace
// everything. Used by Nastavení, the first-run card on Zápis and the
// unreadable-storage banner, which also offers starting empty.
import "./restore.css";
import { writeBackupFile } from "../adapters/files.ts";
import {
  BACKUP_FOLDER,
  backupSummary,
  loadDocument,
  preImportBackupFile,
  restoreBackup,
  startEmpty,
  type BackupSummary,
  type Doc,
} from "../core/index.ts";
import type { AppController, KeepCopy } from "./controller.ts";
import { h } from "./dom.ts";
import { showToast } from "./toast.ts";

const dateTime = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeStyle: "short" });

/** Writes the current data to `Documents/Nabijeni/zaloha-pred-importem-….json`. */
const keepPreImportCopy: KeepCopy = (text, now) => writeBackupFile(preImportBackupFile(now), text);

/** A button and the panel it opens; the caller places both. */
export type ActionWithPanel = { button: HTMLButtonElement; panel: HTMLElement };

/**
 * "Obnovit ze zálohy": the panel shows the picked file's preview (with
 * Obnovit / Zrušit) or why it was rejected.
 */
export function restoreFromBackup(app: AppController): ActionWithPanel {
  const button = h("button", { class: "button", type: "button" }, "Obnovit ze zálohy");
  const panel = h("div", { class: "restore__slot" });

  button.addEventListener("click", async () => {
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
 * "Začít s prázdnými daty" for the unreadable-storage banner: replaces the
 * stored data with the default document after an explicit confirmation.
 */
export function startEmptyAction(app: AppController): ActionWithPanel {
  const button = h("button", { class: "button", type: "button" }, "Začít s prázdnými daty");
  const panel = h("div", { class: "restore__slot" });

  button.addEventListener("click", () => {
    const confirm = h("button", { class: "button restore__danger", type: "button" }, "Smazat a začít znovu");
    const cancel = h("button", { class: "button", type: "button" }, "Zrušit");
    cancel.addEventListener("click", () => panel.replaceChildren());
    confirm.addEventListener("click", async () => {
      confirm.disabled = true;
      const result = await app.replace(startEmpty, undefined, keepPreImportCopy);
      if (result.ok) showToast("Začínáte s prázdnými daty");
      else {
        confirm.disabled = false;
        showToast(result.error, "error");
      }
    });

    panel.replaceChildren(
      h(
        "div",
        { class: "restore__panel", role: "group", "aria-label": "Začít s prázdnými daty" },
        h("p", {}, h("strong", {}, "Opravdu začít s prázdnými daty?")),
        h(
          "p",
          {},
          "Uložená data se přepíšou výchozími (jedno auto, žádná nabíjení ani platby). ",
          `Nečitelná data se předtím uloží do složky Dokumenty/${BACKUP_FOLDER}.`,
        ),
        h("div", { class: "restore__actions" }, confirm, cancel),
      ),
    );
  });

  return { button, panel };
}

function preview(app: AppController, fileName: string, text: string, backup: Doc, close: () => void): HTMLElement {
  const confirm = h("button", { class: "button button--primary", type: "button" }, "Obnovit");
  const cancel = h("button", { class: "button", type: "button" }, "Zrušit");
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

  return h(
    "div",
    { class: "restore__panel", role: "group", "aria-label": "Náhled zálohy" },
    h("p", {}, h("strong", {}, fileName)),
    h("p", { class: "restore__meta" }, `Uloženo ${savedAt(backup.savedAt)}`),
    summaryList(backupSummary(backup)),
    h(
      "p",
      { class: "restore__warning" },
      "Všechna současná data se nahradí obsahem zálohy, nic se neslučuje. ",
      `Předtím se uloží do složky Dokumenty/${BACKUP_FOLDER} (zaloha-pred-importem-….json).`,
    ),
    h("div", { class: "restore__actions" }, confirm, cancel),
  );
}

function summaryList({ cars, sessions, payments, from, to }: BackupSummary): HTMLElement {
  return h(
    "dl",
    { class: "restore__summary" },
    h("dt", {}, "Auta"),
    h("dd", {}, String(cars)),
    h("dt", {}, "Nabíjení"),
    h("dd", {}, String(sessions)),
    h("dt", {}, "Platby"),
    h("dd", {}, String(payments)),
    h("dt", {}, "Období"),
    h("dd", {}, from && to ? `${czechDate(from)} – ${czechDate(to)}` : "bez nabíjení"),
  );
}

function rejection(message: string): HTMLElement {
  return h("p", { class: "restore__error", role: "alert" }, `Zálohu nejde obnovit: ${message}`);
}

/** "2026-11-30" → "30. 11. 2026" */
function czechDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${Number(day)}. ${Number(month)}. ${year}`;
}

function savedAt(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
}

/**
 * Opens the system file picker. No `accept` filter: Android greys out
 * Backups that chat or mail apps saved as `application/octet-stream`, and
 * the core rejects anything that isn't a Backup anyway. Resolves `null`
 * when the picker is closed without a file (where the WebView reports it).
 */
function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = h("input", { type: "file", hidden: true });
    const done = (file: File | null): void => {
      input.remove();
      resolve(file);
    };
    input.addEventListener("change", () => done(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => done(null), { once: true });
    document.body.append(input);
    input.click();
  });
}
