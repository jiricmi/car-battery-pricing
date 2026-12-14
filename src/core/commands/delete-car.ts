import { rejected, type Command } from "../command.ts";

export type DeleteCarInput = { id: string };

/**
 * Deletes an unused Car. A Car referenced by any Session stays, and so
 * does the last remaining Car (logging always needs one). Run it on the
 * current document to learn up front whether "Smazat" is available.
 */
export const deleteCar: Command<DeleteCarInput> = (doc, input) => {
  if (!doc.cars.some((car) => car.id === input.id)) return rejected("Auto už neexistuje.");
  const uses = doc.sessions.filter((session) => session.carId === input.id).length;
  if (uses > 0) return rejected(`Nelze smazat: auto je použité u ${uses} nabíjení`);
  if (doc.cars.length === 1) return rejected("Nelze smazat poslední auto");
  return { ok: true, doc: { ...doc, cars: doc.cars.filter((car) => car.id !== input.id) } };
};
