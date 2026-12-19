/** Shown in the launcher and the Nastavení footer (docs/spec.md §11). */
export const APP_NAME = "Nabito";

/** Shown in the Nastavení footer as the app's creator. */
export const APP_AUTHOR = "jiricmi";

/** Version of the installed APK: `versionName` and `versionCode`. */
export type AppVersion = { name: string; build: string };

/**
 * First line of the Nastavení footer: "Nabito · verze 1.1 (2)", or
 * "Nabito · vývojová verze" when there is no APK (`npm run dev`).
 */
export function aboutLine(version: AppVersion | null): string {
  const label = version ? `verze ${version.name} (${version.build})` : "vývojová verze";
  return `${APP_NAME} · ${label}`;
}
