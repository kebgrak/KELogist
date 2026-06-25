import { Router, type IRouter } from "express";
import { db, productsTable, materialsTable, bomEntriesTable } from "@workspace/db";
import { eq, ilike, or, count, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { upload } from "../lib/upload";
import { readXlsxBuffer, writeXlsxBuffer } from "../lib/excel";

const router: IRouter = Router();

router.get("/products", requireAuth, async (req, res): Promise<void> => {
  const { search } = req.query as { search?: string };

  const rows = await db
    .select({
      id: productsTable.id,
      code: productsTable.code,
      name: productsTable.name,
      description: productsTable.description,
      createdAt: productsTable.createdAt,
      updatedAt: productsTable.updatedAt,
      bomCount: count(bomEntriesTable.id),
    })
    .from(productsTable)
    .leftJoin(bomEntriesTable, eq(bomEntriesTable.productId, productsTable.id))
    .where(
      search
        ? or(ilike(productsTable.code, `%${search}%`), ilike(productsTable.name, `%${search}%`))
        : undefined
    )
    .groupBy(productsTable.id)
    .orderBy(productsTable.code);

  res.json(rows.map((p) => ({ ...p, id: String(p.id) })));
});

router.post("/products", requireAuth, async (req, res): Promise<void> => {
  const { code, name, description } = req.body as { code: string; name: string; description?: string };
  if (!code || !name) { res.status(400).json({ error: "code and name are required" }); return; }

  const [prod] = await db.insert(productsTable).values({ code, name, description: description ?? null }).returning();
  res.status(201).json({ ...prod, id: String(prod.id), bomCount: 0 });
});

router.post("/products/import", requireAuth, upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }

  const rawRows = await readXlsxBuffer(req.file.buffer);

  type MergedRow = { productCode: string; productName: string; partNumber: string; description: string; unit: string | null; quantity: number; count: number; };
  const merged = new Map<string, MergedRow>();
  let skippedInvalid = 0;

  for (const row of rawRows) {
    const productCode = String(row["Product Code"] ?? row["productCode"] ?? row["Код изделие"] ?? row["Код"] ?? "").trim();
    const productName = String(row["Product Name"] ?? row["productName"] ?? row["Изделие"] ?? row["Наименование"] ?? "").trim();
    const partNumber = String(row["Part Number"] ?? row["partNumber"] ?? row["PartNumber"] ?? row["Материал"] ?? "").trim();
    const description = String(row["Description"] ?? row["description"] ?? row["Описание"] ?? row["Наименование материал"] ?? "").trim();
    const unit = String(row["Unit"] ?? row["unit"] ?? row["Мерна единица"] ?? row["UM"] ?? "").trim() || null;
    const qtyRaw = row["Quantity"] ?? row["quantity"] ?? row["Количество"] ?? row["qty"] ?? 0;
    const quantity = parseFloat(String(qtyRaw));

    if (!productCode || !partNumber || isNaN(quantity)) { skippedInvalid++; continue; }

    const key = `${productCode}||${partNumber}`;
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += quantity;
      existing.count++;
    } else {
      merged.set(key, { productCode, productName, partNumber, description, unit, quantity, count: 1 });
    }
  }

  const mergedCount = [...merged.values()].filter(r => r.count > 1).length;
  const rows = [...merged.values()];

  let imported = 0;
  let skipped = skippedInvalid;
  let materialsMissing = 0;
  let materialsCreated = 0;
  const errors: string[] = [];

  for (const row of rows) {
    const { productCode, productName, partNumber, description, unit, quantity } = row;

    try {
      let [prod] = await db.select().from(productsTable).where(eq(productsTable.code, productCode));
      if (!prod) {
        [prod] = await db.insert(productsTable).values({ code: productCode, name: productName || productCode }).returning();
      }

      let [mat] = await db.select().from(materialsTable).where(eq(materialsTable.partNumber, partNumber));
      if (!mat) {
        materialsMissing++;
        try {
          [mat] = await db
            .insert(materialsTable)
            .values({ partNumber, description: description || partNumber, unit })
            .returning();
          materialsCreated++;
        } catch (createErr) {
          errors.push(`Failed to create material ${partNumber}: ${String(createErr)}`);
          skipped++;
          continue;
        }
      }

      await db
        .insert(bomEntriesTable)
        .values({ productId: prod.id, materialId: mat.id, quantity: String(quantity) })
        .onConflictDoNothing();
      imported++;
    } catch (err) {
      errors.push(`Row error: ${String(err)}`);
      skipped++;
    }
  }

  const parts: string[] = [`Импортирани ${imported} BOM записа`];
  if (mergedCount > 0) {
    parts.push(`${mergedCount} ${mergedCount === 1 ? "материал обединен" : "материала обединени"}`);
  }
  if (materialsMissing > 0) {
    parts.push(`${materialsMissing} липсващи материала — ${materialsCreated} добавени`);
  }
  if (skipped > 0) parts.push(`${skipped} пропуснати`);

  res.json({ imported, skipped, mergedCount, materialsMissing, materialsCreated, errors, message: parts.join(", ") });
});

router.get("/products/export", requireAuth, async (req, res): Promise<void> => {
  const products = await db.select().from(productsTable).orderBy(productsTable.code);

  const data: Record<string, unknown>[] = [];
  for (const prod of products) {
    const bom = await db
      .select({
        quantity: bomEntriesTable.quantity,
        partNumber: materialsTable.partNumber,
        materialDescription: materialsTable.description,
        unit: materialsTable.unit,
      })
      .from(bomEntriesTable)
      .innerJoin(materialsTable, eq(materialsTable.id, bomEntriesTable.materialId))
      .where(eq(bomEntriesTable.productId, prod.id))
      .orderBy(materialsTable.partNumber);

    if (bom.length === 0) {
      data.push({ "Product Code": prod.code, "Product Name": prod.name, "Part Number": "", "Description": "", "Quantity": "", "Unit": "" });
    } else {
      for (const entry of bom) {
        data.push({ "Product Code": prod.code, "Product Name": prod.name, "Part Number": entry.partNumber, "Description": entry.materialDescription, "Quantity": parseFloat(entry.quantity), "Unit": entry.unit ?? "" });
      }
    }
  }

  const buffer = await writeXlsxBuffer(data, "Products BOM", [16, 30, 20, 40, 12, 10]);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="products-bom.xlsx"`);
  res.send(buffer);
});

router.get("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [prod] = await db.select().from(productsTable).where(eq(productsTable.id, id));
  if (!prod) { res.status(404).json({ error: "Product not found" }); return; }

  const bom = await db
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
    .where(eq(bomEntriesTable.productId, id))
    .orderBy(materialsTable.partNumber);

  res.json({
    ...prod,
    id: String(prod.id),
    bom: bom.map((b) => ({
      ...b,
      id: String(b.id),
      productId: String(b.productId),
      materialId: String(b.materialId),
      quantity: parseFloat(b.quantity),
    })),
  });
});

router.patch("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const updates = req.body as { code?: string; name?: string; description?: string };
  const [prod] = await db.update(productsTable).set({ ...updates, updatedAt: new Date() }).where(eq(productsTable.id, id)).returning();
  if (!prod) { res.status(404).json({ error: "Product not found" }); return; }

  res.json({ ...prod, id: String(prod.id), bomCount: 0 });
});

router.delete("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.delete(productsTable).where(eq(productsTable.id, id));
  res.sendStatus(204);
});

export default router;
