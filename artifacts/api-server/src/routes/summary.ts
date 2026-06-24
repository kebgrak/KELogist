import { Router, type IRouter } from "express";
import { db, weeksTable, ordersTable, bomEntriesTable, inventoryItemsTable, materialsTable, productsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import * as XLSX from "xlsx";

const router: IRouter = Router();

async function computeSummary(weekId: number) {
  const [week] = await db.select().from(weeksTable).where(eq(weeksTable.id, weekId));
  if (!week) return null;

  const orders = await db
    .select({ productId: ordersTable.productId, quantity: ordersTable.quantity })
    .from(ordersTable)
    .where(eq(ordersTable.weekId, weekId));

  const requiredMap = new Map<number, number>();

  for (const order of orders) {
    const qty = parseFloat(order.quantity);
    const bom = await db
      .select({ materialId: bomEntriesTable.materialId, quantity: bomEntriesTable.quantity })
      .from(bomEntriesTable)
      .where(eq(bomEntriesTable.productId, order.productId));

    for (const entry of bom) {
      const materialId = entry.materialId;
      const needed = parseFloat(entry.quantity) * qty;
      requiredMap.set(materialId, (requiredMap.get(materialId) ?? 0) + needed);
    }
  }

  const inventory = await db
    .select({ materialId: inventoryItemsTable.materialId, quantity: inventoryItemsTable.quantity })
    .from(inventoryItemsTable)
    .where(eq(inventoryItemsTable.weekId, weekId));

  const stockMap = new Map<number, number>();
  for (const item of inventory) {
    stockMap.set(item.materialId, parseFloat(item.quantity));
  }

  const allMaterialIds = new Set([...requiredMap.keys(), ...stockMap.keys()]);

  const rows = [];
  for (const materialId of allMaterialIds) {
    const [mat] = await db.select().from(materialsTable).where(eq(materialsTable.id, materialId));
    if (!mat) continue;

    const required = requiredMap.get(materialId) ?? 0;
    const inStock = stockMap.get(materialId) ?? 0;
    const difference = inStock - required;

    rows.push({
      materialId: String(materialId),
      partNumber: mat.partNumber,
      description: mat.description,
      unit: mat.unit ?? null,
      required: Math.round(required * 10000) / 10000,
      inStock: Math.round(inStock * 10000) / 10000,
      difference: Math.round(difference * 10000) / 10000,
    });
  }

  rows.sort((a, b) => a.partNumber.localeCompare(b.partNumber));

  const totalRequired = rows.reduce((s, r) => s + r.required, 0);
  const totalInStock = rows.reduce((s, r) => s + r.inStock, 0);
  const totalDifference = rows.reduce((s, r) => s + r.difference, 0);

  return {
    weekId: String(weekId),
    weekLabel: week.label,
    rows,
    totals: {
      totalRequired: Math.round(totalRequired * 10000) / 10000,
      totalInStock: Math.round(totalInStock * 10000) / 10000,
      totalDifference: Math.round(totalDifference * 10000) / 10000,
    },
  };
}

router.get("/summary/:weekId", requireAuth, async (req, res): Promise<void> => {
  const weekId = parseInt(Array.isArray(req.params.weekId) ? req.params.weekId[0] : req.params.weekId, 10);
  if (isNaN(weekId)) { res.status(400).json({ error: "Invalid weekId" }); return; }

  const summary = await computeSummary(weekId);
  if (!summary) { res.status(404).json({ error: "Week not found" }); return; }

  res.json(summary);
});

router.get("/summary/:weekId/export", requireAuth, async (req, res): Promise<void> => {
  const weekId = parseInt(Array.isArray(req.params.weekId) ? req.params.weekId[0] : req.params.weekId, 10);
  if (isNaN(weekId)) { res.status(400).json({ error: "Invalid weekId" }); return; }

  const summary = await computeSummary(weekId);
  if (!summary) { res.status(404).json({ error: "Week not found" }); return; }

  const data = summary.rows.map((r) => ({
    "Part Number": r.partNumber,
    "Description": r.description,
    "Unit": r.unit ?? "",
    "Required": r.required,
    "In Stock": r.inStock,
    "Difference": r.difference,
  }));

  data.push({
    "Part Number": "TOTAL",
    "Description": "",
    "Unit": "",
    "Required": summary.totals.totalRequired,
    "In Stock": summary.totals.totalInStock,
    "Difference": summary.totals.totalDifference,
  });

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(data);

  const colWidths = [{ wch: 20 }, { wch: 40 }, { wch: 10 }, { wch: 15 }, { wch: 15 }, { wch: 15 }];
  sheet["!cols"] = colWidths;

  XLSX.utils.book_append_sheet(workbook, sheet, `Summary ${summary.weekLabel}`);

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="summary-${summary.weekLabel}.xlsx"`);
  res.send(buffer);
});

export default router;
