import "./style.css";
import { exitApp, onBackButton } from "./adapters/back-button.ts";
import { readLastIntro } from "./adapters/intro-day.ts";
import { preferencesStorage } from "./adapters/storage.ts";
import { backUpAfterChange, checkBackupAtStart, loadBackupStatus } from "./app/auto-backup.ts";
import { createController } from "./app/controller.ts";
import { loadFonts } from "./app/fonts.ts";
import { skipIntro, startIntro } from "./app/intro.ts";
import { watchKeyboard } from "./app/keyboard.ts";
import { startShell } from "./app/shell.ts";
import { mesiceScreen } from "./screens/mesice.ts";
import { nastaveniScreen } from "./screens/nastaveni.ts";
import { cenikyPrototype } from "./screens/prototype/ceniky-prototype.ts";
import { zapisScreen } from "./screens/zapis.ts";

async function main(): Promise<void> {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("Missing #app element");

  watchKeyboard();
  const fonts = loadFonts();
  const reading = readLastIntro();
  const app = await createController({ storage: preferencesStorage });

  // Automatic Backup to the Backup folder after every change.
  // At start: a picked folder is checked, a failed attempt retried.
  await loadBackupStatus();
  app.onPersisted(backUpAfterChange);
  await checkBackupAtStart(app);

  await fonts;
  // Before the shell, so the intro covers its first frame.
  const lastIntro = await reading;
  const nav = startShell({
    root,
    tabs: [zapisScreen, cenikyPrototype, mesiceScreen, nastaveniScreen],
    onExit: exitApp,
    app,
  });

  startIntro(app, lastIntro);

  onBackButton(() => {
    if (!skipIntro()) nav.back();
  });
}

void main();
