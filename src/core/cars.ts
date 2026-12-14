// Queries about the Cars of a document (docs/spec.md §5.4).
import type { Doc } from "./doc.ts";
import { round2 } from "./money.ts";

/** The name of the Car with `carId`, "" if it no longer exists. */
export function carName(doc: Doc, carId: string): string {
  return doc.cars.find((car) => car.id === carId)?.name ?? "";
}

export type CarUsage = {
  /** Number of Sessions logged with the Car. */
  sessions: number;
  /** Their total kWh, 2 dp. */
  kwh: number;
};

/** How much a Car has been used: its Sessions and their kWh. */
export function carUsage(doc: Doc, carId: string): CarUsage {
  const sessions = doc.sessions.filter((session) => session.carId === carId);
  return { sessions: sessions.length, kwh: round2(sessions.reduce((sum, session) => sum + session.kwh, 0)) };
}
