import "./style.css";
import { exitApp, onBackButton } from "./adapters/back-button.ts";
import { preferencesStorage } from "./adapters/storage.ts";
import { backUpAfterChange, checkBackupAtStart, loadBackupStatus } from "./app/auto-backup.ts";
import { createController } from "./app/controller.ts";
import { loadFonts } from "./app/fonts.ts";
import { watchKeyboard } from "./app/keyboard.ts";
import { startShell } from "./app/shell.ts";
import { mesiceScreen } from "./screens/mesice.ts";
import { nastaveniScreen } from "./screens/nastaveni.ts";
import { zapisScreen } from "./screens/zapis.ts";

async function main(): Promise<void> {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("Missing #app element");

  watchKeyboard();
  const fonts = loadFonts();
  const app = await createController({ storage: preferencesStorage });

  // Automatic Backup to the Backup folder after every change.
  // At start: a picked folder is checked, a failed attempt retried.
  await loadBackupStatus();
  app.onPersisted(backUpAfterChange);
  await checkBackupAtStart(app);

  await fonts;
  const nav = startShell({
    root,
    tabs: [zapisScreen, mesiceScreen, nastaveniScreen],
    onExit: exitApp,
    app,
  });

  onBackButton(() => nav.back());
}

void main();
