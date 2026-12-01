import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test("Living City production build emits all five real pages and shared runtime", async () => {
  await exec(process.execPath, ["--check", "src/assets/js/app.js"], { cwd: root });\n  await exec(process.execPath, ["build.mjs"], { cwd: root });
  for (const file of ["index.html", "world.html", "careers.html", "missions.html", "profile.html", "assets/css/city.css", "assets/js/app.js", "assets/icon.svg", "manifest.webmanifest", "sw.js"]) {
    assert.equal((await stat(path.join(root, "dist", file))).isFile(), true, file + " must be emitted");
  }
  const app = await readFile(path.join(root, "dist/assets/js/app.js"), "utf8");
  assert.match(app, /localStorage/);
  assert.match(app, /completeMission/);
  assert.match(app, /missions\[index-1\]\.id/);
  assert.match(app, /Set your player name in Profile before starting/);
  assert.match(app, /EXPORT PLAYER SAVE/);
  assert.match(app, /IMPORT PLAYER SAVE/);\n  assert.match(app, /travelToDistrict/);
});
