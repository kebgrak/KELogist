import { Router, type IRouter } from "express";
import { db, weeksTable } from "@workspace/db";
import { eq, desc, ne } from "drizzle-orm";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/weeks", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db.select().from(weeksTable).orderBy(desc(weeksTable.startDate));
  res.json(rows.map((w) => ({ ...w, id: String(w.id) })));
});

router.post("/weeks", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const { label, startDate } = req.body as { label: string; startDate: string };
  if (!label || !startDate) { res.status(400).json({ error: "label and startDate are required" }); return; }

  const [week] = await db
    .insert(weeksTable)
    .values({ label, startDate: new Date(startDate), status: "active", inventoryImported: false, ordersImported: false })
    .returning();

  await db.update(weeksTable).set({ status: "closed" }).where(ne(weeksTable.id, week.id));

  res.status(201).json({ ...week, id: String(week.id) });
});

router.get("/weeks/current", requireAuth, async (_req, res): Promise<void> => {
  const [week] = await db
    .select()
    .from(weeksTable)
    .where(eq(weeksTable.status, "active"))
    .orderBy(desc(weeksTable.startDate))
    .limit(1);

  if (!week) { res.status(404).json({ error: "No active week found" }); return; }
  res.json({ ...week, id: String(week.id) });
});

router.get("/weeks/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [week] = await db.select().from(weeksTable).where(eq(weeksTable.id, id));
  if (!week) { res.status(404).json({ error: "Week not found" }); return; }
  res.json({ ...week, id: String(week.id) });
});

export default router;
