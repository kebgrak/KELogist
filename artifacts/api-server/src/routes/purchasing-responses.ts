import { Router, type IRouter } from "express";
import { db, purchasingResponsesTable, weeksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../middlewares/auth";
import { assertWeekIsActive } from "../lib/week-guard";

const router: IRouter = Router();

router.get("/purchasing-responses", requireAuth, async (req, res): Promise<void> => {
  const { weekId } = req.query as { weekId?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }

  const rows = await db
    .select()
    .from(purchasingResponsesTable)
    .where(eq(purchasingResponsesTable.weekId, parseInt(weekId, 10)));

  res.json(rows.map(r => ({
    id: String(r.id),
    weekId: String(r.weekId),
    materialId: String(r.materialId),
    responseType: r.responseType,
    quantity: r.quantity != null ? parseFloat(r.quantity) : null,
    cwWeek: r.cwWeek,
  })));
});

router.post("/purchasing-responses", requireAuth, requireRole("admin", "purchasing"), async (req, res): Promise<void> => {
  const { weekId, materialId, responseType, quantity, cwWeek } = req.body as {
    weekId?: string;
    materialId?: string;
    responseType?: string;
    quantity?: number | null;
    cwWeek?: number | null;
  };

  if (!weekId || !materialId || !responseType) {
    res.status(400).json({ error: "weekId, materialId, and responseType are required" });
    return;
  }

  const wId = parseInt(weekId, 10);
  const mId = parseInt(materialId, 10);
  if (isNaN(wId) || isNaN(mId)) { res.status(400).json({ error: "Invalid weekId or materialId" }); return; }

  const guard = await assertWeekIsActive(wId);
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  const [upserted] = await db
    .insert(purchasingResponsesTable)
    .values({
      weekId: wId,
      materialId: mId,
      responseType,
      quantity: quantity != null ? String(quantity) : null,
      cwWeek: cwWeek ?? null,
    })
    .onConflictDoUpdate({
      target: [purchasingResponsesTable.weekId, purchasingResponsesTable.materialId],
      set: {
        responseType,
        quantity: quantity != null ? String(quantity) : null,
        cwWeek: cwWeek ?? null,
        updatedAt: new Date(),
      },
    })
    .returning();

  res.json({
    id: String(upserted.id),
    weekId: String(upserted.weekId),
    materialId: String(upserted.materialId),
    responseType: upserted.responseType,
    quantity: upserted.quantity != null ? parseFloat(upserted.quantity) : null,
    cwWeek: upserted.cwWeek,
  });
});

router.delete("/purchasing-responses/:weekId/:materialId", requireAuth, requireRole("admin", "purchasing"), async (req, res): Promise<void> => {
  const wId = parseInt(String(req.params.weekId), 10);
  const mId = parseInt(String(req.params.materialId), 10);
  if (isNaN(wId) || isNaN(mId)) { res.status(400).json({ error: "Invalid weekId or materialId" }); return; }

  const guard = await assertWeekIsActive(wId);
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  await db
    .delete(purchasingResponsesTable)
    .where(and(eq(purchasingResponsesTable.weekId, wId), eq(purchasingResponsesTable.materialId, mId)));

  res.status(204).end();
});

export default router;
