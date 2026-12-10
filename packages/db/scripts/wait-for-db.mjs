/**
 * Waits until PostgreSQL accepts queries.
 *
 * Two different situations look like "no database" from a client:
 *
 *  1. nothing is listening (ECONNREFUSED) — the server is simply not running;
 *  2. the server is listening but still performing startup/crash recovery and
 *     answers every connection with `57P03 the database system is starting up`
 *     (typical right after `pnpm db:start` on a cluster that was force-killed,
 *     or right after boot on Windows).
 *
 * Case 2 is worth waiting for; case 1 is not, so it fails fast unless the caller
 * opts in with `retryOnRefused`.
 *
 * CLI: `node scripts/wait-for-db.mjs [--timeout=90]` uses DATABASE_URL.
 */
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnv } from "./load-env.mjs";

const RETRYABLE_MESSAGE = /starting up|not yet accepting connections|the database system is|recovery/i;

const isRetryable = (error, retryOnRefused) => {
  const code = error?.code ?? "";
  if (code === "57P03" || code === "57P01") return true; // starting up / admin shutdown
  if (code.startsWith("08")) return true; // connection exception class
  if (retryOnRefused && (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "ETIMEDOUT")) return true;
  return RETRYABLE_MESSAGE.test(error?.message ?? "");
};

/**
 * @param {string} connectionString
 * @param {{ timeoutMs?: number, pollMs?: number, label?: string, retryOnRefused?: boolean, quiet?: boolean }} [options]
 * @returns {Promise<void>} resolves once `SELECT 1` succeeds
 */
export async function waitForDatabase(connectionString, options = {}) {
  const timeoutMs = options.timeoutMs ?? 90_000;
  const pollMs = options.pollMs ?? 500;
  const label = options.label ?? "PostgreSQL";
  const quiet = options.quiet ?? false;
  const deadline = Date.now() + timeoutMs;

  let lastError;
  let announced = false;

  while (Date.now() < deadline) {
    const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5_000, options: "-c client_encoding=UTF8" });
    try {
      await client.connect();
      await client.query("SELECT 1");
      await client.end();
      if (announced && !quiet) console.log(`✔ ${label} is accepting connections`);
      return;
    } catch (error) {
      lastError = error;
      try {
        await client.end();
      } catch {
        /* already closed */
      }
      if (!isRetryable(error, options.retryOnRefused)) throw error;
      if (!announced && !quiet) {
        console.log(`… ${label} is starting up (${error.message}); waiting for it to finish recovery`);
        announced = true;
      }
      await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
  }

  const error = new Error(
    `${label} did not accept queries within ${Math.round(timeoutMs / 1000)}s (last error: ${lastError?.message ?? "timeout"})`,
  );
  error.code = "DB_WAIT_TIMEOUT";
  error.cause = lastError;
  throw error;
}

const isCli = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isCli) {
  loadEnv();
  const timeoutArg = process.argv.find((arg) => arg.startsWith("--timeout="));
  const timeoutMs = timeoutArg ? Number(timeoutArg.split("=")[1]) * 1000 : 90_000;
  const url = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:55432/ecom_melo";
  try {
    await waitForDatabase(url, { timeoutMs });
  } catch (error) {
    console.error(`\n✖ ${error.message}\n`);
    if (error.code !== "DB_WAIT_TIMEOUT") {
      console.error(
        [
          "  The database is not reachable.",
          "",
          "  Start it with:",
          "    pnpm db:start                                   # bundled Postgres in the background (pnpm db:stop to stop it)",
          "    pnpm db:local                                   # same server, foreground (keep the terminal open)",
          "    docker compose -f infra/docker-compose.yml up -d # Docker Postgres on 5432",
          "",
        ].join("\n"),
      );
    }
    process.exit(1);
  }
}
