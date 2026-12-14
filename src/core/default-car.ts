import type { Doc } from "./doc.ts";

/**
 * The Car of the most recently logged Session (by `created`): the
 * "naposledy použité" Car. `null` while nothing is logged.
 */
export function lastUsedCarId(doc: Doc): string | null {
  let last = doc.sessions[0];
  for (const session of doc.sessions) {
    // ISO timestamps in UTC compare in time order as strings.
    if (last && session.created > last.created) last = session;
  }
  const lastCar = last && doc.cars.find((car) => car.id === last.carId);
  return lastCar?.id ?? null;
}

/**
 * The Car to preselect when logging: the last used Car, otherwise the
 * first Car.
 */
export function defaultCarId(doc: Doc): string {
  // A document always has at least one Car (validated on load).
  return lastUsedCarId(doc) ?? doc.cars[0]!.id;
}
