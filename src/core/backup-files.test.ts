import { describe, expect, it } from "vitest";
import {
  automaticBackupFiles,
  BACKUP_FOLDER,
  preImportBackupFile,
  sharedBackupFile,
} from "./index.ts";

// Dates are built in local time: the calendar month is the user's local one.
describe("automatic Backup file names", () => {
  it("writes the latest copy and the copy for the current calendar month", () => {
    expect(automaticBackupFiles(new Date(2026, 10, 14, 9, 30))).toEqual([
      "zaloha.json",
      "zaloha-2026-11.json",
    ]);
  });

  it("pads single-digit months", () => {
    expect(automaticBackupFiles(new Date(2027, 0, 1, 0, 0))).toContain("zaloha-2027-01.json");
  });

  it("uses the local calendar month right before midnight at month end", () => {
    expect(automaticBackupFiles(new Date(2026, 11, 31, 23, 59, 59))).toContain(
      "zaloha-2026-12.json",
    );
  });

  it("keeps Backups in the Nabijeni folder", () => {
    expect(BACKUP_FOLDER).toBe("Nabijeni");
  });
});

describe("pre-import Backup file name", () => {
  it("stamps the local date and time to the second", () => {
    expect(preImportBackupFile(new Date(2026, 10, 30, 21, 5, 9))).toBe(
      "zaloha-pred-importem-2026-11-30-210509.json",
    );
  });
});

describe("shared Backup file name", () => {
  it("carries the local date so the copy is recognisable in a chat or mail", () => {
    expect(sharedBackupFile(new Date(2026, 2, 7, 8, 0))).toBe("zaloha-2026-03-07.json");
  });
});
