import { Router, type IRouter } from "express";
import { db, bomEntriesTable, materialsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/products/:id/bom", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const productId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(productId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const rows = await db
    .select({
      id: bomEntriesTable.id,
      productId: bomEntriesTable.productId,
      materialId: bomEntriesTable.materialId,
      quantity: bomEntriesTable.quantity,
      partNumber: materialsTable.partNumber,
      materialDescription: materialsTable.description,
      unit: materialsTable.unit,
    })
    .from(bomEntriesTable)
    .innerJoin(materialsTable, eq(materialsTable.id, bomEntriesTable.materialId))
    .where(eq(bomEntriesTable.productId, productId))
    .orderBy(materialsTable.partNumber);

  res.json(
    rows.map((b) => ({
      ...b,
      id: String(b.id),
      productId: String(b.productId),
      materialId: String(b.materialId),
      quantity: parseFloat(b.quantity),
    }))
  );
});

router.post("/products/:id/bom", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const productId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(productId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { materialId, quantity } = req.body as { materialId: string; quantity: number };
  if (!materialId || quantity == null) { res.status(400).json({ error: "materialId and quantity are required" }); return; }

  const matId = parseInt(materialId, 10);

  const [entry] = await db
    .insert(bomEntriesTable)
    .values({ productId, materialId: matId, quantity: String(quantity) })
    .returning();

  const [mat] = await db.select().from(materialsTable).where(eq(materialsTable.id, matId));

  res.status(201).json({
    id: String(entry.id),
    productId: String(entry.productId),
    materialId: String(entry.materialId),
    quantity: parseFloat(entry.quantity),
    partNumber: mat?.partNumber ?? "",
    materialDescription: mat?.description ?? "",
    unit: mat?.unit ?? null,
  });
});

router.patch("/products/:id/bom/:bomId", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const productId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const bomId = parseInt(Array.isArray(req.params.bomId) ? req.params.bomId[0] : req.params.bomId, 10);
  if (isNaN(productId) || isNaN(bomId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { quantity } = req.body as { quantity?: number };

  const [entry] = await db
    .update(bomEntriesTable)
    .set({ quantity: String(quantity), updatedAt: new Date() })
    .where(and(eq(bomEntriesTable.id, bomId), eq(bomEntriesTable.productId, productId)))
    .returning();

  if (!entry) { res.status(404).json({ error: "BOM entry not found" }); return; }

  const [mat] = await db.select().from(materialsTable).where(eq(materialsTable.id, entry.materialId));

  res.json({
    id: String(entry.id),
    productId: String(entry.productId),
    materialId: String(entry.materialId),
    quantity: parseFloat(entry.quantity),
    partNumber: mat?.partNumber ?? "",
    materialDescription: mat?.description ?? "",
    unit: mat?.unit ?? null,
  });
});

router.delete("/products/:id/bom/:bomId", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const productId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const bomId = parseInt(Array.isArray(req.params.bomId) ? req.params.bomId[0] : req.params.bomId, 10);
  if (isNaN(productId) || isNaN(bomId)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.delete(bomEntriesTable).where(and(eq(bomEntriesTable.id, bomId), eq(bomEntriesTable.productId, productId)));
  res.sendStatus(204);
});

export default router;
