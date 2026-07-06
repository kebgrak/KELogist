import { db, weeksTable, eq } from "@workspace/db";

export interface WeekGuardResult {
  ok: boolean;
  status: number;
  error?: string;
}

/**
 * Ensures a week is still the active (current) week before allowing a mutation
 * that affects its historical data (inventory imports/resets, orders, purchasing
 * responses). Once a week is closed, it must remain an immutable historical
 * record — unaffected by the Sunday inventory reset, the manual reset button, or
 * new File 5 / File 1B imports for the following week.
 */
export async function assertWeekIsActive(weekId: number): Promise<WeekGuardResult> {
  const [week] = await db.select().from(weeksTable).where(eq(weeksTable.id, weekId));
  if (!week) {
    return { ok: false, status: 404, error: "Week not found" };
  }
  if (week.status !== "active") {
    return {
      ok: false,
      status: 403,
      error: "Тази седмица е архивирана и не може да бъде променяна.",
    };
  }
  return { ok: true, status: 200 };
}
