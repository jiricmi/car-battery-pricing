import { rejected, type Command } from "../command.ts";
import { checkCarFields, type CarFieldsInput } from "../car-fields.ts";

export type EditCarInput = CarFieldsInput & { id: string };

/**
 * Changes a Car's name, capacity and losses. Only new Sessions use them:
 * logged Sessions keep their own cap/loss snapshot.
 */
export const editCar: Command<EditCarInput> = (doc, input) => {
  if (!doc.cars.some((car) => car.id === input.id)) return rejected("Auto už neexistuje.");
  const fields = checkCarFields(doc, input, input.id);
  if (!fields.ok) return fields;
  return {
    ok: true,
    doc: { ...doc, cars: doc.cars.map((car) => (car.id === input.id ? { id: car.id, ...fields.car } : car)) },
  };
};
