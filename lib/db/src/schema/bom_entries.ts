import { pgTable, serial, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { productsTable } from "./products";
import { materialsTable } from "./materials";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const bomEntriesTable = pgTable("bom_entries", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => productsTable.id, { onDelete: "cascade" }),
  materialId: integer("material_id").notNull().references(() => materialsTable.id, { onDelete: "restrict" }),
  quantity: numeric("quantity", { precision: 15, scale: 4 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertBomEntrySchema = createInsertSchema(bomEntriesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertBomEntry = z.infer<typeof insertBomEntrySchema>;
export type BomEntry = typeof bomEntriesTable.$inferSelect;
