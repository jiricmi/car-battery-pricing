// PROTOTYPE (throwaway, never merge): in-memory state for the Zápis
// Home / Public variants. Seeded from the real document, never written back.
import {
  calculateSession,
  currentMonth,
  formatCost,
  formatKwh,
  formatPricePerKwh,
  localDate,
  parseDecimal,
  round2,
  sessionCost,
  sessionsInMonth,
  type Doc,
  type SessionInputs,
  type SessionMode,
} from "../../../core/index.ts";

export type Kind = "home" | "public";

export type ProtoSession = { kind: Kind; date: string; kwh: number; cost: number; note: string; how: string };

export type ProtoDraft = {
  kind: Kind;
  mode: SessionMode;
  date: string;
  note: string;
  p1: string;
  p2: string;
  kwh: string;
  start: string;
  end: string;
  /** Public: kWh and amount from the receipt. */
  pubKwh: string;
  pubAmount: string;
};

export type ProtoState = {
  priceSet: boolean;
  price: number;
  car: { name: string; cap: number; loss: number };
  /** Remember the last used kind after logging (else always back to Home). */
  rememberKind: boolean;
  sessions: ProtoSession[];
  draft: ProtoDraft;
  /** Variant C: kind chosen, form open. */
  chosen: boolean;
};

let state: ProtoState | null = null;

export function protoState(doc: Doc, now: Date): ProtoState {
  if (state) return state;
  const month = currentMonth(now);
  const car = doc.cars[0];
  const home: ProtoSession[] = sessionsInMonth(doc, month).map((s) => ({
    kind: "home",
    date: s.date,
    kwh: s.kwh,
    cost: sessionCost(s),
    note: s.note,
    how: "ze skutečných dat",
  }));
  state = {
    priceSet: doc.settings.price !== null,
    price: doc.settings.price ?? 4.03,
    car: car ? { name: car.name, cap: car.cap, loss: car.loss } : { name: "Moje auto", cap: 77, loss: 10 },
    rememberKind: true,
    sessions: [
      ...home,
      { kind: "public", date: `${month}-03`, kwh: 38.4, cost: 364.8, note: "Ionity D1 (vzor)", how: "vzorek" },
      { kind: "public", date: `${month}-05`, kwh: 12, cost: 0, note: "Lidl zdarma (vzor)", how: "vzorek" },
    ],
    draft: emptyDraft("home", "pct", now),
    chosen: false,
  };
  return state;
}

export function resetProto(): void {
  state = null;
}

function emptyDraft(kind: Kind, mode: SessionMode, now: Date): ProtoDraft {
  return { kind, mode, date: localDate(now), note: "", p1: "", p2: "", kwh: "", start: "", end: "", pubKwh: "", pubAmount: "" };
}

export type Preview = { canLog: boolean; text: string; error: string; kwh: number; cost: number; blockedByPrice: boolean };

function homeInputs(d: ProtoDraft): SessionInputs {
  if (d.mode === "pct") return { mode: "pct", p1: d.p1, p2: d.p2 };
  if (d.mode === "kwh") return { mode: "kwh", kwh: d.kwh };
  return { mode: "meter", start: d.start, end: d.end };
}

function untouched(d: ProtoDraft): boolean {
  if (d.kind === "public") return d.pubKwh.trim() === "" && d.pubAmount.trim() === "";
  return Object.entries(homeInputs(d)).every(([k, v]) => k === "mode" || v.trim() === "");
}

export function preview(s: ProtoState): Preview {
  const d = s.draft;
  const none = { canLog: false, text: "", error: "", kwh: 0, cost: 0, blockedByPrice: false };
  if (d.kind === "home") {
    const calc = calculateSession(homeInputs(d), { price: s.priceSet ? s.price : null, cap: s.car.cap, loss: s.car.loss });
    if (calc.ok) {
      return {
        ...none,
        canLog: true,
        kwh: calc.kwh,
        cost: calc.cost,
        text: `${formatKwh(calc.kwh)} × ${formatPricePerKwh(calc.price)} = ${formatCost(calc.cost)}`,
      };
    }
    if (calc.kwh !== undefined) return { ...none, text: formatKwh(calc.kwh), blockedByPrice: true };
    return { ...none, error: untouched(d) ? "" : calc.error, blockedByPrice: !s.priceSet };
  }
  // Public: kWh > 0, amount ≥ 0 (free charging).
  if (untouched(d)) return none;
  const kwhRaw = parseDecimal(d.pubKwh);
  const amount = parseDecimal(d.pubAmount);
  if (d.pubKwh.trim() === "") return { ...none, error: "Zadejte množství v kWh z účtenky." };
  if (kwhRaw === null) return { ...none, error: "Množství musí být číslo, např. 40,5." };
  const kwh = round2(kwhRaw);
  if (kwh <= 0) return { ...none, error: "Množství musí být větší než 0 kWh." };
  if (d.pubAmount.trim() === "") return { ...none, text: formatKwh(kwh), error: "Zadejte částku z účtenky (0 = zdarma)." };
  if (amount === null) return { ...none, text: formatKwh(kwh), error: "Částka musí být číslo, např. 380 nebo 0." };
  if (amount < 0) return { ...none, text: formatKwh(kwh), error: "Částka nemůže být záporná." };
  const text =
    amount === 0
      ? `${formatKwh(kwh)} · zdarma`
      : `${formatKwh(kwh)} · ${formatCost(amount)} · ${formatPricePerKwh(amount / kwh)}`;
  return { ...none, canLog: true, kwh, cost: amount, text };
}

const MODE_HOW: Record<SessionMode, string> = { pct: "procenta", kwh: "odečet", meter: "elektroměr" };

/** Logs the draft in memory; returns the logged Session. */
export function logDraft(s: ProtoState, now: Date): ProtoSession | null {
  const p = preview(s);
  if (!p.canLog) return null;
  const d = s.draft;
  const logged: ProtoSession = {
    kind: d.kind,
    date: d.date,
    kwh: p.kwh,
    cost: p.cost,
    note: d.note,
    how: d.kind === "home" ? MODE_HOW[d.mode] : "účtenka",
  };
  s.sessions.push(logged);
  s.draft = emptyDraft(s.rememberKind ? d.kind : "home", d.mode, now);
  s.chosen = false;
  return logged;
}

export type MonthSums = { home: Sum; public: Sum; total: Sum };
type Sum = { kwh: number; cost: number };

/** Exact sums of the current month, displayed with 2 dp. */
export function monthSums(s: ProtoState, now: Date): MonthSums {
  const month = currentMonth(now);
  const sum = (kind?: Kind): Sum =>
    s.sessions
      .filter((x) => x.date.startsWith(month) && (!kind || x.kind === kind))
      .reduce((acc, x) => ({ kwh: acc.kwh + x.kwh, cost: acc.cost + x.cost }), { kwh: 0, cost: 0 });
  return { home: sum("home"), public: sum("public"), total: sum() };
}

export function sumText(sum: Sum): string {
  return `${formatKwh(sum.kwh)} · ${formatCost(sum.cost)}`;
}
