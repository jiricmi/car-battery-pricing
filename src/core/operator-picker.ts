// The Provozovatel picker (docs/spec.md §5.1): which chips show collapsed,
// how many hide behind "Další… (N)", and when the list must show expanded.
import { sameByMatching } from "./matching.ts";
import type { OperatorGroups, OperatorOption } from "./operators.ts";
import type { PublicDetailsDraft } from "./public-details.ts";

/** How many Česko chips show while collapsed. */
const SHOWN_COLLAPSED = 6;

export type OperatorPicker = OperatorGroups & {
  /** The first Česko chips, shown always. */
  collapsed: OperatorOption[];
  /** The rest of Česko, shown expanded. */
  rest: OperatorOption[];
  /** N of "Další… (N)": the rest of Česko, Vlastní, Zahraničí and "＋ Jiný…". */
  hiddenCount: number;
  /** The picked Operator isn't among the collapsed chips, so the list must show expanded. */
  expanded: boolean;
};

export function operatorPicker(groups: OperatorGroups, details: PublicDetailsDraft): OperatorPicker {
  const collapsed = groups.czech.slice(0, SHOWN_COLLAPSED);
  const rest = groups.czech.slice(SHOWN_COLLAPSED);
  const pickedHidden =
    details.operatorOther ||
    (details.operator.trim() !== "" && !collapsed.some((option) => isPickedOperator(option, details)));
  return {
    ...groups,
    collapsed,
    rest,
    hiddenCount: rest.length + groups.custom.length + groups.abroad.length + 1,
    expanded: pickedHidden,
  };
}

/** The chip shows picked: its name is the Operator by Matching (a stored older spelling too), and "＋ Jiný…" isn't picked. */
export function isPickedOperator(option: OperatorOption, details: PublicDetailsDraft): boolean {
  return !details.operatorOther && details.operator.trim() !== "" && sameByMatching(option.name, details.operator);
}
