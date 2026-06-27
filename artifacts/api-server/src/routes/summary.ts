import { Router, type IRouter } from "express";
import { db, weeksTable, ordersTable, bomEntriesTable, inventoryItemsTable, materialsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { writeXlsxBuffer } from "../lib/excel";

const router: IRouter = Router();

async function computeSummary(weekId: number) {
  const [week] = await db.select().from(weeksTable).where(eq(weeksTable.id, weekId));
  if (!week) return null;

  const urgentOrders = await db
    .select({ productId: ordersTable.productId, quantity: ordersTable.quantity })
    .from(ordersTable)
    .where(and(eq(ordersTable.weekId, weekId), eq(ordersTable.type, "urgent")));

  const futureOrders = await db
    .select({ productId: ordersTable.productId, quantity: ordersTable.quantity })
    .from(ordersTable)
    .where(and(eq(ordersTable.weekId, weekId), eq(ordersTable.type, "future")));

  const urgentMap = new Map<number, number>();
  const futureMap = new Map<number, number>();

  async function accumulateRequirements(orders: { productId: number; quantity: string }[], map: Map<number, number>) {
    for (const order of orders) {
      const qty = parseFloat(order.quantity);
      const bom = await db
        .select({ materialId: bomEntriesTable.materialId, quantity: bomEntriesTable.quantity })
        .from(bomEntriesTable)
        .where(eq(bomEntriesTable.productId, order.productId));

      for (const entry of bom) {
        const needed = parseFloat(entry.quantity) * qty;
        map.set(entry.materialId, (map.get(entry.materialId) ?? 0) + needed);
      }
    }
  }

  await accumulateRequirements(urgentOrders, urgentMap);
  await accumulateRequirements(futureOrders, futureMap);

  const inventory = await db
    .select({ materialId: inventoryItemsTable.materialId, quantity: inventoryItemsTable.quantity })
    .from(inventoryItemsTable)
    .where(eq(inventoryItemsTable.weekId, weekId));

  const stockMap = new Map<number, number>();
  for (const item of inventory) {
    stockMap.set(item.materialId, parseFloat(item.quantity));
  }

  const allMaterialIds = new Set([...urgentMap.keys(), ...futureMap.keys(), ...stockMap.keys()]);

  const rows = [];
  for (const materialId of allMaterialIds) {
    const [mat] = await db.select().from(materialsTable).where(eq(materialsTable.id, materialId));
    if (!mat) continue;

    const requiredUrgent = Math.round((urgentMap.get(materialId) ?? 0) * 10000) / 10000;
    const requiredFuture = Math.round((futureMap.get(materialId) ?? 0) * 10000) / 10000;
    const inStock = Math.round((stockMap.get(materialId) ?? 0) * 10000) / 10000;
    const urgentOrder = Math.round((inStock - requiredUrgent) * 10000) / 10000;
    const futureOrder = urgentOrder < 0
      ? Math.round(-requiredFuture * 10000) / 10000
      : Math.round((urgentOrder - requiredFuture) * 10000) / 10000;

    rows.push({
      materialId: String(materialId),
      partNumber: mat.partNumber,
      description: mat.description,
      unit: mat.unit ?? null,
      requiredUrgent,
      requiredFuture,
      inStock,
      urgentOrder,
      futureOrder,
    });
  }

  rows.sort((a, b) => a.partNumber.localeCompare(b.partNumber));

  const totals = {
    totalRequiredUrgent: Math.round(rows.reduce((s, r) => s + r.requiredUrgent, 0) * 10000) / 10000,
    totalRequiredFuture: Math.round(rows.reduce((s, r) => s + r.requiredFuture, 0) * 10000) / 10000,
    totalInStock: Math.round(rows.reduce((s, r) => s + r.inStock, 0) * 10000) / 10000,
    totalUrgentOrder: Math.round(rows.reduce((s, r) => s + r.urgentOrder, 0) * 10000) / 10000,
    totalFutureOrder: Math.round(rows.reduce((s, r) => s + r.futureOrder, 0) * 10000) / 10000,
  };

  return { weekId: String(weekId), weekLabel: week.label, rows, totals };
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

  const data = summary.rows.filter(r => r.urgentOrder < 0 || r.futureOrder < 0).map((r) => ({
    "Part Number": r.partNumber,
    "Description": r.description,
    "Unit": r.unit ?? "",
    "Required Urgent": r.requiredUrgent,
    "Required Future": r.requiredFuture,
    "In Stock": r.inStock,
    "Urgent order": r.urgentOrder,
    "Future order": r.futureOrder,
  }));

  data.push({
    "Part Number": "TOTAL",
    "Description": "",
    "Unit": "",
    "Required Urgent": summary.totals.totalRequiredUrgent,
    "Required Future": summary.totals.totalRequiredFuture,
    "In Stock": summary.totals.totalInStock,
    "Urgent order": summary.totals.totalUrgentOrder,
    "Future order": summary.totals.totalFutureOrder,
  });

  const buffer = await writeXlsxBuffer(data, `Summary ${summary.weekLabel}`, [20, 40, 10, 16, 16, 12, 16, 14]);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="summary-${summary.weekLabel}.xlsx"`);
  res.send(buffer);
});

export default router;
