import { Router, type IRouter } from "express";
import { db, inventoryItemsTable, materialsTable, weeksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { upload } from "../lib/upload";
import { readXlsxBuffer } from "../lib/excel";

const router: IRouter = Router();

router.get("/inventory", requireAuth, async (req, res): Promise<void> => {
  const { weekId } = req.query as { weekId?: string };

  const rows = await db
    .select({
      id: inventoryItemsTable.id,
      weekId: inventoryItemsTable.weekId,
      materialId: inventoryItemsTable.materialId,
      quantity: inventoryItemsTable.quantity,
      partNumber: materialsTable.partNumber,
      materialDescription: materialsTable.description,
      unit: materialsTable.unit,
    })
    .from(inventoryItemsTable)
    .innerJoin(materialsTable, eq(materialsTable.id, inventoryItemsTable.materialId))
    .where(weekId ? eq(inventoryItemsTable.weekId, parseInt(weekId, 10)) : undefined)
    .orderBy(materialsTable.partNumber);

  res.json(
    rows.map((i) => ({
      ...i,
      id: String(i.id),
      weekId: String(i.weekId),
      materialId: String(i.materialId),
      quantity: parseFloat(i.quantity),
    }))
  );
});

router.post("/inventory/import", requireAuth, upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
  const { weekId } = req.body as { weekId?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }

  const rows = await readXlsxBuffer(req.file.buffer);

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  await db.delete(inventoryItemsTable).where(eq(inventoryItemsTable.weekId, parseInt(weekId, 10)));

  for (const row of rows) {
    const partNumber = String(row["Part Number"] ?? row["partNumber"] ?? row["Материал"] ?? row["PartNumber"] ?? "").trim();
    const qtyRaw = row["Quantity"] ?? row["Наличност"] ?? row["quantity"] ?? row["Stock"] ?? 0;
    const quantity = parseFloat(String(qtyRaw));

    if (!partNumber || isNaN(quantity)) { skipped++; continue; }

    try {
      let [mat] = await db.select().from(materialsTable).where(eq(materialsTable.partNumber, partNumber));
      if (!mat) {
        const descRaw = String(row["Description"] ?? row["Описание"] ?? row["Наименование"] ?? "").trim();
        const [created] = await db.insert(materialsTable)
          .values({ partNumber, description: descRaw || partNumber, unit: "бр." })
          .returning();
        mat = created;
      }

      await db.insert(inventoryItemsTable).values({ weekId: parseInt(weekId, 10), materialId: mat.id, quantity: String(quantity) });
      imported++;
    } catch (err) {
      errors.push(`Error: ${String(err)}`);
      skipped++;
    }
  }

  await db.update(weeksTable).set({ inventoryImported: true }).where(eq(weeksTable.id, parseInt(weekId, 10)));
  res.json({ imported, skipped, errors, message: `Imported ${imported} inventory items` });
});

router.post("/inventory/import-additions", requireAuth, upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
  const { weekId } = req.body as { weekId?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }

  const rows = await readXlsxBuffer(req.file.buffer);

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  const wId = parseInt(weekId, 10);

  for (const row of rows) {
    const partNumber = String(row["Part Number"] ?? row["partNumber"] ?? row["Материал"] ?? row["PartNumber"] ?? "").trim();
    const qtyRaw = row["Quantity"] ?? row["Наличност"] ?? row["quantity"] ?? row["Stock"] ?? row["Количество"] ?? 0;
    const quantity = parseFloat(String(qtyRaw));

    if (!partNumber || isNaN(quantity)) { skipped++; continue; }

    try {
      let [mat] = await db.select().from(materialsTable).where(eq(materialsTable.partNumber, partNumber));
      if (!mat) {
        const descRaw = String(row["Description"] ?? row["Описание"] ?? row["Наименование"] ?? "").trim();
        const [created] = await db.insert(materialsTable)
          .values({ partNumber, description: descRaw || partNumber, unit: "бр." })
          .returning();
        mat = created;
      }

      const [existing] = await db
        .select()
        .from(inventoryItemsTable)
        .where(and(eq(inventoryItemsTable.weekId, wId), eq(inventoryItemsTable.materialId, mat.id)));

      if (existing) {
        const newQty = parseFloat(existing.quantity) + quantity;
        await db
          .update(inventoryItemsTable)
          .set({ quantity: String(newQty) })
          .where(eq(inventoryItemsTable.id, existing.id));
      } else {
        await db.insert(inventoryItemsTable).values({ weekId: wId, materialId: mat.id, quantity: String(quantity) });
      }
      imported++;
    } catch (err) {
      errors.push(`Error: ${String(err)}`);
      skipped++;
    }
  }

  await db.update(weeksTable).set({ ordersImported: true }).where(eq(weeksTable.id, wId));
  res.json({ imported, skipped, errors, message: `Added ${imported} inventory items from File 1B` });
});

export default router;
