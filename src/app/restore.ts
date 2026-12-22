// "Obnovit ze zálohy" (docs/spec.md §6): pick a Backup file, preview it,
// confirm, save the current data to a pre-import copy, then replace
// everything. Used by Nastavení, the first-run card on Zápis and the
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
import { h } from "./dom.ts";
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
 * "Obnovit ze zálohy" ("Obnovit ze souboru" on the first-run card): the
 * panel shows the picked file's preview (with Obnovit / Zrušit) or why it
 * was rejected.
 */
export function restoreFromBackup(app: AppController, label = "Obnovit ze zálohy"): ActionWithPanel {
  const button = h("button", { class: "button", type: "button" }, label);
  const panel = h("div", { class: "restore__slot" });

  button.addEventListener("click", async () => {
    // The pre-import copy couldn't be written; only a new pick helps.
    if (await backupFolderUnavailable()) {
      panel.replaceChildren();
      showToast(FOLDER_UNAVAILABLE, "error");
      return;
    }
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
  const button = h("button", { class: "button", type: "button" }, "Začít s prázdnými daty");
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
      h(
        "div",
        { class: "restore__panel", role: "group", "aria-label": "Začít s prázdnými daty" },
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
      "Všechna současná data se nahradí obsahem zálohy, nic se neslučuje.",
      note && ` ${note}`,
    ),
    h("div", { class: "restore__actions" }, confirm, cancel),
  );
}

/** Today's preview list: Nabíjení (Home / Public split) and Období. */
export function summaryList({ sessions, home, public: publicCount, from, to }: BackupSummary): HTMLElement {
  return h(
    "dl",
    { class: "restore__summary" },
    h("dt", {}, "Nabíjení"),
    // "42 (doma 30, veřejně 12)"
    h("dd", {}, sessions > 0 ? `${sessions} (${SESSION_KIND_IN_TEXT.home} ${home}, ${SESSION_KIND_IN_TEXT.public} ${publicCount})` : "0"),
    h("dt", {}, "Období"),
    h("dd", {}, from && to ? `${formatDay(from)} – ${formatDay(to)}` : "bez nabíjení"),
  );
}

/** `Zálohu nejde obnovit: <message>` */
export function rejection(message: string): HTMLElement {
  const sentence = /[.!?]$/.test(message) ? message : `${message}.`;
  return h("p", { class: "restore__error", role: "alert" }, `Zálohu nejde obnovit: ${sentence}`);
}

/** `savedAt` for `Uloženo …`; the raw text when it doesn't parse. */
export function savedAt(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : formatDateTime(date);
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
