import "./style.css";
import "./app/forms.css";
import { exitApp, onBackButton } from "./adapters/back-button.ts";
import { preferencesStorage } from "./adapters/storage.ts";
import { backUpAfterChange, loadBackupStatus, retryFailedBackup } from "./app/auto-backup.ts";
import { createController } from "./app/controller.ts";
import { startShell } from "./app/shell.ts";
import { mesiceScreen } from "./screens/mesice.ts";
import { nastaveniScreen } from "./screens/nastaveni.ts";
import { zapisScreen } from "./screens/zapis.ts";

async function main(): Promise<void> {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("Missing #app element");

  const app = await createController({ storage: preferencesStorage });

  // Automatic Backup to the Backup folder after every change.
  // Retried at start when the last attempt failed.
  await loadBackupStatus();
  app.onPersisted(backUpAfterChange);
  await retryFailedBackup(app);

  const nav = startShell({
    root,
    tabs: [zapisScreen, mesiceScreen, nastaveniScreen],
    onExit: exitApp,
    app,
  });

  onBackButton(() => nav.back());
}

void main();
