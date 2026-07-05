import { Router, type IRouter } from "express";
import { db, materialsTable } from "@workspace/db";
import { eq, ilike, or } from "drizzle-orm";
import { requireAuth, requireRole } from "../middlewares/auth";
import { upload } from "../lib/upload";
import { readXlsxBuffer, writeXlsxBuffer } from "../lib/excel";

const router: IRouter = Router();

router.get("/materials", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const { search } = req.query as { search?: string };

  let rows;
  if (search) {
    rows = await db
      .select()
      .from(materialsTable)
      .where(or(ilike(materialsTable.partNumber, `%${search}%`), ilike(materialsTable.description, `%${search}%`)))
      .orderBy(materialsTable.partNumber);
  } else {
    rows = await db.select().from(materialsTable).orderBy(materialsTable.partNumber);
  }

  res.json(rows.map((m) => ({ ...m, id: String(m.id) })));
});

router.post("/materials", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const { partNumber, description, unit, notes } = req.body as { partNumber: string; description: string; unit?: string; notes?: string };

  if (!partNumber || !description) {
    res.status(400).json({ error: "partNumber and description are required" });
    return;
  }

  const [mat] = await db
    .insert(materialsTable)
    .values({ partNumber, description, unit: unit ?? null, notes: notes ?? null })
    .returning();

  res.status(201).json({ ...mat, id: String(mat.id) });
});

router.post("/materials/import", requireAuth, requireRole("admin", "logistic"), upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }

  const rows = await readXlsxBuffer(req.file.buffer);

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const row of rows) {
    const partNumber = String(row["Part Number"] ?? row["partNumber"] ?? row["PartNumber"] ?? row["part_number"] ?? "").trim();
    const description = String(row["Description"] ?? row["description"] ?? row["Описание"] ?? "").trim();
    const unit = String(row["Unit"] ?? row["unit"] ?? row["Единица"] ?? "").trim() || null;

    if (!partNumber || !description) {
      skipped++;
      continue;
    }

    try {
      await db
        .insert(materialsTable)
        .values({ partNumber, description, unit })
        .onConflictDoUpdate({
          target: materialsTable.partNumber,
          set: { description, unit, updatedAt: new Date() },
        });
      imported++;
    } catch (err) {
      errors.push(`${partNumber}: ${String(err)}`);
      skipped++;
    }
  }

  res.json({ imported, skipped, errors, message: `Imported ${imported} materials` });
});

router.get("/materials/export", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const rows = await db.select().from(materialsTable).orderBy(materialsTable.partNumber);

  const data = rows.map((m) => ({
    "Part Number": m.partNumber,
    "Description": m.description,
    "Unit": m.unit ?? "",
    "Notes": m.notes ?? "",
  }));

  const buffer = await writeXlsxBuffer(data, "Materials", [20, 40, 10, 30]);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="materials.xlsx"`);
  res.send(buffer);
});

router.get("/materials/:id", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [mat] = await db.select().from(materialsTable).where(eq(materialsTable.id, id));
  if (!mat) { res.status(404).json({ error: "Material not found" }); return; }

  res.json({ ...mat, id: String(mat.id) });
});

router.patch("/materials/:id", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { partNumber, description, unit, notes } = req.body as { partNumber?: string; description?: string; unit?: string; notes?: string };

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (partNumber !== undefined) updates.partNumber = partNumber;
  if (description !== undefined) updates.description = description;
  if (unit !== undefined) updates.unit = unit;
  if (notes !== undefined) updates.notes = notes;

  const [mat] = await db
    .update(materialsTable)
    .set(updates)
    .where(eq(materialsTable.id, id))
    .returning();

  if (!mat) { res.status(404).json({ error: "Material not found" }); return; }

  res.json({ ...mat, id: String(mat.id) });
});

router.delete("/materials/:id", requireAuth, requireRole("admin", "logistic"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.delete(materialsTable).where(eq(materialsTable.id, id));
  res.sendStatus(204);
});

export default router;
