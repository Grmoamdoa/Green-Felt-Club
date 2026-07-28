import { execFile, spawn } from "node:child_process";
import { access, mkdir, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { promisify } from "node:util";

const exec = promisify(execFile);
const root = new URL("../", import.meta.url).pathname;
const statePath = `${root}.wrangler/state`;
const backupPath = `${root}.wrangler/state-m2-backup-${process.pid}`;
const devVars = `${root}.dev.vars`;
const devVarsBackup = `${root}.dev.vars-m2-backup-${process.pid}`;
const port = 3100 + (process.pid % 100);
const base = `http://localhost:${port}`;
let server;
let backedUp = false;
let devVarsBackedUp = false;
let originalDevVars;
let originalDevVarsMode;

async function run(command, args, extraEnv = {}) { await exec(command, args, { cwd: root, env: { ...process.env, ...extraEnv }, maxBuffer: 10 * 1024 * 1024 }); }
async function exists(path) { try { await access(path); return true; } catch { return false; } }
async function applyMigration(file) { await run("npx", ["wrangler", "d1", "execute", "DB", "--local", "--config", "dist/server/wrangler.json", "--persist-to", statePath, "--file", file]); }
async function waitForRuntime() { for (let attempt = 0; attempt < 60; attempt++) { try { const response = await fetch(`${base}/`); if (response.status < 500) return; } catch {} await new Promise((resolve) => setTimeout(resolve, 500)); } throw new Error("Local M2 runtime did not start"); }
async function stopServer() {
  if (!server || server.exitCode !== null) return;
  server.kill("SIGTERM");
  for (let attempt = 0; attempt < 20 && server.exitCode === null; attempt++) await new Promise((resolve) => setTimeout(resolve, 250));
  if (server.exitCode === null) server.kill("SIGKILL");
  for (let attempt = 0; attempt < 12 && server.exitCode === null; attempt++) await new Promise((resolve) => setTimeout(resolve, 250));
  if (server.exitCode === null) throw new Error("Local M2 runtime did not terminate after bounded escalation");
}

try {
  await mkdir(`${root}.wrangler`, { recursive: true });
  if (await exists(statePath)) { await rename(statePath, backupPath); backedUp = true; }
  if (await exists(devVars)) { originalDevVars = await readFile(devVars); originalDevVarsMode = (await stat(devVars)).mode & 0o777; await rename(devVars, devVarsBackup); devVarsBackedUp = true; }
  await run("npm", ["run", "build"]);
  await applyMigration("drizzle/0000_eminent_frank_castle.sql");
  await applyMigration("drizzle/0001_milestone_2.sql");
  await writeFile(devVars, "GFC_RATE_LIMIT_SALT=temporary-m2-verification-binding\n", { mode: 0o600 });
  server = spawn("npm", ["run", "dev", "--", "--port", String(port)], { cwd: root, env: process.env, stdio: "inherit" });
  await waitForRuntime();
  await run("node", ["--test", "tests/milestone2-api.test.mjs"], { GFC_BASE_URL: base });
  console.log("Milestone 2 verification passed.");
} finally {
  let stopError;
  try { await stopServer(); } catch (error) { stopError = error; }
  if (!stopError) {
    if (await exists(devVars)) await unlink(devVars);
    if (await exists(statePath)) await rm(statePath, { recursive: true, force: true });
    if (backedUp && await exists(backupPath)) await rename(backupPath, statePath);
    if (devVarsBackedUp && await exists(devVarsBackup)) { await rename(devVarsBackup, devVars); const restored = await readFile(devVars); const restoredMode = (await stat(devVars)).mode & 0o777; if (!originalDevVars || !originalDevVars.equals(restored) || restoredMode !== originalDevVarsMode) throw new Error("Pre-existing .dev.vars was not restored byte-for-byte"); }
  }
  if (stopError) throw stopError;
}
