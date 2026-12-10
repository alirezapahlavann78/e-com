/**
 * Runs the bundled PostgreSQL server in the background, so no terminal has to
 * stay open while you work.
 *
 *   pnpm db:start    # start detached, wait until the server accepts queries
 *   pnpm db:status   # accepting queries / starting up / stopped, plus log path
 *   pnpm db:stop     # stop it (and remove the pid file)
 *
 * `pnpm db:local` still exists for the foreground case; this script simply
 * spawns the same `dev-postgres.mjs` with its output redirected to
 * `.pgdata/postgres.log` and remembers the pid in `.pgdata/daemon.pid`.
 *
 * Readiness means `SELECT 1` succeeds — a TCP connect is not enough: a cluster
 * that is still in crash recovery accepts connections and then answers
 * `57P03 the database system is starting up`.
 */
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnv } from "./load-env.mjs";

loadEnv();

const here = dirname(fileURLToPath(import.meta.url));
const dbRoot = join(here, "..");
const dataDir = process.env.PG_DATA_DIR ?? join(dbRoot, ".pgdata");
const port = Number(process.env.PG_PORT ?? 55432);
const database = process.env.PG_DATABASE ?? "ecom_melo";
const user = process.env.PG_USER ?? "postgres";
const password = process.env.PG_PASSWORD ?? "postgres";
// Logs and the pid file live next to the cluster, never inside it: writing them
// into `.pgdata` before the first start would make `initdb` refuse the directory
// ("exists but is not empty") on a fresh checkout.
const logsDir = process.env.PG_LOGS_DIR ?? join(dbRoot, ".pglogs");
const pidFile = join(logsDir, "daemon.pid");
const logFile = join(logsDir, "postgres.log");
const command = process.argv[2] ?? "status";
const adminUrl = `postgresql://${user}:${password}@127.0.0.1:${port}/postgres`;

const isPortOpen = (timeout = 800) =>
  new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const finish = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeout);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });

/** "ready" (queries work) | "starting" (listening, still recovering) | "down" */
async function probe() {
  const client = new pg.Client({ connectionString: adminUrl, connectionTimeoutMillis: 1_500 });
  try {
    await client.connect();
    await client.query("SELECT 1");
    await client.end();
    return "ready";
  } catch (error) {
    try {
      await client.end();
    } catch {
      /* already closed */
    }
    const code = error?.code ?? "";
    if (code === "57P03" || code === "57P01" || code.startsWith("08") || /starting up|recovery/i.test(error?.message ?? "")) {
      return "starting";
    }
    return "down";
  }
}

const readPid = () => {
  if (!existsSync(pidFile)) return null;
  const pid = Number(readFileSync(pidFile, "utf8").trim());
  return Number.isInteger(pid) && pid > 0 ? pid : null;
};

const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const logTail = (lines = 15) => {
  if (!existsSync(logFile)) return [];
  return readFileSync(logFile, "utf8").trimEnd().split(/\r?\n/).slice(-lines);
};

async function waitUntilReady(watchPid, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  let announced = false;
  while (Date.now() < deadline) {
    if (watchPid && !isAlive(watchPid)) return "dead";
    const state = await probe();
    if (state === "ready") return "ready";
    if (state === "starting" && !announced) {
      console.log("… server is in startup/recovery, waiting for it to accept queries");
      announced = true;
    }
    await new Promise((resolve) => setTimeout(resolve, 700));
  }
  return "timeout";
}

function failWithLog(message) {
  console.error(`✖ ${message}`);
  const tail = logTail();
  if (tail.length) {
    console.error(`  Last lines of ${logFile}:`);
    for (const line of tail) console.error(`  ${line}`);
  }
  console.error("\n  Fall back to Docker if the bundled server keeps failing:");
  console.error("    docker compose -f infra/docker-compose.yml up -d");
}

async function start() {
  const state = await probe();
  if (state === "ready") {
    console.log(`✔ PostgreSQL already accepting queries on 127.0.0.1:${port}/${database}`);
    return;
  }
  if (state === "starting") {
    const result = await waitUntilReady(readPid());
    if (result === "ready") {
      console.log(`✔ PostgreSQL ready on postgresql://${user}:***@127.0.0.1:${port}/${database}`);
      return;
    }
    failWithLog("a PostgreSQL server is starting but did not become ready in time");
    process.exit(1);
  }

  mkdirSync(logsDir, { recursive: true });
  const log = openSync(logFile, "a");
  const entry = process.env.PG_DAEMON_ENTRY ?? join(here, "dev-postgres.mjs");
  const child = spawn(process.execPath, [entry], {
    cwd: dbRoot,
    detached: true,
    stdio: ["ignore", log, log],
    env: process.env,
  });
  child.unref();
  closeSync(log);
  writeFileSync(pidFile, `${child.pid}\n`);

  process.stdout.write(`… starting PostgreSQL on 127.0.0.1:${port} (log: ${logFile})\n`);
  const result = await waitUntilReady(child.pid);
  if (result !== "ready") {
    failWithLog(
      result === "dead" ? "the PostgreSQL process exited during startup" : "PostgreSQL did not accept queries in time",
    );
    process.exit(1);
  }

  console.log(`✔ PostgreSQL ready on postgresql://${user}:***@127.0.0.1:${port}/${database}`);
  console.log("  Stop it later with: pnpm db:stop");
}

async function stop() {
  const pid = readPid();
  const state = pid ? "unknown" : await probe();

  if (!pid) {
    rmSync(pidFile, { force: true });
    console.log(
      state === "down"
        ? "✔ PostgreSQL is not running"
        : `• something else is serving 127.0.0.1:${port} (started manually with pnpm db:local?) — stop it in its own terminal`,
    );
    return;
  }

  if (process.platform === "win32") {
    // Windows has no signal-based shutdown for detached processes.
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      process.kill(-pid, "SIGTERM"); // whole process group: node + postgres
    } catch {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        /* already gone */
      }
    }
  }

  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (!(await isPortOpen())) {
      rmSync(pidFile, { force: true });
      console.log("✔ PostgreSQL stopped");
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  if (process.platform === "win32") {
    // taskkill /T already took the whole tree down; the port usually frees up
    // right after. Report rather than pretend everything is fine.
    rmSync(pidFile, { force: true });
    console.warn("⚠ server tree killed, but the port is still busy — check Task Manager for a lingering postgres.exe");
    return;
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    /* already gone */
  }
  rmSync(pidFile, { force: true });
  console.warn(`⚠ forced shutdown of pid ${pid}; the cluster may need recovery on the next start`);
}

async function status() {
  const pid = readPid();
  const state = await probe();
  const rows = [
    ["port", `127.0.0.1:${port}`],
    ["database", database],
    ["queries", state === "ready" ? "accepting" : state === "starting" ? "starting up (recovery)" : "not accepting"],
    ["daemon", pid ? `pid ${pid}${isAlive(pid) ? " (alive)" : " (dead)"}` : "— (not started with db:start)"],
    ["data dir", dataDir],
    ["pid file", pidFile],
    ["log", logFile],
  ];
  for (const [key, value] of rows) console.log(`${key.padEnd(10)} ${value}`);
  if (state !== "ready") console.log("\nStart it with: pnpm db:start   (or pnpm db:local in its own terminal)");
}

const commands = { start, stop, status };
const run = commands[command];
if (!run) {
  console.error(`Unknown command "${command}". Use: start | stop | status`);
  process.exit(1);
}
await run();
