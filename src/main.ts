import "./style.css";
import { exitApp, onBackButton } from "./adapters/back-button.ts";
import { startShell } from "./app/shell.ts";
import { autaScreen } from "./screens/auta.ts";
import { mesiceScreen } from "./screens/mesice.ts";
import { nastaveniScreen } from "./screens/nastaveni.ts";
import { zapisScreen } from "./screens/zapis.ts";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Missing #app element");

const nav = startShell({
  root,
  tabs: [zapisScreen, mesiceScreen, autaScreen, nastaveniScreen],
  onExit: exitApp,
});

onBackButton(() => nav.back());
