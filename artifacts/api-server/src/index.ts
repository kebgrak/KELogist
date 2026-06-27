process.env["TZ"] = "Europe/Sofia";

import app from "./app";
import { logger } from "./lib/logger";
import cron from "node-cron";
import { db, inventoryItemsTable, weeksTable, eq } from "@workspace/db";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});

cron.schedule(
  "0 22 * * 0",
  async () => {
    try {
      const [activeWeek] = await db
        .select()
        .from(weeksTable)
        .where(eq(weeksTable.status, "active"))
        .limit(1);

      if (!activeWeek) {
        logger.info("Sunday auto-reset: no active week found, skipping");
        return;
      }

      const result = await db
        .delete(inventoryItemsTable)
        .where(eq(inventoryItemsTable.weekId, activeWeek.id));

      logger.info({ weekId: activeWeek.id, weekLabel: activeWeek.label }, "Sunday auto-reset: inventory items cleared for active week");
    } catch (err) {
      logger.error({ err }, "Sunday auto-reset failed");
    }
  },
  { timezone: "Europe/Sofia" },
);
