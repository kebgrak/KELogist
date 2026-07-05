import bcrypt from "bcryptjs";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const SEED_USERS = [
  { username: "admin", envKey: "ADMIN_PASSWORD" },
  { username: "logistic", envKey: "LOGISTIC_PASSWORD" },
  { username: "purchasing", envKey: "PURCHASING_PASSWORD" },
] as const;

async function main() {
  for (const { username, envKey } of SEED_USERS) {
    const password = process.env[envKey];
    if (!password) {
      console.error(`${envKey} is not set. Add it as a Secret before running this script. Skipping ${username}.`);
      continue;
    }

    const hash = await bcrypt.hash(password, 12);
    const [existing] = await db.select().from(usersTable).where(eq(usersTable.username, username));

    if (existing) {
      await db.update(usersTable).set({ passwordHash: hash, updatedAt: new Date() }).where(eq(usersTable.id, existing.id));
      console.log(`Updated password for existing ${username} user.`);
    } else {
      await db.insert(usersTable).values({ username, passwordHash: hash });
      console.log(`Created ${username} user.`);
    }
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
