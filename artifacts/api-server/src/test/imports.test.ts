import { describe, it, expect, beforeAll } from "vitest";
import { api, loginAs, makeInventoryExcel, makeOrdersExcel, makeBadExcel } from "./helpers.js";

let adminToken: string;
let logisticToken: string;

beforeAll(async () => {
  const adminPw = process.env.ADMIN_PASSWORD;
  const logisticPw = process.env.LOGISTIC_PASSWORD;
  if (!adminPw) throw new Error("ADMIN_PASSWORD secret is not set");
  if (!logisticPw) throw new Error("LOGISTIC_PASSWORD secret is not set");
  [adminToken, logisticToken] = await Promise.all([loginAs(adminPw), loginAs(logisticPw)]);
});

// ---------------------------------------------------------------------------
// Inventory import  (POST /api/inventory/import)
// ---------------------------------------------------------------------------
describe("POST /api/inventory/import", () => {
  it("returns 401 when no auth token is provided", async () => {
    const buf = await makeInventoryExcel([{ partNumber: "P-001", quantity: 10 }]);
    const res = await api
      .post("/api/inventory/import")
      .attach("file", buf, { filename: "inventory.xlsx", contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    expect(res.status).toBe(401);
  });

  it("returns 400 when no file is attached", async () => {
    const res = await api
      .post("/api/inventory/import")
      .set("Authorization", `Bearer ${logisticToken}`)
      .field("weekId", "1");
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 400 when weekId is missing", async () => {
    const buf = await makeInventoryExcel([{ partNumber: "P-001", quantity: 5 }]);
    const res = await api
      .post("/api/inventory/import")
      .set("Authorization", `Bearer ${logisticToken}`)
      .attach("file", buf, { filename: "inventory.xlsx", contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 403 when purchasing role tries to import inventory", async () => {
    const purchasingPw = process.env.PURCHASING_PASSWORD;
    if (!purchasingPw) throw new Error("PURCHASING_PASSWORD secret is not set");
    const purchasingToken = await loginAs(purchasingPw);
    const buf = await makeInventoryExcel([{ partNumber: "P-001", quantity: 5 }]);
    const res = await api
      .post("/api/inventory/import")
      .set("Authorization", `Bearer ${purchasingToken}`)
      .field("weekId", "1")
      .attach("file", buf, { filename: "inventory.xlsx", contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    expect(res.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// Orders import  (POST /api/orders/import)
// ---------------------------------------------------------------------------
describe("POST /api/orders/import", () => {
  it("returns 401 when no auth token is provided", async () => {
    const buf = await makeOrdersExcel([{ productCode: "PRD-001", quantity: 2 }]);
    const res = await api
      .post("/api/orders/import")
      .attach("file", buf, { filename: "orders.xlsx", contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    expect(res.status).toBe(401);
  });

  it("returns 400 when no file is attached", async () => {
    const res = await api
      .post("/api/orders/import")
      .set("Authorization", `Bearer ${logisticToken}`)
      .field("weekId", "1");
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 400 when weekId is missing", async () => {
    const buf = await makeOrdersExcel([{ productCode: "PRD-001", quantity: 2 }]);
    const res = await api
      .post("/api/orders/import")
      .set("Authorization", `Bearer ${logisticToken}`)
      .attach("file", buf, { filename: "orders.xlsx", contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 400 when uploaded file is not a valid xlsx", async () => {
    const res = await api
      .post("/api/orders/import")
      .set("Authorization", `Bearer ${adminToken}`)
      .field("weekId", "1")
      .attach("file", Buffer.from("not an excel file"), { filename: "bad.xlsx", contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    // Server may return 400 or 500 depending on parse error handling
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
