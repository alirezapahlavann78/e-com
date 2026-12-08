/**
 * Runs the bundled PostgreSQL server in the background, so no terminal has to
 * stay open while you work.
 *
 *   pnpm db:start    # start detached, wait until the port accepts connections
 *   pnpm db:status   # is it running? where is the log?
 *   pnpm db:stop     # stop it (and remove the pid file)
 *
 * `pnpm db:local` still exists for the foreground case; this script simply
 * spawns the same `dev-postgres.mjs` with its output redirected to
 * `.pgdata/postgres.log` and remembers the pid in `.pgdata/daemon.pid`.
 */
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "./load-env.mjs";

loadEnv();

const here = dirname(fileURLToPath(import.meta.url));
const dbRoot = join(here, "..");
const dataDir = process.env.PG_DATA_DIR ?? join(dbRoot, ".pgdata");
const port = Number(process.env.PG_PORT ?? 55432);
const database = process.env.PG_DATABASE ?? "ecom_melo";
const pidFile = join(dataDir, "daemon.pid");
const logFile = join(dataDir, "postgres.log");
const command = process.argv[2] ?? "status";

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

async function start() {
  if (await isPortOpen()) {
    console.log(`✔ PostgreSQL already listening on 127.0.0.1:${port}/${database}`);
    return;
  }

  mkdirSync(dataDir, { recursive: true });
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
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (await isPortOpen()) {
      console.log(`✔ PostgreSQL ready on postgresql://postgres:postgres@127.0.0.1:${port}/${database}`);
      console.log("  Stop it later with: pnpm db:stop");
      return;
    }
    if (!isAlive(child.pid)) break;
    await new Promise((resolve) => setTimeout(resolve, 600));
  }

  console.error(`✖ PostgreSQL did not start. Last lines of ${logFile}:`);
  if (existsSync(logFile)) {
    const lines = readFileSync(logFile, "utf8").trimEnd().split(/\r?\n/);
    for (const line of lines.slice(-15)) console.error(`  ${line}`);
  }
  console.error("\n  Fall back to Docker if the bundled server keeps failing:");
  console.error("    docker compose -f infra/docker-compose.yml up -d");
  process.exit(1);
}

async function stop() {
  const pid = readPid();
  const running = await isPortOpen();

  if (!pid) {
    rmSync(pidFile, { force: true });
    console.log(
      running
        ? `• something else is already serving 127.0.0.1:${port} (started manually with pnpm db:local?) — stop it in its own terminal`
        : `✔ PostgreSQL is not running`,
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

  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      /* already gone */
    }
  }
  rmSync(pidFile, { force: true });
  console.warn(`⚠ forced shutdown of pid ${pid}; the port may take a moment to free up`);
}

async function status() {
  const pid = readPid();
  const running = await isPortOpen();
  const rows = [
    ["port", `127.0.0.1:${port}`],
    ["database", database],
    ["listening", running ? "yes" : "no"],
    ["pid file", pid ? `${pid}${isAlive(pid) ? " (alive)" : " (dead)"}` : "—"],
    ["data dir", dataDir],
    ["log", logFile],
  ];
  for (const [key, value] of rows) console.log(`${key.padEnd(10)} ${value}`);
  if (!running) console.log("\nStart it with: pnpm db:start   (or pnpm db:local in its own terminal)");
}

const commands = { start, stop, status };
const run = commands[command];
if (!run) {
  console.error(`Unknown command "${command}". Use: start | stop | status`);
  process.exit(1);
}
await run();
