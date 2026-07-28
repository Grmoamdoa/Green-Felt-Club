import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const prohibited = /(?:concepts\/(?:approved|exploration)|\b(?:01-start-screen|02-host-table-setup|03-host-lobby|04-player-lobby|05-gameplay|06-host-controls)\.png)/i;
const productionDirectories = ["app", "worker", "build", "db", "public"];
const productionRootFiles = [
  ".openai/hosting.json",
  "drizzle.config.ts",
  "eslint.config.mjs",
  "next.config.ts",
  "package.json",
  "postcss.config.mjs",
  "tsconfig.json",
  "vite.config.ts",
  "worker-configuration.d.ts",
];

async function sourceFiles(directory) {
  const absolute = new URL(`${directory}/`, root);
  const entries = await readdir(absolute, { withFileTypes: true });
  const files = await Promise.all(entries.map(async (entry) => entry.isDirectory()
    ? sourceFiles(`${directory}/${entry.name}`)
    : [`${directory}/${entry.name}`],
  ));
  return files.flat();
}

test("all deployable source and configuration avoids documentation concept PNGs", async () => {
  const nestedFiles = await Promise.all(productionDirectories.map(sourceFiles));
  const files = [...nestedFiles.flat(), ...productionRootFiles];
  for (const file of files) {
    const content = await readFile(new URL(file, root), "utf8");
    assert.doesNotMatch(content, prohibited, `${file} must not reference a concept image`);
  }
});

test("the public surface has no raster production design assets", async () => {
  const files = await sourceFiles("public");
  assert.equal(files.some((file) => /\.(png|jpe?g|webp|gif)$/i.test(file)), false);
});

test("the M2 migration is archived only in the Sites drizzle path", async () => {
  const drizzleMigration = new URL("../drizzle/0001_milestone_2.sql", import.meta.url);
  assert.equal((await readFile(drizzleMigration, "utf8")).includes("compatibility_probe"), false);
  await assert.rejects(() => readFile(new URL("../migrations/0001_milestone_2.sql", import.meta.url), "utf8"));
});
