process.env["TZ"] = "Europe/Sofia";

import app from "./app";
import { logger } from "./lib/logger";
import cron from "node-cron";
import { db, inventoryItemsTable } from "@workspace/db";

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
      const result = await db.delete(inventoryItemsTable);
      logger.info({ result }, "Sunday auto-reset: all inventory items cleared");
    } catch (err) {
      logger.error({ err }, "Sunday auto-reset failed");
    }
  },
  { timezone: "Europe/Sofia" },
);
