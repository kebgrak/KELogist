import { Router, type IRouter } from "express";
import { db, productsTable, materialsTable, bomEntriesTable } from "@workspace/db";
import { eq, ilike, or, count, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { upload } from "../lib/upload";
import * as XLSX from "xlsx";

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

  const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const row of rows) {
    const productCode = String(row["Product Code"] ?? row["productCode"] ?? row["Код изделие"] ?? row["Код"] ?? "").trim();
    const productName = String(row["Product Name"] ?? row["productName"] ?? row["Изделие"] ?? row["Наименование"] ?? "").trim();
    const partNumber = String(row["Part Number"] ?? row["partNumber"] ?? row["PartNumber"] ?? row["Материал"] ?? "").trim();
    const qtyRaw = row["Quantity"] ?? row["quantity"] ?? row["Количество"] ?? row["qty"] ?? 0;
    const quantity = parseFloat(String(qtyRaw));

    if (!productCode || !partNumber || isNaN(quantity)) { skipped++; continue; }

    try {
      let [prod] = await db.select().from(productsTable).where(eq(productsTable.code, productCode));
      if (!prod) {
        [prod] = await db.insert(productsTable).values({ code: productCode, name: productName || productCode }).returning();
      }
      const [mat] = await db.select().from(materialsTable).where(eq(materialsTable.partNumber, partNumber));
      if (!mat) { errors.push(`Material not found: ${partNumber}`); skipped++; continue; }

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

  res.json({ imported, skipped, errors, message: `Imported ${imported} BOM entries` });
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

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(data);
  sheet["!cols"] = [{ wch: 16 }, { wch: 30 }, { wch: 20 }, { wch: 40 }, { wch: 12 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(workbook, sheet, "Products BOM");

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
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
