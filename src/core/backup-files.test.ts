import { describe, expect, it } from "vitest";
import {
  automaticBackupFiles,
  DEFAULT_BACKUP_FOLDER,
  LATEST_BACKUP_FILE,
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
    expect(DEFAULT_BACKUP_FOLDER).toBe("Nabijeni");
  });
});

// Test 41: a picked Backup folder gets the same names as Documents/Nabijeni.
describe("Backup file names in the Backup folder", () => {
  it("keeps zaloha.json, the monthly file and the pre-import copy", () => {
    const now = new Date(2026, 11, 22, 14, 30, 5);
    expect(LATEST_BACKUP_FILE).toBe("zaloha.json");
    expect(automaticBackupFiles(now)).toEqual(["zaloha.json", "zaloha-2026-12.json"]);
    expect(preImportBackupFile(now)).toBe("zaloha-pred-importem-2026-12-22-143005.json");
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
