import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { api, loginAs } from "./helpers.js";
import { db, weeksTable } from "@workspace/db";
import { eq } from "drizzle-orm";

let adminToken: string;
let testWeekId: number | null = null;

const TEST_WEEK_LABEL = "__vitest-summary-export__";

beforeAll(async () => {
  const adminPw = process.env.ADMIN_PASSWORD;
  if (!adminPw) throw new Error("ADMIN_PASSWORD secret is not set");
  adminToken = await loginAs(adminPw);

  // Create a throwaway active week — clean up any leftover from a previous run first.
  await db.delete(weeksTable).where(eq(weeksTable.label, TEST_WEEK_LABEL));
  const [week] = await db
    .insert(weeksTable)
    .values({ label: TEST_WEEK_LABEL, status: "active", startDate: new Date() })
    .returning();
  testWeekId = week.id;
});

afterAll(async () => {
  await db.delete(weeksTable).where(eq(weeksTable.label, TEST_WEEK_LABEL));
});

describe("GET /api/summary/:weekId/export", () => {
  it("returns 401 when no auth token is provided", async () => {
    const res = await api.get("/api/summary/1/export");
    expect(res.status).toBe(401);
  });

  it("returns 404 for a non-existent week id", async () => {
    const res = await api
      .get("/api/summary/999999999/export")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });

  it("returns 200 with xlsx content-type for a valid week", async () => {
    if (testWeekId === null) throw new Error("Test week was not created");
    const res = await api
      .get(`/api/summary/${testWeekId}/export`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/spreadsheetml/);
    expect(res.headers["content-disposition"]).toMatch(/attachment/);
    // Response body should be non-empty binary data
    expect(res.body).toBeDefined();
  });

  it("filename includes the week's calendar-week label", async () => {
    if (testWeekId === null) throw new Error("Test week was not created");
    const res = await api
      .get(`/api/summary/${testWeekId}/export`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain(TEST_WEEK_LABEL);
  });
});

describe("GET /api/summary/:weekId/at-risk-export", () => {
  it("returns 401 when no auth token is provided", async () => {
    const res = await api.get("/api/summary/1/at-risk-export");
    expect(res.status).toBe(401);
  });

  it("returns 404 for a non-existent week id", async () => {
    const res = await api
      .get("/api/summary/999999999/at-risk-export")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });

  it("returns 200 with xlsx content-type and a filename including the calendar-week label", async () => {
    if (testWeekId === null) throw new Error("Test week was not created");
    const res = await api
      .get(`/api/summary/${testWeekId}/at-risk-export`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/spreadsheetml/);
    expect(res.headers["content-disposition"]).toMatch(/attachment/);
    expect(res.headers["content-disposition"]).toContain(TEST_WEEK_LABEL);
    expect(res.body).toBeDefined();
  });
});
