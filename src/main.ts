import "./style.css";
import "./app/forms.css";
import { exitApp, onBackButton } from "./adapters/back-button.ts";
import { preferencesStorage } from "./adapters/storage.ts";
import { backUpAfterChange, loadBackupStatus } from "./app/auto-backup.ts";
import { createController } from "./app/controller.ts";
import { startShell } from "./app/shell.ts";
import { prototypeTab, prototypeVariant } from "./app/prototype-switcher.ts";
import { autaScreen } from "./screens/auta.ts";
import { mesiceScreen } from "./screens/mesice.ts";
import { nastaveniScreen } from "./screens/nastaveni.ts";
import { zapisScreen } from "./screens/zapis.ts";

async function main(): Promise<void> {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("Missing #app element");

  const app = await createController({ storage: preferencesStorage });

  // Automatic Backup to Documents/Nabijeni/ after every change.
  await loadBackupStatus();
  app.onPersisted(backUpAfterChange);

  const nav = startShell({
    root,
    // PROTOTYPE (ticket #53): v2 has no Auta tab.
    tabs: prototypeVariant() ? [zapisScreen, mesiceScreen, nastaveniScreen] : [zapisScreen, mesiceScreen, autaScreen, nastaveniScreen],
    onExit: exitApp,
    app,
  });

  // PROTOTYPE (throwaway, never merge): `?tab=nastaveni` opens that tab.
  if (prototypeTab() === "nastaveni") nav.selectTab("nastaveni");

  onBackButton(() => nav.back());
}

void main();
