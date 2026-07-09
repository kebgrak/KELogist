import { describe, it, expect } from "vitest";
import { api } from "./helpers.js";

const adminPw = process.env.ADMIN_PASSWORD;
const logisticPw = process.env.LOGISTIC_PASSWORD;
const purchasingPw = process.env.PURCHASING_PASSWORD;

describe("POST /api/auth/login-by-password", () => {
  it("returns 200 + JWT token for admin password", async () => {
    if (!adminPw) throw new Error("ADMIN_PASSWORD secret is not set");
    const res = await api.post("/api/auth/login-by-password").send({ password: adminPw });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("token");
    expect(typeof res.body.token).toBe("string");
    expect(res.body.user).toMatchObject({ username: "admin", role: "admin" });
  });

  it("returns 200 + JWT token for logistic password", async () => {
    if (!logisticPw) throw new Error("LOGISTIC_PASSWORD secret is not set");
    const res = await api.post("/api/auth/login-by-password").send({ password: logisticPw });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user).toMatchObject({ username: "logistic", role: "logistic" });
  });

  it("returns 200 + JWT token for purchasing password", async () => {
    if (!purchasingPw) throw new Error("PURCHASING_PASSWORD secret is not set");
    const res = await api.post("/api/auth/login-by-password").send({ password: purchasingPw });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user).toMatchObject({ username: "purchasing", role: "purchasing" });
  });

  it("returns 401 for a wrong password", async () => {
    const res = await api
      .post("/api/auth/login-by-password")
      .send({ password: "definitely-not-the-right-password-xyzzy" });
    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 400 when password is missing from the body", async () => {
    const res = await api.post("/api/auth/login-by-password").send({});
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 400 when password is an empty string", async () => {
    const res = await api.post("/api/auth/login-by-password").send({ password: "" });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("rejects a valid JWT supplied as a query param (no bearer header)", async () => {
    if (!adminPw) throw new Error("ADMIN_PASSWORD secret is not set");
    // First obtain a real token via normal login
    const loginRes = await api.post("/api/auth/login-by-password").send({ password: adminPw });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.token as string;

    // Now attempt to use it via ?token=... without Authorization header
    const res = await api.get(`/api/auth/me?token=${token}`);
    expect(res.status).toBe(401);
  });

  it("accepts a valid JWT in the Authorization header", async () => {
    if (!adminPw) throw new Error("ADMIN_PASSWORD secret is not set");
    const loginRes = await api.post("/api/auth/login-by-password").send({ password: adminPw });
    const token = loginRes.body.token as string;
    const res = await api.get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
  });
});
