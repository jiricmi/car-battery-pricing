import "./style.css";
import "./app/forms.css";
import { exitApp, onBackButton } from "./adapters/back-button.ts";
import { preferencesStorage } from "./adapters/storage.ts";
import { backUpAfterChange, loadBackupStatus } from "./app/auto-backup.ts";
import { createController } from "./app/controller.ts";
import { startShell } from "./app/shell.ts";
import { prototypeEditor, prototypeTab } from "./app/prototype-switcher.ts";
import { detailPage } from "./screens/mesice/prototype/mesice-prototype.ts";
import { editorPage, firstSession } from "./screens/mesice/prototype/editor/editor-prototype.ts";
import { currentMonth } from "./core/index.ts";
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
    tabs: [zapisScreen, mesiceScreen, autaScreen, nastaveniScreen],
    onExit: exitApp,
    app,
  });

  // PROTOTYPE (throwaway, never merge): `?tab=mesice` opens that tab.
  if (prototypeTab() === "mesice") nav.selectTab("mesice");
  // PROTOTYPE (ticket #52): `?editor=` opens this month's detail and the editor of its first Home Session.
  if (prototypeEditor()) {
    nav.selectTab("mesice");
    nav.push(detailPage(currentMonth(app.context().now)));
    const id = firstSession({ app });
    if (id) nav.push(editorPage(id));
  }

  onBackButton(() => nav.back());
}

void main();
