/**
 * Vitest global setup — runs before every test file.
 * Validates that the environment variables required by the app are present so
 * tests fail fast with a clear message instead of a cryptic runtime error.
 */
const required = ["DATABASE_URL", "SESSION_SECRET"];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(
      `Missing required env var "${key}". Make sure all Replit Secrets are set before running tests.`,
    );
  }
}
