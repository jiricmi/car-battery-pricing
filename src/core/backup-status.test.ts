import { describe, expect, it } from "vitest";
import {
  backupStatusAfter,
  backupStatusAfterCheck,
  backupStatusView,
  type BackupStatus,
  type PickedBackupFolder,
} from "./index.ts";

const success = new Date(2026, 11, 22, 14, 5);
const failure = new Date(2026, 11, 22, 18, 30);
const drive: PickedBackupFolder = { uri: "content://drive/tree/1", name: "Nabito zálohy", where: "Disk Google" };

function status(overrides: Partial<BackupStatus> = {}): BackupStatus {
  return { lastSuccessAt: null, failedAt: null, failureKind: null, ...overrides };
}

describe("Záloha card status", () => {
  it("shows the last success", () => {
    expect(backupStatusView(status({ lastSuccessAt: success }), drive)).toEqual({
      kind: "status",
      text: "Poslední záloha: 22. 12. 2026 14:05.",
    });
  });

  it("says no Backup yet before the first one", () => {
    expect(backupStatusView(status(), null)).toEqual({ kind: "status", text: "Zatím žádná automatická záloha." });
  });
});

describe("Záloha card warning box", () => {
  it("asks to pick a folder when writing to the default folder failed", () => {
    expect(backupStatusView(status({ lastSuccessAt: success, failedAt: failure }), null)).toEqual({
      kind: "warning",
      title: "Zálohu se nedaří uložit (22. 12. 2026 18:30).",
      text:
        "Do složky Dokumenty/Nabijeni nejde zapisovat, nejspíš kvůli souborům z dřívější instalace. " +
        "Vyberte složku pro zálohy (může to být i Dokumenty/Nabijeni). Data v aplikaci jsou uložená.",
      pickLabel: "Vybrat složku pro zálohy",
    });
  });

  it("asks to pick the folder again when the picked folder is unavailable", () => {
    expect(
      backupStatusView(status({ lastSuccessAt: success, failedAt: failure, failureKind: "unavailable" }), drive),
    ).toEqual({
      kind: "warning",
      title: "Složka pro zálohy není dostupná.",
      text:
        "Aplikace už nemá přístup ke složce Nabito zálohy (Disk Google). " +
        "Poslední záloha: 22. 12. 2026 14:05. Data v aplikaci jsou uložená.",
      pickLabel: "Vybrat složku znovu",
    });
  });

  it("names an unavailable folder on the phone and says when no Backup succeeded yet", () => {
    const phone: PickedBackupFolder = { uri: "content://ext/tree/1", name: "Nabijeni", where: "phone" };
    const view = backupStatusView(status({ failedAt: failure, failureKind: "unavailable" }), phone);
    expect(view).toMatchObject({
      text:
        "Aplikace už nemá přístup ke složce Nabijeni (v telefonu). " +
        "Zatím žádná záloha se nepovedla. Data v aplikaci jsou uložená.",
    });
  });

  it("names an unavailable folder alone when its provider is unknown", () => {
    const unknown: PickedBackupFolder = { uri: "content://x/tree/1", name: "Zálohy", where: null };
    const view = backupStatusView(status({ failedAt: failure, failureKind: "unavailable" }), unknown);
    expect(view).toMatchObject({
      text: "Aplikace už nemá přístup ke složce Zálohy. Zatím žádná záloha se nepovedla. Data v aplikaci jsou uložená.",
    });
  });

  it("says a write to an available picked folder will be retried, with no button", () => {
    expect(
      backupStatusView(status({ lastSuccessAt: success, failedAt: failure, failureKind: "write-failed" }), drive),
    ).toEqual({
      kind: "warning",
      title: "Poslední záloha se nepovedla (22. 12. 2026 18:30).",
      text: "Zkusí se znovu při další změně. Poslední záloha: 22. 12. 2026 14:05. Data v aplikaci jsou uložená.",
      pickLabel: null,
    });
  });

  it("treats a picked-folder failure of unknown kind as write failed", () => {
    expect(backupStatusView(status({ failedAt: failure }), drive)).toEqual({
      kind: "warning",
      title: "Poslední záloha se nepovedla (22. 12. 2026 18:30).",
      text: "Zkusí se znovu při další změně. Zatím žádná záloha se nepovedla. Data v aplikaci jsou uložená.",
      pickLabel: null,
    });
  });
});

describe("Backup status after an attempt", () => {
  const earlier = new Date(2026, 11, 22, 12, 0);
  const now = new Date(2026, 11, 22, 18, 30);
  const failing = status({ lastSuccessAt: earlier, failedAt: earlier, failureKind: "unavailable" });

  it("records a success and clears the failure and its kind", () => {
    expect(backupStatusAfter(failing, { ok: true }, now)).toEqual(status({ lastSuccessAt: now }));
  });

  it("records a failed write to the default folder without a kind", () => {
    expect(backupStatusAfter(status({ lastSuccessAt: earlier }), { ok: false, folder: "default" }, now)).toEqual(
      status({ lastSuccessAt: earlier, failedAt: now }),
    );
  });

  it("classifies a failed write to a picked folder that is still available as write failed", () => {
    expect(backupStatusAfter(failing, { ok: false, folder: "available" }, now)).toEqual(
      status({ lastSuccessAt: earlier, failedAt: now, failureKind: "write-failed" }),
    );
  });

  it("classifies a failed write to a picked folder that is no longer available as unavailable", () => {
    expect(backupStatusAfter(status(), { ok: false, folder: "unavailable" }, now)).toEqual(
      status({ failedAt: now, failureKind: "unavailable" }),
    );
  });
});

// At app start a picked folder is checked: D2D copies Preferences but not the grant.
describe("Backup status after checking the picked folder at start", () => {
  it("flags an unavailable folder without inventing a failed attempt", () => {
    const checked = backupStatusAfterCheck(status({ lastSuccessAt: success }), false);
    expect(checked).toEqual(status({ lastSuccessAt: success, failureKind: "unavailable" }));
    expect(backupStatusView(checked, drive)).toEqual({
      kind: "warning",
      title: "Složka pro zálohy není dostupná.",
      text:
        "Aplikace už nemá přístup ke složce Nabito zálohy (Disk Google). " +
        "Poslední záloha: 22. 12. 2026 14:05. Data v aplikaci jsou uložená.",
      pickLabel: "Vybrat složku znovu",
    });
  });

  it("keeps the failed-at time of an earlier failed attempt", () => {
    expect(backupStatusAfterCheck(status({ failedAt: failure, failureKind: "write-failed" }), false)).toEqual(
      status({ failedAt: failure, failureKind: "unavailable" }),
    );
  });

  it("leaves the status as it was when the folder is available", () => {
    const failed = status({ lastSuccessAt: success, failedAt: failure, failureKind: "write-failed" });
    expect(backupStatusAfterCheck(failed, true)).toEqual(failed);
  });

  it("drops an earlier unavailable flag with no failed attempt once the folder is available again", () => {
    expect(backupStatusAfterCheck(status({ lastSuccessAt: success, failureKind: "unavailable" }), true)).toEqual(
      status({ lastSuccessAt: success }),
    );
  });
});
