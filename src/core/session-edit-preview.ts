// The live preview in the display of the Session editor (docs/spec.md
// §5.3): what the edited Session as typed comes to, or what is wrong.
import { checkCap, checkLoss, checkModeCapLoss } from "./battery-fields.ts";
import { editedPublicSession, minutesBar } from "./band-cards.ts";
import type { CommandContext } from "./context.ts";
import { editSession } from "./commands/edit-session.ts";
import type { Doc } from "./doc.ts";
import { homeValues, invalidInputs, isWrongDate, publicValues, type PreviewField, type SessionPreview } from "./log-preview.ts";
import { isBlank } from "./parse.ts";
import { checkPrice } from "./price-field.ts";
import { editSessionInput, type SessionEditDraft } from "./session-edit-draft.ts";

/** The preview of saving `draft`: Home by its own price, capacity and losses, an Estimate by its own terms. */
export function editPreview(doc: Doc, draft: SessionEditDraft, ctx: CommandContext): SessionPreview {
  // Whether it can be saved and why not is what `editSession` says.
  const dryRun = editSession(doc, editSessionInput(draft), ctx);
  return {
    problem: dryRun.ok ? null : dryRun.error,
    invalid: [...(isWrongDate(draft.date, ctx) ? (["date"] as const) : []), ...invalidInputs(draft), ...invalidSnapshot(draft)],
    minutes: minutesBar(doc, draft),
    ...(draft.kind === "public" ? publicValues(doc, draft, editedPublicSession(doc, draft)) : homeEditValues(draft)),
  };
}

/** By "Platilo při zápisu" as typed. */
function homeEditValues(draft: SessionEditDraft): ReturnType<typeof homeValues> {
  const checked = checkPrice(draft.price);
  const price = checked.ok ? checked.price : null;
  const capLoss = checkModeCapLoss(draft.mode, draft);
  if (capLoss.ok) return homeValues(draft, { price, cap: capLoss.cap, loss: capLoss.loss });
  return { ...homeValues(draft, { price: null, cap: 0, loss: 0 }), kwh: null };
}

/** The fields of "Platilo při zápisu" to show as invalid, never an empty one. */
function invalidSnapshot({ kind, mode, price, cap, loss }: SessionEditDraft): PreviewField[] {
  if (kind !== "home") return [];
  const wrong: PreviewField[] = [];
  if (!isBlank(price) && !checkPrice(price).ok) wrong.push("price");
  if (mode !== "pct") return wrong;
  if (!isBlank(cap) && !checkCap(cap).ok) wrong.push("cap");
  if (!isBlank(loss) && !checkLoss(loss).ok) wrong.push("loss");
  return wrong;
}
