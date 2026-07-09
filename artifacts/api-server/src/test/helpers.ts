import ExcelJS from "exceljs";
import supertest from "supertest";
import app from "../app.js";

export const api = supertest(app);

/** Login with the given password and return the Bearer token. Throws on failure. */
export async function loginAs(password: string): Promise<string> {
  const res = await api.post("/api/auth/login-by-password").send({ password });
  if (res.status !== 200 || !res.body.token) {
    throw new Error(
      `Login failed (status ${res.status}): ${JSON.stringify(res.body)}`,
    );
  }
  return res.body.token as string;
}

/** Build an in-memory xlsx Buffer with the inventory (File 5) column layout. */
export async function makeInventoryExcel(
  rows: Array<{ partNumber: string; quantity: number }>,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Inventory");
  ws.addRow(["Part Number", "Quantity"]);
  for (const r of rows) ws.addRow([r.partNumber, r.quantity]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Build an in-memory xlsx Buffer with the orders (File 1B) column layout. */
export async function makeOrdersExcel(
  rows: Array<{ productCode: string; quantity: number }>,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Orders");
  ws.addRow(["Product Code", "Quantity"]);
  for (const r of rows) ws.addRow([r.productCode, r.quantity]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Build a minimal xlsx Buffer with no recognised columns (bad format). */
export async function makeBadExcel(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  ws.addRow(["Foo", "Bar"]);
  ws.addRow(["a", "b"]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
