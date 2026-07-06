import { Router, type IRouter } from "express";
import { db, inventoryItemsTable, materialsTable, weeksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../middlewares/auth";
import { upload } from "../lib/upload";
import { readXlsxBuffer } from "../lib/excel";
import { assertWeekIsActive } from "../lib/week-guard";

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

router.post("/inventory/file-preview", requireAuth, requireRole("admin", "logistic"), upload.single("file"), async (req, res): Promise<void> => {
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
      source: inventoryItemsTable.source,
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

router.post("/inventory/import", requireAuth, requireRole("admin", "logistic"), upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
  const { weekId, partNumberCol, quantityCol } = req.body as { weekId?: string; partNumberCol?: string; quantityCol?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }

  const rows = await readXlsxBuffer(req.file.buffer);
  const fileHeaders = rows.length > 0 ? Object.keys(rows[0]) : [];
  const sampleRow = rows[0] ?? {};
  let imported = 0;
  let skipped = 0;
  let materialsMissing = 0;
  let materialsCreated = 0;
  const errors: string[] = [];
  const wId = parseInt(weekId, 10);

  const guard = await assertWeekIsActive(wId);
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  await db.delete(inventoryItemsTable).where(and(eq(inventoryItemsTable.weekId, wId), eq(inventoryItemsTable.source, "file5")));

  for (const row of rows) {
    const partNumber = partNumberCol ? String(row[partNumberCol] ?? "").trim() : detectPartNumber(row);
    const quantity = partNumberCol && quantityCol ? parseFloat(String(row[quantityCol] ?? "0")) : detectQuantity(row);
    if (!partNumber || isNaN(quantity)) { skipped++; continue; }

    try {
      let [mat] = await db.select().from(materialsTable).where(eq(materialsTable.partNumber, partNumber));
      if (!mat) {
        materialsMissing++;
        const desc = detectDescription(row) || partNumber;
        const [created] = await db.insert(materialsTable)
          .values({ partNumber, description: desc, unit: "бр." })
          .returning();
        mat = created;
        materialsCreated++;
      }
      await db.insert(inventoryItemsTable).values({ weekId: wId, materialId: mat.id, quantity: String(quantity), source: "file5" });
      imported++;
    } catch (err) {
      errors.push(`Error: ${String(err)}`);
      skipped++;
    }
  }

  await db.update(weeksTable).set({ inventoryImported: true }).where(eq(weeksTable.id, wId));
  const parts: string[] = [`Импортирани ${imported} реда`];
  if (materialsMissing > 0) parts.push(`${materialsMissing} липсващи материала — ${materialsCreated} добавени`);
  if (skipped > 0) parts.push(`${skipped} пропуснати`);
  res.json({ imported, skipped, materialsMissing, materialsCreated, errors, fileHeaders, sampleRow, message: parts.join(", ") });
});

router.post("/inventory/import-additions", requireAuth, requireRole("admin", "logistic"), upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
  const { weekId, partNumberCol, quantityCol } = req.body as { weekId?: string; partNumberCol?: string; quantityCol?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }

  const rows = await readXlsxBuffer(req.file.buffer);
  const fileHeaders = rows.length > 0 ? Object.keys(rows[0]) : [];
  const sampleRow = rows[0] ?? {};
  let imported = 0;
  let skipped = 0;
  let materialsMissing = 0;
  let materialsCreated = 0;
  const errors: string[] = [];
  const wId = parseInt(weekId, 10);

  const guard = await assertWeekIsActive(wId);
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  for (const row of rows) {
    const partNumber = partNumberCol ? String(row[partNumberCol] ?? "").trim() : detectPartNumber(row);
    const quantity = partNumberCol && quantityCol ? parseFloat(String(row[quantityCol] ?? "0")) : detectQuantity(row);
    if (!partNumber || isNaN(quantity)) { skipped++; continue; }

    try {
      let [mat] = await db.select().from(materialsTable).where(eq(materialsTable.partNumber, partNumber));
      if (!mat) {
        materialsMissing++;
        const desc = detectDescription(row) || partNumber;
        const [created] = await db.insert(materialsTable)
          .values({ partNumber, description: desc, unit: "бр." })
          .returning();
        mat = created;
        materialsCreated++;
      }

      const [existing] = await db
        .select()
        .from(inventoryItemsTable)
        .where(and(eq(inventoryItemsTable.weekId, wId), eq(inventoryItemsTable.materialId, mat.id), eq(inventoryItemsTable.source, "file1b")));

      if (existing) {
        const newQty = parseFloat(existing.quantity) + quantity;
        await db.update(inventoryItemsTable).set({ quantity: String(newQty) }).where(eq(inventoryItemsTable.id, existing.id));
      } else {
        await db.insert(inventoryItemsTable).values({ weekId: wId, materialId: mat.id, quantity: String(quantity), source: "file1b" });
      }
      imported++;
    } catch (err) {
      errors.push(`Error: ${String(err)}`);
      skipped++;
    }
  }

  await db.update(weeksTable).set({ ordersImported: true }).where(eq(weeksTable.id, wId));
  const parts: string[] = [`Добавени ${imported} реда от File 1B`];
  if (materialsMissing > 0) parts.push(`${materialsMissing} липсващи материала — ${materialsCreated} добавени`);
  if (skipped > 0) parts.push(`${skipped} пропуснати`);
  res.json({ imported, skipped, materialsMissing, materialsCreated, errors, fileHeaders, sampleRow, message: parts.join(", ") });
});

router.post("/inventory/reset-all", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const { weekId } = req.body as { weekId?: string };
  if (!weekId) { res.status(400).json({ error: "weekId is required" }); return; }
  const wId = parseInt(weekId, 10);
  if (isNaN(wId)) { res.status(400).json({ error: "Invalid weekId" }); return; }

  const guard = await assertWeekIsActive(wId);
  if (!guard.ok) { res.status(guard.status).json({ error: guard.error }); return; }

  await db.delete(inventoryItemsTable).where(eq(inventoryItemsTable.weekId, wId));
  await db.update(weeksTable).set({ inventoryImported: false }).where(eq(weeksTable.id, wId));

  res.json({ message: "All inventory items cleared for the week" });
});

export default router;
