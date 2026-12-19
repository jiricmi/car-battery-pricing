import "./about-footer.css";
import { readAppVersion } from "../../adapters/app-info.ts";
import { h } from "../../app/dom.ts";
import { aboutLine, APP_AUTHOR, APP_NAME } from "../../core/index.ts";

// The version can't change while the app runs: ask Android once.
let version: ReturnType<typeof readAppVersion> | undefined;

/** Footer of Nastavení: "Nabito · verze 1.1 (2)" and "Vytvořil jiricmi". */
export function aboutFooter(): HTMLElement {
  const line = h("p", {}, APP_NAME);
  version ??= readAppVersion();
  void version.then((v) => {
    line.textContent = aboutLine(v);
  });
  return h("footer", { class: "about" }, line, h("p", {}, `Vytvořil ${APP_AUTHOR}`));
}
