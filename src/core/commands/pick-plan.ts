import { rejected, type Command } from "../command.ts";
import { priceListName } from "../price-list-format.ts";
import { planPriceLists } from "../price-lists.ts";

/** The Plan tapped on the Operator's page. */
export type PickPlanInput = { operator: string; plan: string };

/**
 * Puts the user on one of the Operator's Plans. Only later Estimates use
 * it: logged Sessions keep their own snapshots.
 */
export const pickPlan: Command<PickPlanInput> = (doc, { operator, plan }) => {
  const { settings } = doc;
  if (planPriceLists(settings, operator, plan).length === 0) {
    return rejected(`Tarif ${priceListName({ operator, plan })} neznám.`);
  }
  return { ok: true, doc: { ...doc, settings: { ...settings, plans: { ...settings.plans, [operator]: plan } } } };
};
