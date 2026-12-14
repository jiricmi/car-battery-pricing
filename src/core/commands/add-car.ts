import type { Command } from "../command.ts";
import { checkCarFields, type CarFieldsInput } from "../car-fields.ts";

export type AddCarInput = CarFieldsInput;

/** Adds a Car; it can be picked for new Sessions right away. */
export const addCar: Command<AddCarInput> = (doc, input, ctx) => {
  const fields = checkCarFields(doc, input);
  if (!fields.ok) return fields;
  return { ok: true, doc: { ...doc, cars: [...doc.cars, { id: ctx.newId(), ...fields.car }] } };
};
