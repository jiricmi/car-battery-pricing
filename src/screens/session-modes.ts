// The Session modes as shown in the Zápis form and the Session editor.
import type { SessionMode } from "../core/index.ts";

export const MODES: readonly { mode: SessionMode; label: string }[] = [
  { mode: "pct", label: "Procenta baterie" },
  { mode: "kwh", label: "Odečet" },
  { mode: "meter", label: "Elektroměr od–do" },
];

/** The text fields of the modes' inputs. */
export type ModeField = "p1" | "p2" | "kwh" | "start" | "end";

/** The inputs of each mode: field, label, placeholder. */
export const MODE_FIELDS: Record<SessionMode, readonly { field: ModeField; label: string; placeholder: string }[]> = {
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
