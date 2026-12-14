// Months whose Sessions were edited or deleted after their Payment, and
// settling them with "Vyrovnat" (docs/spec.md §5.2, spec cases 14 and 15).
import { describe, expect, it } from "vitest";
import {
  deleteSession,
  editSession,
  editSessionInput,
  listMonths,
  loadDocument,
  logSession,
  markPaid,
  monthDetail,
  monthStatusLabel,
  outstanding,
  sessionEditDraft,
  setPrice,
  settlePayment,
  type CommandContext,
  type CommandResult,
  type Doc,
  type SessionEditDraft,
} from "./index.ts";

/** Evening of 14 Dec 2026 in local time, so "today" is 2026-12-14 in any time zone. */
function testContext(now = new Date(2026, 11, 14, 21, 15)): CommandContext {
  return { now, newId: () => `id-${++idCounter}` };
}
let idCounter = 0;

function apply(result: CommandResult): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

/**
 * November 2026 with one Session of 20 → 80 % (51,74 kWh) at 10,92 Kč/kWh
 * = 565,0008 → 565 Kč, paid on 1 Dec.
 */
function paidNovember(): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  let doc = apply(setPrice(loaded.doc, { price: "10,92" }, testContext()));
  doc = apply(
    logSession(doc, { date: "2026-11-30", carId: doc.cars[0]!.id, note: "", inputs: { mode: "pct", p1: "20", p2: "80" } }, testContext()),
  );
  return apply(markPaid(doc, { month: "2026-11", date: "2026-12-01" }, testContext()));
}

function draftOf(doc: Doc): SessionEditDraft {
  return sessionEditDraft(doc, doc.sessions[0]!.id)!;
}

function edit(doc: Doc, change: Partial<SessionEditDraft>): Doc {
  return apply(editSession(doc, editSessionInput({ ...draftOf(doc), ...change }), testContext()));
}

describe("editing a paid month up (spec case 14)", () => {
  it("shows Doplatit 35 Kč and raises Outstanding by 35; Vyrovnat brings the difference to 0", () => {
    const paid = paidNovember();
    expect(outstanding(paid)).toBe(0);

    const edited = edit(paid, { mode: "kwh", kwh: "54,95" }); // 600,054 → 600 Kč

    const november = listMonths(edited)[0]!;
    expect(november.total).toBe(600);
    expect(monthStatusLabel(november.status)).toBe("Doplatit 35 Kč");
    expect(outstanding(edited)).toBe(35);

    const settled = apply(settlePayment(edited, { month: "2026-11", date: "2026-12-14" }, testContext()));

    expect(settled.payments).toEqual([{ month: "2026-11", date: "2026-12-14", amount: 600 }]);
    expect(monthDetail(settled, "2026-11").status).toEqual({ kind: "paid", payment: settled.payments[0] });
    expect(outstanding(settled)).toBe(0);
  });
});

describe("editing a paid month down (spec case 15)", () => {
  it("shows Přeplaceno and lowers Outstanding below zero", () => {
    const edited = edit(paidNovember(), { p2: "70" }); // 43,12 kWh × 10,92 = 470,87 → 471 Kč

    const november = listMonths(edited)[0]!;
    expect(monthStatusLabel(november.status)).toBe("Přeplaceno 94 Kč");
    expect(outstanding(edited)).toBe(-94);
  });
});

describe("Vyrovnat", () => {
  it.each([
    ["a month without a Payment", "2026-10", "2026-12-14", "Měsíc nemá platbu."],
    ["a month with nothing left to pay", "2026-11", "2026-12-14", "Měsíc nemá co doplatit."],
  ])("rejects %s", (_, month, date, error) => {
    expect(settlePayment(paidNovember(), { month, date }, testContext())).toEqual({ ok: false, error });
  });

  it("rejects an overpaid month: an overpayment needs no action", () => {
    const overpaid = edit(paidNovember(), { p2: "70" });

    expect(settlePayment(overpaid, { month: "2026-11", date: "2026-12-14" }, testContext())).toEqual({
      ok: false,
      error: "Měsíc nemá co doplatit.",
    });
  });

  it("rejects a future date", () => {
    const underpaid = edit(paidNovember(), { p2: "90" });

    expect(settlePayment(underpaid, { month: "2026-11", date: "2026-12-15" }, testContext())).toEqual({
      ok: false,
      error: "Datum nemůže být v budoucnosti.",
    });
  });
});

describe("deleting a Session", () => {
  it("removes it; a paid month left smaller is overpaid", () => {
    let doc = paidNovember();
    doc = apply(
      logSession(doc, { date: "2026-11-02", carId: doc.cars[0]!.id, note: "", inputs: { mode: "kwh", kwh: "10" } }, testContext()),
    );
    const extra = doc.sessions[1]!.id;
    expect(outstanding(doc)).toBe(109); // 674,2008 → 674 Kč, 565 paid

    const deleted = apply(deleteSession(doc, { id: extra }, testContext()));

    expect(deleted.sessions.map((session) => session.id)).toEqual([doc.sessions[0]!.id]);
    expect(outstanding(deleted)).toBe(0);
  });

  it("keeps the Payment of a month left without Sessions, which is then fully overpaid", () => {
    const paid = paidNovember();

    const deleted = apply(deleteSession(paid, { id: paid.sessions[0]!.id }, testContext()));

    expect(listMonths(deleted)).toEqual([
      { month: "2026-11", kwh: 0, total: 0, status: { kind: "overpaid", payment: paid.payments[0], amount: 565 } },
    ]);
    expect(outstanding(deleted)).toBe(-565);
  });

  it("rejects a Session that no longer exists", () => {
    expect(deleteSession(paidNovember(), { id: "gone" }, testContext())).toEqual({
      ok: false,
      error: "Nabíjení už neexistuje.",
    });
  });
});
