import { Preferences } from "@capacitor/preferences";
import type { LastIntro } from "../core/index.ts";

// The day the charging intro last played, next to the Backup status in
// Preferences: never in the document, so it isn't in a Backup either.
const KEY = "intro.lastPlayed";

/** Never throws; a failure means no intro. */
export async function readLastIntro(): Promise<LastIntro> {
  try {
    const { value } = await Preferences.get({ key: KEY });
    return { ok: true, day: value };
  } catch (error) {
    console.error(`Reading ${KEY} failed`, error);
    return { ok: false };
  }
}

/** Never throws; the intro plays only once this is stored, else it would play at every start. */
export async function writeLastIntro(day: string): Promise<{ ok: boolean }> {
  try {
    await Preferences.set({ key: KEY, value: day });
    return { ok: true };
  } catch (error) {
    console.error(`Writing ${KEY} failed`, error);
    return { ok: false };
  }
}
