import type { Doc } from "./doc.ts";

/**
 * The Car to preselect when logging: the Car of the most recently logged
 * Session (by `created`), otherwise the first Car.
 */
export function defaultCarId(doc: Doc): string {
  let last = doc.sessions[0];
  for (const session of doc.sessions) {
    // ISO timestamps in UTC compare in time order as strings.
    if (last && session.created > last.created) last = session;
  }
  const lastCar = last && doc.cars.find((car) => car.id === last.carId);
  // A document always has at least one Car (validated on load).
  return (lastCar ?? doc.cars[0]!).id;
}
