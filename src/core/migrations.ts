import { CURRENT_SCHEMA_VERSION } from "./doc.ts";
import { isRecord } from "./validate.ts";

/** A parsed but not yet validated document. */
export type RawDoc = Record<string, unknown>;

/**
 * Migration steps: `MIGRATIONS[n]` turns a version `n` document into a
 * version `n + 1` one (and sets `schemaVersion` to `n + 1`). A step never
 * throws: it leaves malformed data for validation to reject. When bumping
 * `CURRENT_SCHEMA_VERSION`, add the step for the previous version here;
 * never edit or remove an existing step.
 */
const MIGRATIONS: Record<number, (doc: RawDoc) => RawDoc> = {
  1: v1ToV2,
  2: v2ToV3,
  3: v3ToV4,
};

/**
 * v1 → v2 (ADR 0004): the Car of the most recently created Session (else
 * the first Car) becomes the Battery, keeping only its capacity and
 * losses. Every Session becomes a Home Session without `carId`; nothing is
 * recalculated. Other Cars and all Payments are dropped.
 */
function v1ToV2(doc: RawDoc): RawDoc {
  const { cars, payments: _payments, ...rest } = doc;
  const sessions = Array.isArray(doc.sessions)
    ? doc.sessions.map((session) => {
        if (!isRecord(session)) return session;
        const { carId: _carId, ...fields } = session;
        return { ...fields, kind: "home" };
      })
    : doc.sessions;
  const car = batteryCar(cars, doc.sessions);
  const battery = car && { cap: car.cap, loss: car.loss };
  const settings = isRecord(doc.settings) ? { ...doc.settings, battery } : doc.settings;
  return { ...rest, schemaVersion: 2, settings, sessions };
}

/**
 * v2 → v3 (docs/spec.md §6): every Public Session gets an empty Place and
 * Operator and no Rated power; Home Sessions and everything else stay.
 */
function v2ToV3(doc: RawDoc): RawDoc {
  const sessions = Array.isArray(doc.sessions)
    ? doc.sessions.map((session) =>
        isRecord(session) && session.kind === "public" ? { ...session, place: "", operator: "", power: null } : session,
      )
    : doc.sessions;
  return { ...doc, schemaVersion: 3, sessions };
}

/**
 * v3 → v4 (docs/spec.md §6): every Public Session gets no Duration, no Idle
 * amount and an entered amount (no Estimate); settings get no Plans and no
 * Price lists. Costs and everything else stay.
 */
function v3ToV4(doc: RawDoc): RawDoc {
  const sessions = Array.isArray(doc.sessions)
    ? doc.sessions.map((session) =>
        isRecord(session) && session.kind === "public"
          ? { ...session, duration: null, idle: null, pricing: null, estimate: false }
          : session,
      )
    : doc.sessions;
  const settings = isRecord(doc.settings) ? { ...doc.settings, plans: {}, priceLists: [] } : doc.settings;
  return { ...doc, schemaVersion: 4, settings, sessions };
}

/** The v1 Car to keep: the one of the last created Session, else the first. */
function batteryCar(cars: unknown, sessions: unknown): Record<string, unknown> | undefined {
  if (!Array.isArray(cars)) return undefined;
  let last: Record<string, unknown> | undefined;
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!isRecord(session) || typeof session.created !== "string") continue;
    // ISO timestamps in UTC compare in time order as strings.
    if (!last || session.created > (last.created as string)) last = session;
  }
  const used = last && cars.find((car) => isRecord(car) && car.id === last.carId);
  const car: unknown = used ?? cars[0];
  return isRecord(car) ? car : undefined;
}

export type MigrationResult =
  | { ok: true; doc: RawDoc }
  | { ok: false; reason: "newer-version" | "invalid-data" };

/** Runs the chain from the document's `schemaVersion` up to the current one. */
export function migrateToCurrent(doc: RawDoc): MigrationResult {
  let version = doc.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return { ok: false, reason: "invalid-data" };
  }
  if (version > CURRENT_SCHEMA_VERSION) return { ok: false, reason: "newer-version" };

  let current = doc;
  while (version < CURRENT_SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, reason: "invalid-data" };
    current = step(current);
    version += 1;
  }
  return { ok: true, doc: current };
}
