/**
 * Starts a throwaway local PostgreSQL server (binaries shipped through npm via
 * `embedded-postgres`) so the stack can run without Docker.
 *
 *   pnpm db:local          # start on PG_PORT (default 55432), data in .pgdata/
 *   pnpm db:local:fresh    # delete the cluster first and re-initdb (UTF8)
 *
 * The cluster is initialised with `--encoding=UTF8 --locale=C` so Persian text
 * works on every platform. Windows would otherwise inherit the ANSI code page
 * (WIN1252) and reject Persian inserts with `22P05`.
 */
import EmbeddedPostgres from "embedded-postgres";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnv } from "./load-env.mjs";

loadEnv();

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.PG_DATA_DIR ?? join(here, "..", ".pgdata");
const port = Number(process.env.PG_PORT ?? 55432);
const user = process.env.PG_USER ?? "postgres";
const password = process.env.PG_PASSWORD ?? "postgres";
const database = process.env.PG_DATABASE ?? "ecom_melo";
const fresh = process.argv.includes("--fresh");
const logsDir = process.env.PG_LOGS_DIR ?? join(dirname(dataDir), ".pglogs");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const pidAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

function killPidTree(pid) {
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      /* already gone */
    }
  }
}

const readPidFile = (file) => {
  try {
    const pid = Number(readFileSync(file, "utf8").split(/\r?\n/)[0].trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
};

/**
 * Deletes (or at least moves aside) the cluster directory.
 *
 * Windows refuses to delete a directory while `postgres.exe` — or the antivirus
 * scanning it — still holds a handle, which surfaces as `ENOTEMPTY`/`EPERM`.
 */
function removeClusterDir(dir) {
  const attempt = () => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });

  try {
    attempt();
    return existsSync(dir) ? "retry" : "removed";
  } catch {
    /* fall through */
  }
  if (!existsSync(dir)) return "removed";

  // Read-only attributes (files restored from archives) also block deletion.
  clearReadOnlyAttributes(dir);
  try {
    attempt();
    return existsSync(dir) ? "retry" : "removed";
  } catch {
    /* fall through */
  }
  if (!existsSync(dir)) return "removed";

  // A locked cluster cannot be deleted, but the project can still start fresh.
  const aside = `${dir}.stale-${Date.now()}`;
  try {
    renameSync(dir, aside);
    return `renamed:${aside}`;
  } catch {
    return "failed";
  }
}

function clearReadOnlyAttributes(dir) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (process.platform === "win32") {
      try {
        chmodSync(dir, 0o777);
      } catch {
        /* ignore */
      }
    }
    return;
  }
  for (const entry of entries) {
    const target = join(dir, entry.name);
    try {
      chmodSync(target, 0o666);
    } catch {
      /* ignore */
    }
    if (entry.isDirectory()) clearReadOnlyAttributes(target);
  }
}

/** Stops a server that is still running from this cluster / this project. */
async function stopStrayServer() {
  const daemonPid = readPidFile(join(logsDir, "daemon.pid"));
  const postmasterPid = readPidFile(join(dataDir, "postmaster.pid"));
  // Never kill our own process — nor the daemon that spawned us: when the daemon
  // runs `start --fresh`, the pid file already contains *its* pid.
  const targets = [...new Set([daemonPid, postmasterPid].filter((pid) => pid && pid !== process.pid && pid !== process.ppid))].filter(
    pidAlive,
  );

  if (!targets.length) return;
  console.log(`… stopping PostgreSQL still running from this cluster (pid ${targets.join(", ")})`);
  for (const pid of targets) killPidTree(pid);

  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline && targets.some(pidAlive)) await sleep(300);
}

if (fresh) {
  await stopStrayServer();
  let result = removeClusterDir(dataDir);
  if (result === "retry") {
    await sleep(1_500);
    result = removeClusterDir(dataDir);
  }
  if (result === "failed") {
    throw new Error(
      [
        `Could not delete the cluster directory ${dataDir}.`,
        "A process (usually a running postgres.exe or an antivirus scanner) still holds files in it.",
        "",
        "Try in order:",
        "  pnpm db:stop",
        "  Get-Process postgres -ErrorAction SilentlyContinue | Stop-Process -Force    # PowerShell",
        "  close every terminal that ran pnpm db:local / pnpm db:start, then retry",
        "",
        "Or start from a different folder without touching the locked one:",
        '  $env:PG_DATA_DIR="$env:TEMP\\ecom-pg"; pnpm db:local',
      ].join("\n"),
    );
  }
  if (result.startsWith("renamed:")) {
    console.warn(`⚠ the old cluster was locked; moved it to ${result.slice("renamed:".length)} and starting a new one`);
  } else {
    console.log(`✔ removed existing cluster at ${dataDir}`);
  }
}

mkdirSync(dataDir, { recursive: true });

const instance = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

await instance.initialise().catch(() => undefined);
await instance.start();

const admin = new pg.Client({
  connectionString: `postgresql://${user}:${password}@127.0.0.1:${port}/postgres`,
  options: "-c client_encoding=UTF8",
});
await admin.connect();
const existing = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
if (!existing.rowCount) await admin.query(`CREATE DATABASE "${database}" WITH ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'`);

const encoding = await admin.query("SELECT pg_encoding_to_char(encoding) AS encoding FROM pg_database WHERE datname = $1", [database]);
const serverEncoding = await admin.query("SHOW server_encoding");
await admin.end();

console.log(
  `✔ PostgreSQL ready on postgresql://${user}:${password}@127.0.0.1:${port}/${database} (db encoding: ${encoding.rows[0]?.encoding})`,
);

const dbEncoding = encoding.rows[0]?.encoding ?? "unknown";
if (!["UTF8", "SQL_ASCII"].includes(dbEncoding)) {
  console.warn(
    [
      "",
      `⚠ The database "${database}" uses encoding ${dbEncoding}, so Persian text will fail with 22P05.`,
      "  Fix it with either:",
      "    pnpm db:reset          # recreate the database as UTF8",
      "    pnpm db:local:fresh    # recreate the whole cluster as UTF8 (drops local data)",
      "",
    ].join("\n"),
  );
}
if (!["UTF8", "SQL_ASCII"].includes(serverEncoding.rows[0]?.server_encoding ?? "UTF8")) {
  console.warn(`⚠ cluster encoding is ${serverEncoding.rows[0]?.server_encoding}; run pnpm db:local:fresh for a clean UTF8 cluster.`);
}

const shutdown = async () => {
  await instance.stop().catch(() => undefined);
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => undefined, 1 << 30);
