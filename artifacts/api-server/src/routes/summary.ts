import { Router, type IRouter } from "express";
import { db, weeksTable, ordersTable, bomEntriesTable, inventoryItemsTable, materialsTable, productsTable, purchasingResponsesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { writeXlsxBuffer } from "../lib/excel";

const router: IRouter = Router();

function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

type PurchasingResponse = {
  materialId: string;
  responseType: "quantity" | "in_clarification" | "cw_week";
  quantity: number | null;
  cwWeek: number | null;
};

function computeRisk(
  row: { urgentOrder: number; futureOrder: number },
  resp: PurchasingResponse | null,
): { urgentOK: boolean; futureOK: boolean; urgentDeficit: number; futureDeficit: number } {
  const urgentNeeded = Math.max(0, -row.urgentOrder);
  const futureNeeded = Math.max(0, -row.futureOrder);
  const totalNeeded = urgentNeeded + futureNeeded;

  if (!resp) {
    return {
      urgentOK: urgentNeeded === 0,
      futureOK: totalNeeded === 0,
      urgentDeficit: urgentNeeded,
      futureDeficit: futureNeeded,
    };
  }

  if (resp.responseType === "cw_week") {
    const currentWeek = getISOWeekNumber(new Date());
    const nextWeek = currentWeek + 1;
    const cw = resp.cwWeek ?? 0;
    if (cw === nextWeek) {
      return { urgentOK: false, futureOK: true, urgentDeficit: urgentNeeded, futureDeficit: 0 };
    }
    return { urgentOK: false, futureOK: false, urgentDeficit: urgentNeeded, futureDeficit: futureNeeded };
  }

  const qty = resp.responseType === "in_clarification" ? 0 : (resp.quantity ?? 0);
  const urgentOK = qty >= urgentNeeded;
  const futureOK = qty >= totalNeeded;

  return {
    urgentOK,
    futureOK,
    urgentDeficit: urgentOK ? 0 : urgentNeeded - qty,
    futureDeficit: futureOK ? 0 : futureNeeded,
  };
}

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
    .select({ materialId: inventoryItemsTable.materialId, quantity: inventoryItemsTable.quantity, source: inventoryItemsTable.source })
    .from(inventoryItemsTable)
    .where(eq(inventoryItemsTable.weekId, weekId));

  const stock5Map = new Map<number, number>();
  const stock1bMap = new Map<number, number>();
  for (const item of inventory) {
    const qty = parseFloat(item.quantity);
    if (item.source === "file5") {
      stock5Map.set(item.materialId, (stock5Map.get(item.materialId) ?? 0) + qty);
    } else if (item.source === "file1b") {
      stock1bMap.set(item.materialId, (stock1bMap.get(item.materialId) ?? 0) + qty);
    } else {
      stock5Map.set(item.materialId, (stock5Map.get(item.materialId) ?? 0) + qty);
    }
  }

  const allBomEntries = await db
    .select({ materialId: bomEntriesTable.materialId, productCode: productsTable.code })
    .from(bomEntriesTable)
    .innerJoin(productsTable, eq(productsTable.id, bomEntriesTable.productId));

  const partOfMap = new Map<number, string[]>();
  for (const entry of allBomEntries) {
    const codes = partOfMap.get(entry.materialId) ?? [];
    if (!codes.includes(entry.productCode)) codes.push(entry.productCode);
    partOfMap.set(entry.materialId, codes);
  }

  const allMaterialIds = new Set([
    ...urgentMap.keys(),
    ...futureMap.keys(),
    ...stock5Map.keys(),
    ...stock1bMap.keys(),
  ]);

  const rows = [];
  for (const materialId of allMaterialIds) {
    const [mat] = await db.select().from(materialsTable).where(eq(materialsTable.id, materialId));
    if (!mat) continue;

    const requiredUrgent = Math.round((urgentMap.get(materialId) ?? 0) * 10000) / 10000;
    const requiredFuture = Math.round((futureMap.get(materialId) ?? 0) * 10000) / 10000;
    const stock5 = Math.round((stock5Map.get(materialId) ?? 0) * 10000) / 10000;
    const stock1b = Math.round((stock1bMap.get(materialId) ?? 0) * 10000) / 10000;
    const inStock = Math.round((stock5 + stock1b) * 10000) / 10000;
    const urgentOrder = Math.round((inStock - requiredUrgent) * 10000) / 10000;
    const futureOrder = urgentOrder < 0
      ? Math.round(-requiredFuture * 10000) / 10000
      : Math.round((urgentOrder - requiredFuture) * 10000) / 10000;

    const partOf = (partOfMap.get(materialId) ?? []).sort().join(", ");

    rows.push({
      materialId: String(materialId),
      partNumber: mat.partNumber,
      description: mat.description,
      unit: mat.unit ?? null,
      requiredUrgent,
      requiredFuture,
      stock5,
      stock1b,
      inStock,
      urgentOrder,
      futureOrder,
      partOf,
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
    "Stock 5": r.stock5,
    "Stock 1B": r.stock1b,
    "Total Stock": r.inStock,
    "Urgent order": r.urgentOrder,
    "Future order": r.futureOrder,
    "Part of": r.partOf,
  }));

  data.push({
    "Part Number": "TOTAL",
    "Description": "",
    "Unit": "",
    "Required Urgent": summary.totals.totalRequiredUrgent,
    "Required Future": summary.totals.totalRequiredFuture,
    "Stock 5": 0,
    "Stock 1B": 0,
    "Total Stock": summary.totals.totalInStock,
    "Urgent order": summary.totals.totalUrgentOrder,
    "Future order": summary.totals.totalFutureOrder,
    "Part of": "",
  });

  const buffer = await writeXlsxBuffer(data, `Summary ${summary.weekLabel}`, [20, 40, 10, 16, 16, 12, 12, 14, 16, 14, 30]);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="summary-${summary.weekLabel}.xlsx"`);
  res.send(buffer);
});

router.get("/summary/:weekId/at-risk-export", requireAuth, async (req, res): Promise<void> => {
  const weekId = parseInt(Array.isArray(req.params.weekId) ? req.params.weekId[0] : req.params.weekId, 10);
  if (isNaN(weekId)) { res.status(400).json({ error: "Invalid weekId" }); return; }

  const summary = await computeSummary(weekId);
  if (!summary) { res.status(404).json({ error: "Week not found" }); return; }

  const responseRows = await db
    .select()
    .from(purchasingResponsesTable)
    .where(eq(purchasingResponsesTable.weekId, weekId));

  const responseMap = new Map<string, PurchasingResponse>(
    responseRows.map((r) => [
      String(r.materialId),
      {
        materialId: String(r.materialId),
        responseType: r.responseType as PurchasingResponse["responseType"],
        quantity: r.quantity != null ? parseFloat(r.quantity) : null,
        cwWeek: r.cwWeek,
      },
    ])
  );

  const data = summary.rows
    .map((r) => ({ row: r, risk: computeRisk(r, responseMap.get(r.materialId) ?? null) }))
    .filter(({ risk }) => !risk.urgentOK || !risk.futureOK)
    .map(({ row, risk }) => ({
      "Part Number": row.partNumber,
      "Description": row.description,
      "Products at risk": row.partOf,
      "Urgent deficit": risk.urgentOK ? 0 : Math.round(risk.urgentDeficit * 10000) / 10000,
      "Future deficit": risk.futureOK ? 0 : Math.round(risk.futureDeficit * 10000) / 10000,
    }));

  const buffer = await writeXlsxBuffer(data, `At risk ${summary.weekLabel}`, [20, 40, 30, 16, 16]);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="materials-at-risk-${summary.weekLabel}.xlsx"`);
  res.send(buffer);
});

export default router;
