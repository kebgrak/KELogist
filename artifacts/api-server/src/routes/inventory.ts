import { Router, type IRouter } from "express";
import { db, inventoryItemsTable, materialsTable, weeksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { upload } from "../lib/upload";
import { readXlsxBuffer } from "../lib/excel";

const router: IRouter = Router();

function pickCol(row: Record<string, unknown>, keys: string[]): unknown {
  const lower = keys.map((k) => k.toLowerCase());
  for (const [k, v] of Object.entries(row)) {
    if (lower.some((pat) => k.toLowerCase().includes(pat))) return v;
  }
  return undefined;
}

function detectPartNumber(row: Record<string, unknown>): string {
  const v = pickCol(row, ["part number", "partnumber", "part_number", "материал", "артикул", "партномер", "part no", "partno", "mat.", "mat "]);
  return String(v ?? "").trim();
}

function detectQuantity(row: Record<string, unknown>): number {
  const v = pickCol(row, ["quantity", "qty", "наличност", "количество", "кол-во", "кол.", "stock", "amount"]);
  return parseFloat(String(v ?? "0"));
}

function detectDescription(row: Record<string, unknown>): string {
  const v = pickCol(row, ["description", "описание", "наименование", "name", "naziv", "name "]);
  return String(v ?? "").trim();
}

router.post("/inventory/file-preview", requireAuth, upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
  const rows = await readXlsxBuffer(req.file.buffer);
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  res.json({ headers, rows: rows.slice(0, 5), totalRows: rows.length });
});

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
  const { weekId, partNumberCol, quantityCol } = req.body as { weekId?: string; partNumberCol?: string; quantityCol?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }

  const rows = await readXlsxBuffer(req.file.buffer);

  const fileHeaders = rows.length > 0 ? Object.keys(rows[0]) : [];
  const sampleRow = rows[0] ?? {};

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  await db.delete(inventoryItemsTable).where(eq(inventoryItemsTable.weekId, parseInt(weekId, 10)));

  for (const row of rows) {
    const partNumber = partNumberCol ? String(row[partNumberCol] ?? "").trim() : detectPartNumber(row);
    const quantity = partNumberCol && quantityCol ? parseFloat(String(row[quantityCol] ?? "0")) : detectQuantity(row);

    if (!partNumber || isNaN(quantity)) { skipped++; continue; }

    try {
      let [mat] = await db.select().from(materialsTable).where(eq(materialsTable.partNumber, partNumber));
      if (!mat) {
        const desc = detectDescription(row) || partNumber;
        const [created] = await db.insert(materialsTable)
          .values({ partNumber, description: desc, unit: "бр." })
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
  res.json({ imported, skipped, errors, fileHeaders, sampleRow, message: `Imported ${imported} inventory items` });
});

router.post("/inventory/import-additions", requireAuth, upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
  const { weekId, partNumberCol, quantityCol } = req.body as { weekId?: string; partNumberCol?: string; quantityCol?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }

  const rows = await readXlsxBuffer(req.file.buffer);

  const fileHeaders = rows.length > 0 ? Object.keys(rows[0]) : [];
  const sampleRow = rows[0] ?? {};

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  const wId = parseInt(weekId, 10);

  for (const row of rows) {
    const partNumber = partNumberCol ? String(row[partNumberCol] ?? "").trim() : detectPartNumber(row);
    const quantity = partNumberCol && quantityCol ? parseFloat(String(row[quantityCol] ?? "0")) : detectQuantity(row);

    if (!partNumber || isNaN(quantity)) { skipped++; continue; }

    try {
      let [mat] = await db.select().from(materialsTable).where(eq(materialsTable.partNumber, partNumber));
      if (!mat) {
        const desc = detectDescription(row) || partNumber;
        const [created] = await db.insert(materialsTable)
          .values({ partNumber, description: desc, unit: "бр." })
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
  res.json({ imported, skipped, errors, fileHeaders, sampleRow, message: `Added ${imported} inventory items from File 1B` });
});

export default router;
