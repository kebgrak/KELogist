import { getISOWeekNumber } from "./iso-week";

export type PurchasingResponseType = "quantity" | "in_clarification" | "cw_week";

export interface PurchasingResponseLike {
  responseType: PurchasingResponseType;
  quantity: number | null;
  cwWeek: number | null;
}

export interface SummaryRowLike {
  urgentOrder: number;
  futureOrder: number;
}

export interface RiskResult {
  urgentOK: boolean;
  futureOK: boolean;
  urgentDeficit: number;
  futureDeficit: number;
}

/**
 * Single source of truth for whether a material is "at risk" given its
 * summary shortage numbers and the Purchasing response (if any) for it.
 * Used by both the Dashboard UI and the at-risk Excel export so the two
 * never drift apart.
 *
 * `now` defaults to `new Date()`; callers in timezone-sensitive contexts
 * (the frontend) should pass an explicit app-timezone-adjusted date.
 */
export function computeMaterialRisk(
  row: SummaryRowLike,
  resp: PurchasingResponseLike | null,
  now: Date = new Date(),
): RiskResult {
  const urgentNeeded = Math.max(0, -row.urgentOrder);
  const futureNeeded = Math.max(0, -row.futureOrder);
  const totalNeeded = urgentNeeded + futureNeeded;

  if (!resp) {
    return {
      urgentOK: urgentNeeded === 0,
      futureOK: totalNeeded === 0,
      urgentDeficit: urgentNeeded,
      futureDeficit: futureNeeded,
    };
  }

  if (resp.responseType === "cw_week") {
    const currentWeek = getISOWeekNumber(now);
    const nextWeek = currentWeek + 1;
    const cw = resp.cwWeek ?? 0;
    if (cw === nextWeek) {
      return { urgentOK: false, futureOK: true, urgentDeficit: urgentNeeded, futureDeficit: 0 };
    }
    return { urgentOK: false, futureOK: false, urgentDeficit: urgentNeeded, futureDeficit: futureNeeded };
  }

  const qty = resp.responseType === "in_clarification" ? 0 : (resp.quantity ?? 0);
  const urgentOK = qty >= urgentNeeded;
  const futureOK = qty >= totalNeeded;

  return {
    urgentOK,
    futureOK,
    urgentDeficit: urgentOK ? 0 : urgentNeeded - qty,
    futureDeficit: futureOK ? 0 : futureNeeded,
  };
}
