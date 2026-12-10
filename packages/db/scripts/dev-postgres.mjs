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
import { activeDataDir, dbRoot, logsDir, newClusterDir, setActiveDataDir } from "./paths.mjs";

loadEnv();

const port = Number(process.env.PG_PORT ?? 55432);
const user = process.env.PG_USER ?? "postgres";
const password = process.env.PG_PASSWORD ?? "postgres";
const database = process.env.PG_DATABASE ?? "ecom_melo";
const fresh = process.argv.includes("--fresh");
let dataDir = activeDataDir();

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
 * Best-effort removal of a cluster directory.
 *
 * Windows refuses to delete a directory while `postgres.exe` — or the antivirus
 * scanning it — still holds a handle (`ENOTEMPTY`/`EPERM`). Failing here is not
 * fatal any more: `--fresh` simply starts a new cluster in another directory and
 * leaves the old one behind.
 */
function tryRemoveClusterDir(dir) {
  const attempt = () => rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
  try {
    attempt();
    return existsSync(dir) ? "locked" : "removed";
  } catch {
    /* try harder below */
  }
  if (!existsSync(dir)) return "removed";
  clearReadOnlyAttributes(dir);
  try {
    attempt();
    return existsSync(dir) ? "locked" : "removed";
  } catch {
    return "locked";
  }
}

function clearReadOnlyAttributes(dir) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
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
async function stopStrayServer(dir) {
  const daemonPid = readPidFile(join(logsDir(), "daemon.pid"));
  const postmasterPid = readPidFile(join(dir, "postmaster.pid"));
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
  const previous = dataDir;
  await stopStrayServer(previous);

  // Never delete in place on Windows: a stale postgres.exe can hold the folder
  // for minutes and `rmSync`/`renameSync` both fail. Start a new cluster instead
  // and remember it for the following commands.
  dataDir = newClusterDir();
  setActiveDataDir(dataDir);
  console.log(`✔ new cluster directory: ${dataDir}`);

  const removal = tryRemoveClusterDir(previous);
  if (removal === "removed") {
    console.log(`✔ removed the previous cluster at ${previous}`);
  } else if (existsSync(previous) && previous !== dataDir) {
    console.warn(
      `⚠ kept the previous cluster at ${previous} (locked by another process, safe to delete later)`,
    );
  }
}

/** Removes clusters left behind by earlier `--fresh` runs when they are free. */
function cleanupStaleClusters(activeDir) {
  let entries = [];
  try {
    entries = readdirSync(dbRoot, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith(".pgdata-")) continue;
    const full = join(dbRoot, entry.name);
    if (full === activeDir) continue;
    if (tryRemoveClusterDir(full) === "removed") console.log(`✔ removed stale cluster ${entry.name}`);
  }
}

if (!fresh) cleanupStaleClusters(dataDir);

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
