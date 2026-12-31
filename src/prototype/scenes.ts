// PROTOTYPE (#149), throwaway. Every screen and state to judge, one step of the pink strip each.
import { F, F0, loadRow, ROWS, S, S0 } from "./model.ts";

type Scene = { name: string; s?: Partial<typeof S>; f?: Partial<typeof F>; row?: number };
const pub = { kind: "public" } as const;
const months = { tab: "mesice" } as const;
const settings = { tab: "nastaveni" } as const;
export const SCENES: Record<string, Scene> = {
  "zapis-doma": { name: "Zápis: Doma" },
  "zapis-verejne": { name: "Zápis: Veřejně", s: pub },
  "zapis-chyba": { name: "Zápis: chyba v poli", f: { p1: "80", p2: "20" } },
  prvni: { name: "První spuštění", s: { first: true, empty: true }, f: { p1: "", p2: "" } },
  "doklad-cte": { name: "Doklad: čte se", s: { ...pub, receipt: "reading" }, f: { place: "", operator: "", power: "", pkwh: "", duration: "" } },
  doklad: { name: "Doklad: přečtený", s: { ...pub, receipt: "filled" }, f: { amount: "400", duration: "" } },
  "doklad-chyba": { name: "Doklad: nepřečtený", s: { ...pub, receipt: "error" }, f: { place: "", operator: "", power: "", pkwh: "", duration: "" } },
  mesice: { name: "Měsíce", s: months },
  "mesice-prazdne": { name: "Měsíce: prázdné", s: { ...months, empty: true } },
  detail: { name: "Detail měsíce", s: { ...months, page: "detail" } },
  "editor-doma": { name: "Editor: Doma", row: 2, f: { p2: "90" } },
  "editor-verejne": { name: "Editor: Veřejně", row: 1 },
  "editor-odhad": { name: "Editor: Odhad", row: 3 },
  "editor-chyba": { name: "Editor: chyba v poli", row: 2, f: { eCap: "770" } },
  "editor-smazat": { name: "Editor: Opravdu smazat?", row: 5, s: { armed: true } },
  nastaveni: { name: "Nastavení", s: settings },
  "nastaveni-telefon": { name: "Nastavení: záloha jen v telefonu", s: { ...settings, backup: "phone" } },
  "nastaveni-chyba": { name: "Nastavení: chyba v poli", s: settings, f: { loss: "120" } },
  "zaloha-slozka": { name: "Záloha: složka nedostupná", s: { ...settings, backup: "unavailable" } },
  "zaloha-chyba": { name: "Záloha: nepovedla se", s: { ...settings, backup: "failed" } },
  obnova: { name: "Obnova: náhled", s: { ...settings, restore: "preview" } },
  "obnova-chyba": { name: "Obnova: odmítnutý soubor", s: { ...settings, restore: "rejected" } },
  cenik: { name: "Ceník PRE", s: { ...settings, page: "operator", op: "PRE" } },
  "cenik-cez": { name: "Ceník ČEZ (dvě verze)", s: { ...settings, page: "operator", op: "ČEZ" } },
  "cenik-upravit": { name: "Ceník: Upravit", s: { ...settings, page: "prices", op: "PRE" } },
  necitelna: { name: "Nečitelná data", s: { broken: true, empty: true } },
  toast: { name: "Toast", s: { toast: "ok" } },
  "toast-chyba": { name: "Toast: chyba", s: { toast: "error" } },
};
export const KEYS = Object.keys(SCENES);
export function applyScene(key: string): void {
  const { s = {}, f = {}, row } = SCENES[key]!;
  const { scheme, green, pub: second } = S;
  Object.assign(S, S0, { scheme, green, pub: second });
  Object.assign(F, F0);
  if (row !== undefined) loadRow(ROWS[row]!);
  Object.assign(S, s);
  Object.assign(F, f);
}
