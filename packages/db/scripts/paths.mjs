/**
 * Resolves the paths of the local (bundled) PostgreSQL cluster.
 *
 * The data directory is not always `packages/db/.pgdata`: on Windows a
 * directory that a lingering `postgres.exe` (or the antivirus) still has open
 * cannot be deleted *or* renamed, so `--fresh` creates a brand new directory and
 * records it in `.pglogs/data-dir`. Every script reads that pointer, which keeps
 * `db:start`, `db:stop`, `db:local` and `db:local:fresh` on the same cluster.
 *
 * Precedence: `PG_DATA_DIR` env var → `.pglogs/data-dir` → `.pgdata`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export const dbRoot = join(here, "..");

export const logsDir = () => process.env.PG_LOGS_DIR ?? join(dbRoot, ".pglogs");

export const pointerFile = () => join(logsDir(), "data-dir");

/** The cluster the project is currently using. */
export function activeDataDir() {
  const explicit = process.env.PG_DATA_DIR;
  if (explicit) return explicit;
  try {
    const stored = readFileSync(pointerFile(), "utf8").trim();
    if (stored) return stored;
  } catch {
    /* no pointer yet */
  }
  return join(dbRoot, ".pgdata");
}

/** Remembers a new cluster for the next commands (`db:start`, `db:stop`, …). */
export function setActiveDataDir(dir) {
  mkdirSync(logsDir(), { recursive: true });
  writeFileSync(pointerFile(), `${dir}\n`);
}

/** A fresh, unused cluster directory next to the project's default one. */
export function newClusterDir() {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "").replace("T", "-");
  let candidate = join(dbRoot, `.pgdata-${stamp}`);
  let suffix = 1;
  while (existsSync(candidate)) candidate = join(dbRoot, `.pgdata-${stamp}-${suffix++}`);
  return candidate;
}
