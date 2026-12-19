// The inputs of the Session modes and of a Public Session in the Zápis form
// and the Session editor. The kinds, modes and their labels come from the
// core (`SESSION_KINDS`, `SESSION_MODES`).
import type { SessionMode } from "../core/index.ts";

/** The text fields of the modes' inputs. */
export type ModeField = "p1" | "p2" | "kwh" | "start" | "end";

/** The text fields of a Public Session. */
export type PublicField = "publicKwh" | "amount";

type FieldSpec<Field> = { field: Field; label: string; placeholder: string; hint?: string };

/** The inputs of each mode: field, label, placeholder. */
export const MODE_FIELDS: Record<SessionMode, readonly FieldSpec<ModeField>[]> = {
  pct: [
    { field: "p1", label: "Baterie před nabitím (%)", placeholder: "např. 20" },
    { field: "p2", label: "Baterie po nabití (%)", placeholder: "např. 80" },
  ],
  kwh: [{ field: "kwh", label: "Odečteno (kWh)", placeholder: "např. 12,5" }],
  meter: [
    { field: "start", label: "Elektroměr od (kWh)", placeholder: "např. 1250,5" },
    { field: "end", label: "Elektroměr do (kWh)", placeholder: "např. 1268,9" },
  ],
};

/** The inputs of a Public Session, from the receipt. */
export const PUBLIC_FIELDS: readonly FieldSpec<PublicField>[] = [
  { field: "publicKwh", label: "Nabito (kWh)", placeholder: "např. 38,4" },
  { field: "amount", label: "Zaplaceno (Kč)", placeholder: "např. 364,8", hint: "0 = zdarma" },
];
