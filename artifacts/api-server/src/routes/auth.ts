import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { signToken, requireAuth, requireAdmin } from "../middlewares/auth";
import type { JwtPayload } from "../middlewares/auth";
import type { Request } from "express";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_LOGIN_ATTEMPTS = 10;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || now > record.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOCKOUT_DURATION_MS });
    return true;
  }
  if (record.count >= MAX_LOGIN_ATTEMPTS) return false;
  record.count++;
  return true;
}

router.post("/auth/login-by-password", async (req, res): Promise<void> => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  if (!checkLoginRateLimit(ip)) {
    res.status(429).json({ error: "Too many login attempts. Please try again later." });
    return;
  }

  const { password } = req.body as { password?: string };
  if (!password) {
    res.status(400).json({ error: "Password is required" });
    return;
  }

  const users = await db.select().from(usersTable).orderBy(usersTable.id);
  for (const user of users) {
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (valid) {
      loginAttempts.delete(ip);
      const role = user.username;
      const token = signToken({ userId: user.id, username: user.username, role });
      logger.info({ userId: user.id, username: user.username }, "Login via password");
      res.json({ token, user: { id: String(user.id), username: user.username, role } });
      return;
    }
  }

  res.status(401).json({ error: "Invalid password" });
});

router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const payload = (req as Request & { user: JwtPayload }).user;
  res.json({ id: String(payload.userId), username: payload.username, role: payload.role });
});

router.post("/auth/change-password", requireAuth, async (req, res): Promise<void> => {
  const payload = (req as Request & { user: JwtPayload }).user;
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };

  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: "Both current and new password are required" });
    return;
  }

  if (newPassword.length < 8) {
    res.status(400).json({ error: "New password must be at least 8 characters" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, payload.userId));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  if (user.username === "admin") {
    res.status(403).json({ error: "The admin password can only be changed via Replit Secrets (ADMIN_PASSWORD)" });
    return;
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) { res.status(400).json({ error: "Current password is incorrect" }); return; }

  const hash = await bcrypt.hash(newPassword, 12);
  await db.update(usersTable).set({ passwordHash: hash, updatedAt: new Date() }).where(eq(usersTable.id, payload.userId));
  logger.info({ userId: payload.userId }, "Password changed");
  res.json({ message: "Password changed successfully" });
});

router.get("/admin/users", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  const users = await db
    .select({ id: usersTable.id, username: usersTable.username })
    .from(usersTable)
    .orderBy(usersTable.id);
  res.json(users.map(u => ({ id: String(u.id), username: u.username })));
});

router.put("/admin/users/:id/password", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid user id" }); return; }

  const { newPassword } = req.body as { newPassword?: string };
  if (!newPassword || newPassword.length < 8) {
    res.status(400).json({ error: "New password must be at least 8 characters" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  if (user.username === "admin") {
    res.status(403).json({ error: "The admin password can only be changed via Replit Secrets (ADMIN_PASSWORD)" });
    return;
  }

  const hash = await bcrypt.hash(newPassword, 12);
  await db.update(usersTable).set({ passwordHash: hash, updatedAt: new Date() }).where(eq(usersTable.id, id));
  logger.info({ targetUserId: id, targetUsername: user.username }, "Admin changed user password");
  res.json({ message: `Password for ${user.username} updated successfully` });
});

export default router;
