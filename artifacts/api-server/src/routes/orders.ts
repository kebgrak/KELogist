import { Router, type IRouter } from "express";
import { db, ordersTable, productsTable, weeksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../middlewares/auth";
import { upload } from "../lib/upload";
import { readXlsxBuffer } from "../lib/excel";
import { assertWeekIsActive } from "../lib/week-guard";

const router: IRouter = Router();

router.get("/orders", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const { weekId, type } = req.query as { weekId?: string; type?: string };

  const rows = await db
    .select({
      id: ordersTable.id,
      weekId: ordersTable.weekId,
      productId: ordersTable.productId,
      quantity: ordersTable.quantity,
      type: ordersTable.type,
      notes: ordersTable.notes,
      createdAt: ordersTable.createdAt,
      productCode: productsTable.code,
      productName: productsTable.name,
    })
    .from(ordersTable)
    .innerJoin(productsTable, eq(productsTable.id, ordersTable.productId))
    .where(
      weekId && type
        ? and(eq(ordersTable.weekId, parseInt(weekId, 10)), eq(ordersTable.type, type))
        : weekId
        ? eq(ordersTable.weekId, parseInt(weekId, 10))
        : type
        ? eq(ordersTable.type, type)
        : undefined
    )
    .orderBy(ordersTable.createdAt);

  res.json(rows.map((o) => ({ ...o, id: String(o.id), weekId: String(o.weekId), productId: String(o.productId), quantity: parseFloat(o.quantity) })));
});

router.post("/orders", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const { weekId, productId, quantity, type, notes } = req.body as {
    weekId: string; productId: string; quantity: number; type: string; notes?: string;
  };

  if (!weekId || !productId || quantity == null || !type) {
    res.status(400).json({ error: "weekId, productId, quantity, type are required" });
    return;
  }

  const guard = await assertWeekIsActive(parseInt(weekId, 10));
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  const [order] = await db
    .insert(ordersTable)
    .values({ weekId: parseInt(weekId, 10), productId: parseInt(productId, 10), quantity: String(quantity), type, notes: notes ?? null })
    .returning();

  const [prod] = await db.select().from(productsTable).where(eq(productsTable.id, parseInt(productId, 10)));

  res.status(201).json({
    ...order,
    id: String(order.id),
    weekId: String(order.weekId),
    productId: String(order.productId),
    quantity: parseFloat(order.quantity),
    productCode: prod?.code ?? "",
    productName: prod?.name ?? "",
  });
});

router.post("/orders/import", requireAuth, requireRole("admin", "logistic"), upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
  const { weekId } = req.body as { weekId?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }

  const guard = await assertWeekIsActive(parseInt(weekId, 10));
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  const rows = await readXlsxBuffer(req.file.buffer);

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const row of rows) {
    const productCode = String(row["Product Code"] ?? row["Код"] ?? row["Code"] ?? "").trim();
    const qtyRaw = row["Quantity"] ?? row["Количество"] ?? row["qty"] ?? 0;
    const quantity = parseFloat(String(qtyRaw));

    if (!productCode || isNaN(quantity)) { skipped++; continue; }

    try {
      const [prod] = await db.select().from(productsTable).where(eq(productsTable.code, productCode));
      if (!prod) { errors.push(`Product not found: ${productCode}`); skipped++; continue; }

      await db.insert(ordersTable).values({ weekId: parseInt(weekId, 10), productId: prod.id, quantity: String(quantity), type: "imported" });
      imported++;
    } catch (err) {
      errors.push(`Error: ${String(err)}`);
      skipped++;
    }
  }

  await db.update(weeksTable).set({ ordersImported: true }).where(eq(weeksTable.id, parseInt(weekId, 10)));
  res.json({ imported, skipped, errors, message: `Imported ${imported} orders` });
});

router.patch("/orders/:id", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [existingOrder] = await db.select().from(ordersTable).where(eq(ordersTable.id, id));
  if (!existingOrder) { res.status(404).json({ error: "Order not found" }); return; }

  const guard = await assertWeekIsActive(existingOrder.weekId);
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  const updates = req.body as { quantity?: number; type?: string; notes?: string };
  const setData: Record<string, unknown> = {};
  if (updates.quantity != null) setData.quantity = String(updates.quantity);
  if (updates.type) setData.type = updates.type;
  if (updates.notes !== undefined) setData.notes = updates.notes;

  const [order] = await db.update(ordersTable).set(setData).where(eq(ordersTable.id, id)).returning();
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  const [prod] = await db.select().from(productsTable).where(eq(productsTable.id, order.productId));
  res.json({
    ...order,
    id: String(order.id),
    weekId: String(order.weekId),
    productId: String(order.productId),
    quantity: parseFloat(order.quantity),
    productCode: prod?.code ?? "",
    productName: prod?.name ?? "",
  });
});

router.delete("/orders/:id", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [existingOrder] = await db.select().from(ordersTable).where(eq(ordersTable.id, id));
  if (!existingOrder) { res.status(404).json({ error: "Order not found" }); return; }

  const guard = await assertWeekIsActive(existingOrder.weekId);
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  await db.delete(ordersTable).where(eq(ordersTable.id, id));
  res.sendStatus(204);
});

export default router;
