import bcrypt from "bcryptjs";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

async function main() {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    console.error("ADMIN_PASSWORD is not set. Add it as a Secret before running this script.");
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.username, "admin"));

  if (existing) {
    await db.update(usersTable).set({ passwordHash: hash, updatedAt: new Date() }).where(eq(usersTable.id, existing.id));
    console.log("Updated password for existing admin user.");
  } else {
    await db.insert(usersTable).values({ username: "admin", passwordHash: hash });
    console.log("Created admin user.");
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
