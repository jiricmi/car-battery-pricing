// Czech display of months, days and month statuses (docs/spec.md §2, §5.2).
import { formatCzk } from "./format.ts";
import type { MonthStatus } from "./month-overview.ts";

/** The status shown in the month list: "Nezaplaceno", "Doplatit 35 Kč", ... */
export function monthStatusLabel(status: MonthStatus): string {
  switch (status.kind) {
    case "unpaid":
      return "Nezaplaceno";
    case "paid":
      return "Zaplaceno";
    case "underpaid":
      return `Doplatit ${formatCzk(status.amount)}`;
    case "overpaid":
      return `Přeplaceno ${formatCzk(status.amount)}`;
  }
}
