import { pgTable, serial, integer, numeric, text, timestamp, unique } from "drizzle-orm/pg-core";
import { weeksTable } from "./weeks";
import { materialsTable } from "./materials";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const purchasingResponsesTable = pgTable(
  "purchasing_responses",
  {
    id: serial("id").primaryKey(),
    weekId: integer("week_id").notNull().references(() => weeksTable.id, { onDelete: "cascade" }),
    materialId: integer("material_id").notNull().references(() => materialsTable.id, { onDelete: "cascade" }),
    responseType: text("response_type").notNull(),
    quantity: numeric("quantity", { precision: 15, scale: 4 }),
    cwWeek: integer("cw_week"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    weekMaterialUnique: unique().on(table.weekId, table.materialId),
  })
);

export const insertPurchasingResponseSchema = createInsertSchema(purchasingResponsesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertPurchasingResponse = z.infer<typeof insertPurchasingResponseSchema>;
export type PurchasingResponse = typeof purchasingResponsesTable.$inferSelect;
