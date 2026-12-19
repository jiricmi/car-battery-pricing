// A month's sums split by kind: Home, Public and both together
// (docs/spec.md §4, §5.2, §7).
import type { Doc, Session } from "./doc.ts";
import { round2 } from "./money.ts";
import { sessionsInMonth } from "./months.ts";
import { sessionCost } from "./session-calc.ts";

/** The kWh and cost of some Sessions. */
export type KindSum = {
  /** 2 dp. */
  kwh: number;
  /** Exact sum of the Session costs, unrounded (display with 2 dp). */
  cost: number;
};

/** A month's sums: total kWh and Month total, and the same per kind. */
export type MonthSums = {
  /** 2 dp. */
  kwh: number;
  /** Month total, unrounded (display with 2 dp). */
  total: number;
  home: KindSum;
  public: KindSum;
};

/** The sums of `month` ("YYYY-MM"); a kind without Sessions sums to 0. */
export function monthSums(doc: Doc, month: string): MonthSums {
  const sessions = sessionsInMonth(doc, month);
  const all = sum(sessions);
  return {
    kwh: all.kwh,
    total: all.cost,
    home: sum(sessions.filter((session) => session.kind === "home")),
    public: sum(sessions.filter((session) => session.kind === "public")),
  };
}

/** kWh rounded to 2 dp; cost the exact sum, never rounded before summing. */
function sum(sessions: Session[]): KindSum {
  return {
    kwh: round2(sessions.reduce((total, session) => total + session.kwh, 0)),
    cost: sessions.reduce((total, session) => total + sessionCost(session), 0),
  };
}
