// PROTOTYPE (throwaway, never merge): in-memory Sessions for the Měsíce
// Home / Public variants. Seeded from the real document (as Home) plus sample
// Sessions; nothing is written back.
import { currentMonth, sessionCost, type Doc } from "../../../core/index.ts";
import { formatSessionInputs } from "../../../core/month-format.ts";

export type Kind = "home" | "public";

export type ProtoSession = {
  id: string;
  kind: Kind;
  /** "YYYY-MM-DD". */
  date: string;
  kwh: number;
  /** Home: kWh × price (unrounded); Public: amount from the receipt (≥ 0). */
  cost: number;
  /** Home only: Price per kWh snapshot. */
  price: number | null;
  /** Home: "20 → 80 %", "1250,5 → 1268,9", "" for Odečet. */
  detail: string;
  note: string;
  sample: boolean;
  /** Home only: the inputs and the cap/loss snapshot, for the editor prototype. */
  home: HomeInputs | null;
};

export type HomeMode = "pct" | "kwh" | "meter";
export type HomeInputs = {
  mode: HomeMode;
  p1: number | null;
  p2: number | null;
  start: number | null;
  end: number | null;
  cap: number | null;
  loss: number | null;
};

/** The prototype's "Nastavení": current Price per kWh and the one Car. */
export type ProtoSettings = { price: number; carName: string; cap: number; loss: number };

export type Sum = { kwh: number; cost: number };
export type Sums = { home: Sum; public: Sum; total: Sum };

export type ProtoState = { sessions: ProtoSession[]; realCount: number; settings: ProtoSettings };

let state: ProtoState | null = null;

export function protoState(doc: Doc, now: Date): ProtoState {
  if (state) return state;
  const real: ProtoSession[] = doc.sessions.map((s) => ({
    id: s.id,
    kind: "home",
    date: s.date,
    kwh: s.kwh,
    cost: sessionCost(s),
    price: s.price,
    detail: formatSessionInputs(s),
    note: s.note,
    sample: false,
    home: {
      mode: s.mode,
      p1: s.mode === "pct" ? s.p1 : null,
      p2: s.mode === "pct" ? s.p2 : null,
      start: s.mode === "meter" ? s.start : null,
      end: s.mode === "meter" ? s.end : null,
      cap: s.mode === "pct" ? s.cap : null,
      loss: s.mode === "pct" ? s.loss : null,
    },
  }));
  const car = doc.cars[0];
  const settings: ProtoSettings = {
    price: doc.settings.price ?? 4.03,
    carName: car?.name ?? "Auto",
    cap: car?.cap ?? 77,
    loss: car?.loss ?? 10,
  };
  state = { sessions: [...real, ...samples(real, now)], realCount: real.length, settings };
  return state;
}

export function resetProto(): void {
  state = null;
  simulateNextMonth = false;
}

/** Panel knob: pretend today is the 1st of next month. */
export let simulateNextMonth = false;
export function setSimulateNextMonth(value: boolean): void {
  simulateNextMonth = value;
}

/** "Today" as the prototype sees it. */
export function protoNow(now: Date): Date {
  return simulateNextMonth ? new Date(now.getFullYear(), now.getMonth() + 1, 1) : now;
}

let seq = 0;
/** Sample Home Sessions: pct, 75 kWh / 10 %, logged at 3,95 Kč/kWh (Nastavení may differ). */
const home = (date: string, p1: number, p2: number, _kwh: number, note = ""): ProtoSession => {
  const kwh = Math.round(((p2 - p1) / 100) * 75 * 1.1 * 100) / 100;
  return {
    id: `s${seq++}`,
    kind: "home",
    date,
    kwh,
    cost: kwh * 3.95,
    price: 3.95,
    detail: `${p1} → ${p2} %`,
    note,
    sample: true,
    home: { mode: "pct", p1, p2, start: null, end: null, cap: 75, loss: 10 },
  };
};
const pub = (date: string, kwh: number, cost: number, note: string): ProtoSession => ({
  id: `s${seq++}`,
  kind: "public",
  date,
  kwh,
  cost,
  price: null,
  detail: "",
  note,
  sample: true,
  home: null,
});

/**
 * Sample months (Home sample only where the real document has none):
 * this month Home + Public (one free), -1 mixed, -2 Home only, -3 Public only.
 */
function samples(real: ProtoSession[], now: Date): ProtoSession[] {
  const m0 = currentMonth(now);
  const [m1, m2, m3] = [1, 2, 3].map((n) => shift(m0, -n)) as [string, string, string];
  const hasReal = (m: string): boolean => real.some((s) => s.date.startsWith(m));
  const out: ProtoSession[] = [
    pub(`${m0}-03`, 38.4, 364.8, "Ionity D1 (vzor)"),
    pub(`${m0}-05`, 12, 0, "Lidl zdarma (vzor)"),
    pub(`${m1}-14`, 52.1, 494.95, "PRE Brno (vzor)"),
    pub(`${m1}-22`, 21.35, 166.53, "ČEZ AC (vzor)"),
    pub(`${m3}-08`, 61.2, 581.4, "Dovolená, Tesla SuC (vzor)"),
    pub(`${m3}-11`, 44.75, 402.75, "Dovolená, Ionity (vzor)"),
  ];
  if (!hasReal(m0)) out.push(home(`${m0}-01`, 22, 80, 49.09), home(`${m0}-09`, 35, 90, 46.55, "po práci"));
  if (!hasReal(m1)) out.push(home(`${m1}-02`, 18, 85, 56.7), home(`${m1}-10`, 40, 80, 33.88), home(`${m1}-27`, 25, 95, 59.29));
  if (!hasReal(m2)) out.push(home(`${m2}-04`, 20, 80, 50.82), home(`${m2}-19`, 30, 100, 59.29));
  return out;
}

function shift(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Months with Sessions, newest first. */
export function months(s: ProtoState): string[] {
  return [...new Set(s.sessions.map((x) => x.date.slice(0, 7)))].sort().reverse();
}

export function sessionsIn(s: ProtoState, month: string, kind?: Kind): ProtoSession[] {
  return s.sessions
    .filter((x) => x.date.startsWith(month) && (!kind || x.kind === kind))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Exact sums (display with 2 dp). */
export function sums(list: readonly ProtoSession[]): Sums {
  const sum = (kind?: Kind): Sum =>
    list
      .filter((x) => !kind || x.kind === kind)
      .reduce((acc, x) => ({ kwh: acc.kwh + x.kwh, cost: acc.cost + x.cost }), { kwh: 0, cost: 0 });
  return { home: sum("home"), public: sum("public"), total: sum() };
}

export function monthSums(s: ProtoState, month: string): Sums {
  return sums(sessionsIn(s, month));
}

/** The last 12 months including the current one. */
export function last12Sums(s: ProtoState, now: Date): Sums {
  const from = shift(currentMonth(now), -11);
  return sums(s.sessions.filter((x) => x.date.slice(0, 7) >= from));
}

export { shift as shiftMonth };
