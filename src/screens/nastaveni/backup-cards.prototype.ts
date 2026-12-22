// PROTOTYPE, throwaway (branch prototype/backup-folder-cards, ticket #98).
// Three variants of the Záloha card (Nastavení) and the first-run card
// (Zápis) with a Backup folder, switchable via ?variant=A|B|C, plus a
// stubbed Backup state via ?state=…. Nothing here touches real files.
import "./backup-cards.prototype.css";
import { h } from "../../app/dom.ts";
import type { ScreenContext } from "../../app/screen.ts";

const VARIANTS = {
  A: "Rozšířená dnešní karta",
  B: "Dva oddíly: automatická / ruční",
  C: "Přehled + připomínka na Zápisu",
} as const;
type Variant = keyof typeof VARIANTS;

const STATES = {
  "default-ok": "Výchozí složka, OK",
  "default-failed": "Výchozí složka, zápis selhává (osiřelé soubory)",
  "picked-ok": "Vybraná složka na Disku, OK",
  "picked-unavailable": "Vybraná složka nedostupná (grant/D2D)",
  "picked-write-failed": "Vybraná složka, přechodná chyba",
  choice: "Právě vybraná složka s zaloha.json (aplikace má data)",
  "choice-first-run": "Právě vybraná složka s zaloha.json (první spuštění)",
} as const;
type State = keyof typeof STATES;

const params = new URLSearchParams(location.search);
let variant: Variant = (params.get("variant") as Variant) in VARIANTS ? (params.get("variant") as Variant) : "A";
let state: State = (params.get("state") as State) in STATES ? (params.get("state") as State) : "default-ok";
let nudgeDismissed = false;
let firstRunCollapsed = false;
let lastCtx: ScreenContext | null = null;

const DEFAULT_FOLDER = "Dokumenty/Nabijeni";
const PICKED_FOLDER = "Nabito zálohy";
const PICKED_PROVIDER = "Disk Google";
const LAST_OK = "22. 12. 2026 14:05";
const FAILED_AT = "22. 12. 2026 18:31";

function set(next: { variant?: Variant; state?: State }): void {
  if (next.variant) variant = next.variant;
  if (next.state) state = next.state;
  const url = new URL(location.href);
  url.searchParams.set("variant", variant);
  url.searchParams.set("state", state);
  history.replaceState(null, "", url);
  lastCtx?.nav.refresh();
  renderBar();
}

const isPicked = (): boolean => state.startsWith("picked") || state.startsWith("choice");
const folderName = (): string => (isPicked() ? PICKED_FOLDER : DEFAULT_FOLDER);
const providerName = (): string => (isPicked() ? PICKED_PROVIDER : "v telefonu");
const failing = (): boolean => state === "default-failed" || state === "picked-unavailable" || state === "picked-write-failed";

function button(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const b = h("button", { class: primary ? "button button--primary" : "button", type: "button" }, label);
  b.addEventListener("click", onClick);
  return b;
}
const pickFolder = (label = "Vybrat složku pro zálohy", primary = false): HTMLButtonElement =>
  button(label, () => set({ state: "choice" }), primary);
const rePick = (): HTMLButtonElement => button("Vybrat složku znovu", () => set({ state: "picked-ok" }), true);
const share = (): HTMLButtonElement => button("Sdílet zálohu", () => alert("(stub) share sheet"));
const restoreFile = (label = "Obnovit ze zálohy"): HTMLButtonElement =>
  button(label, () =>
    alert(
      state === "picked-unavailable"
        ? "Složka pro zálohy není dostupná, proto se nic nezměnilo. Vyberte složku znovu."
        : "(stub) výběr souboru → náhled → Obnovit",
    ),
  );

/** Warning text per failing state, shared by all variants (wording is part of the question). */
function warning(): { title: string; body: string; fix: HTMLButtonElement | null } | null {
  switch (state) {
    case "default-failed":
      return {
        title: `Zálohu se nedaří uložit (${FAILED_AT}).`,
        body: `Do složky ${DEFAULT_FOLDER} nejde zapisovat, nejspíš kvůli souborům z dřívější instalace. Vyberte složku pro zálohy (může to být i ${DEFAULT_FOLDER}). Data v aplikaci jsou uložená.`,
        fix: pickFolder("Vybrat složku pro zálohy", true),
      };
    case "picked-unavailable":
      return {
        title: "Složka pro zálohy není dostupná.",
        body: `Aplikace už nemá přístup ke složce ${PICKED_FOLDER} (${PICKED_PROVIDER}). Poslední záloha: ${LAST_OK}. Data v aplikaci jsou uložená.`,
        fix: rePick(),
      };
    case "picked-write-failed":
      return {
        title: `Poslední záloha se nepovedla (${FAILED_AT}).`,
        body: `Zkusí se znovu při další změně. Poslední záloha: ${LAST_OK}. Data v aplikaci jsou uložená.`,
        fix: null,
      };
    default:
      return null;
  }
}

function warningBox(): HTMLElement | null {
  const w = warning();
  if (!w) return null;
  return h(
    "div",
    { class: "backup__warning", role: "alert" },
    h("p", {}, h("strong", {}, w.title), " ", w.body),
    w.fix ? h("div", { class: "backup__actions" }, w.fix) : null,
  );
}

// ---- Choice panel after picking a folder that holds zaloha.json (decided in #97; same in all variants)

function summary(title: string, saved: string, sessions: string, period: string, newer: boolean): HTMLElement {
  return h(
    "div",
    { class: "proto-choice__side" },
    h("p", {}, h("strong", {}, title), newer ? h("span", { class: "proto-tag" }, "novější") : null),
    h("p", { class: "restore__meta" }, `Uloženo ${saved}`),
    h("dl", { class: "restore__summary" }, h("dt", {}, "Nabíjení"), h("dd", {}, sessions), h("dt", {}, "Období"), h("dd", {}, period)),
  );
}

function choicePanel(): HTMLElement {
  const firstRun = state === "choice-first-run";
  const backup = summary(`Záloha ve složce ${PICKED_FOLDER}`, "14. 12. 2026 09:12", "38 (doma 27, veřejně 11)", "3. 1. – 13. 12. 2026", firstRun);
  const current = summary("Data v aplikaci", "22. 12. 2026 18:31", "42 (doma 30, veřejně 12)", "3. 1. – 22. 12. 2026", true);
  return h(
    "div",
    { class: "restore__panel", role: "group", "aria-label": "Složka už obsahuje zálohu" },
    h("p", {}, h("strong", {}, `Ve složce ${PICKED_FOLDER} už je záloha.`)),
    firstRun ? backup : h("div", { class: "proto-choice" }, backup, current),
    h(
      "p",
      { class: "restore__warning" },
      firstRun
        ? "Obnovit: data se načtou ze zálohy a aplikace do této složky začne zálohovat."
        : "Obnovit: data v aplikaci se nahradí zálohou. Přepsat: záloha ve složce se nahradí daty z aplikace.",
    ),
    h(
      "div",
      { class: "restore__actions" },
      button(firstRun ? "Obnovit" : "Obnovit ze zálohy", () => set({ state: "picked-ok" }), true),
      firstRun ? null : button("Přepsat aktuálními daty", () => set({ state: "picked-ok" })),
      button("Zrušit", () => set({ state: "default-ok" })),
    ),
  );
}
const inChoice = (): boolean => state === "choice" || state === "choice-first-run";

// ---- Záloha card, variant A: today's card extended

function cardA(): HTMLElement {
  const status = warningBox() ?? h("p", {}, `Poslední záloha: ${LAST_OK}.`);
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Záloha"),
    status,
    h("p", {}, "Složka pro zálohy: ", h("strong", {}, folderName()), ` (${providerName()})`),
    h(
      "div",
      { class: "backup__actions" },
      state === "picked-unavailable" || state === "default-failed" ? null : pickFolder(isPicked() ? "Změnit složku" : "Vybrat složku pro zálohy", !isPicked()),
      share(),
      restoreFile(),
    ),
    inChoice() ? choicePanel() : null,
    h(
      "p",
      { class: "card__hint" },
      isPicked()
        ? "Po každé změně se data uloží do této složky. Nahrání na Disk zajišťuje aplikace Disk Google."
        : `Po každé změně se data uloží jen do tohoto telefonu (${DEFAULT_FOLDER}). Při ztrátě nebo výměně telefonu by se ztratila; vyberte složku na Disku Google nebo jinde mimo telefon. Vytvořte pro zálohy vlastní podsložku.`,
    ),
  );
}

// ---- Záloha card, variant B: two blocks, folder as a status row

function cardB(): HTMLElement {
  const ok = !failing();
  const row = h(
    "div",
    { class: `proto-row ${ok ? "" : "proto-row--bad"}` },
    h("span", { class: "proto-row__icon", "aria-hidden": "true" }, ok ? (isPicked() ? "☁" : "📱") : "⚠"),
    h(
      "div",
      { class: "proto-row__text" },
      h("strong", {}, folderName()),
      h("span", { class: "restore__meta" }, `${providerName()} · poslední záloha ${LAST_OK}`),
    ),
    ok && !inChoice() ? pickFolder("Změnit") : null,
  );
  const offPhoneCallout =
    state === "default-ok"
      ? h(
          "div",
          { class: "proto-callout" },
          h("p", {}, h("strong", {}, "Záloha je jen v tomto telefonu."), " Když telefon ztratíte nebo vyměníte, přijdete o data. Vyberte složku na Disku Google a zálohy se budou ukládat tam."),
          pickFolder("Zálohovat mimo telefon", true),
        )
      : null;
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Záloha"),
    h("h3", { class: "proto-sub" }, "Automaticky po každé změně"),
    row,
    warningBox(),
    offPhoneCallout,
    inChoice() ? choicePanel() : null,
    h("h3", { class: "proto-sub" }, "Ručně"),
    h("div", { class: "backup__actions" }, share(), restoreFile("Obnovit ze souboru")),
  );
}

// ---- Záloha card, variant C: compact overview; the nudge lives on Zápis

function cardC(): HTMLElement {
  const w = warning();
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Záloha"),
    h(
      "dl",
      { class: "restore__summary" },
      h("dt", {}, "Složka"),
      h("dd", {}, `${folderName()} (${providerName()})`),
      h("dt", {}, "Poslední"),
      h("dd", {}, LAST_OK),
      h("dt", {}, "Stav"),
      h("dd", { class: w ? "proto-bad" : "" }, w ? w.title : "V pořádku"),
    ),
    w ? h("p", { class: "card__hint" }, w.body) : null,
    h(
      "div",
      { class: "backup__actions" },
      w?.fix ?? pickFolder(isPicked() ? "Změnit složku" : "Vybrat složku pro zálohy"),
      share(),
      restoreFile(),
    ),
    inChoice() ? choicePanel() : null,
  );
}

/** Replaces `backupSection(ctx)` in Nastavení. */
export function protoBackupCard(ctx: ScreenContext): HTMLElement {
  lastCtx = ctx;
  return { A: cardA, B: cardB, C: cardC }[variant]();
}

// ---- Zápis: first-run card (always shown in the prototype) + variant C's nudge

function firstRunA(): HTMLElement {
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Máte zálohu?"),
    h(
      "p",
      {},
      `Pokud jste aplikaci už používali, vyberte složku se zálohami (např. na Disku Google nebo ${DEFAULT_FOLDER}). Data se z ní obnoví a zálohy se budou dál ukládat tam.`,
    ),
    h("div", { class: "restore__actions" }, pickFolder("Vybrat složku pro zálohy", true), restoreFile("Obnovit ze souboru")),
    state === "choice-first-run" ? choicePanel() : null,
  );
}

function firstRunB(): HTMLElement {
  const option = (title: string, sub: string, onClick: () => void): HTMLElement => {
    const b = h("button", { class: "proto-option", type: "button" }, h("strong", {}, title), h("span", { class: "restore__meta" }, sub));
    b.addEventListener("click", onClick);
    return b;
  };
  if (firstRunCollapsed) {
    return h(
      "section",
      { class: "card" },
      h("p", {}, "Tip: zálohy se zatím ukládají jen do telefonu. "),
      pickFolder("Zálohovat mimo telefon", true),
    );
  }
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Vítejte v Nabito"),
    h(
      "div",
      { class: "proto-options" },
      option("Mám zálohy ve složce", `Disk Google, ${DEFAULT_FOLDER}… Obnoví data a bude do ní dál zálohovat.`, () => set({ state: "choice-first-run" })),
      option("Mám soubor zálohy", "Např. z chatu nebo e-mailu (Sdílet zálohu).", () => alert("(stub) výběr souboru")),
      option("Začínám poprvé", "Složku pro zálohy můžete vybrat hned nebo později v Nastavení.", () => {
        firstRunCollapsed = true;
        lastCtx?.nav.refresh();
      }),
    ),
    state === "choice-first-run" ? choicePanel() : null,
  );
}

function firstRunC(): HTMLElement {
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Kam ukládat zálohy?"),
    h(
      "p",
      {},
      "Vyberte složku mimo telefon, třeba na Disku Google. Pokud v ní už záloha je, data se z ní obnoví.",
    ),
    h("div", { class: "restore__actions" }, pickFolder("Vybrat složku", true), restoreFile("Obnovit ze souboru"), button("Později", () => alert("(stub) karta zmizí, záloha jde do telefonu"))),
    state === "choice-first-run" ? choicePanel() : null,
  );
}

function nudgeC(): HTMLElement | null {
  if (nudgeDismissed) return null;
  const w = warning();
  if (w) {
    return h("section", { class: "card proto-nudge proto-nudge--bad" }, h("p", {}, h("strong", {}, w.title)), w.fix ? h("div", { class: "backup__actions" }, w.fix) : null);
  }
  if (state !== "default-ok") return null;
  return h(
    "section",
    { class: "card proto-nudge" },
    h("p", {}, h("strong", {}, "Zálohy jsou jen v telefonu."), " Při ztrátě telefonu přijdete o data."),
    h(
      "div",
      { class: "backup__actions" },
      pickFolder("Vybrat složku", true),
      button("Teď ne", () => {
        nudgeDismissed = true;
        lastCtx?.nav.refresh();
      }),
    ),
  );
}

/** Replaces `firstRunCard(ctx)` on Zápis. */
export function protoZapisCards(ctx: ScreenContext): HTMLElement {
  lastCtx = ctx;
  const label = h("p", { class: "proto-label" }, "PROTOTYP: karta prvního spuštění (v aplikaci jen bez Nabíjení)");
  const first = { A: firstRunA, B: firstRunB, C: firstRunC }[variant]();
  return h("div", {}, variant === "C" ? nudgeC() : null, label, first);
}

// ---- Floating switcher (dev only)

const bar = h("div", { class: "proto-bar" });
function renderBar(): void {
  const keys = Object.keys(VARIANTS) as Variant[];
  const step = (d: number): void => set({ variant: keys[(keys.indexOf(variant) + d + keys.length) % keys.length] });
  const prev = h("button", { type: "button" }, "‹");
  const next = h("button", { type: "button" }, "›");
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  const select = h("select", {});
  for (const [key, name] of Object.entries(STATES)) select.append(h("option", { value: key, selected: key === state }, name));
  select.addEventListener("change", () => set({ state: select.value as State }));
  bar.replaceChildren(prev, h("span", {}, `${variant} (${VARIANTS[variant]})`), next, select);
  (bar as HTMLElement & { step?: typeof step }).step = step;
}

export function mountPrototypeBar(): void {
  if (!import.meta.env.DEV) return;
  renderBar();
  document.body.append(bar);
  document.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    const step = (bar as HTMLElement & { step?: (d: number) => void }).step;
    if (event.key === "ArrowLeft") step?.(-1);
    if (event.key === "ArrowRight") step?.(1);
  });
}
