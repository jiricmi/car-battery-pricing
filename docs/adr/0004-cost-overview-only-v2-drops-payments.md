# Cost overview only: v1 → v2 drops Payments and extra Cars

The app stops tracking settlements and only shows charging costs, split into Home and Public Sessions. Who pays whom (employer → user, user → house owner) happens outside the app. So the v1 → v2 migration (schema version 2) **drops data**: all Payments, and every Car except one. The surviving Car is the Car of the most recently created Session, or the first Car when there are no Sessions. Only its capacity and losses survive, as the Battery (no id, no name). All Sessions become Home Sessions and lose `carId`. Nothing is recalculated: pct Sessions carry their own capacity/losses snapshot. Details: map [#49](https://github.com/jiricmi/car-battery-pricing/issues/49), ticket [#54](https://github.com/jiricmi/car-battery-pricing/issues/54).

## Considered Options

- **Keep Payments read-only** (stored, shown in old months, no new ones): rejected. It keeps a concept the app no longer supports alive in the schema, the UI and the Statement for no ongoing value.
- **Keep all Cars, hide the picker**: rejected. Only one Battery is supported now, and its capacity/losses only matter for new pct Sessions.

## Consequences

- No warning, neither on the first v2 launch nor in the restore preview. Monthly Backups (`zaloha-YYYY-MM.json`) are never pruned, so v1 data from past months stays on disk as v1 files. Restoring one migrates it again and drops the same data.
- Don't "fix" the migration by bringing Payments back. Settlement tracking would be a new effort with its own schema version.
