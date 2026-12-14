import { Preferences } from "@capacitor/preferences";
import type { DocumentStorage } from "../app/controller.ts";

/** The one Preferences key holding the whole document as JSON. */
const DOCUMENT_KEY = "document";

/**
 * Primary storage: the whole document under one `@capacitor/preferences`
 * key (SharedPreferences on Android, localStorage in `npm run dev`).
 * Never throws; failures come back as `{ ok: false }`.
 */
export const preferencesStorage: DocumentStorage = {
  async read() {
    try {
      const { value } = await Preferences.get({ key: DOCUMENT_KEY });
      return { ok: true, text: value };
    } catch (error) {
      console.error("Reading the document failed", error);
      return { ok: false };
    }
  },

  async write(text) {
    try {
      await Preferences.set({ key: DOCUMENT_KEY, value: text });
      return { ok: true };
    } catch (error) {
      console.error("Writing the document failed", error);
      return { ok: false };
    }
  },
};
