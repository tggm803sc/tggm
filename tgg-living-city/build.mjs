import { cp, mkdir, readFile, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(root, "src");
const output = path.join(root, "dist");
const required = ["index.html", "world.html", "careers.html", "missions.html", "profile.html", "assets/css/city.css", "assets/js/app.js", "manifest.webmanifest", "assets/icon.svg", "sw.js"];
for (const file of required) {
  const full = path.join(source, file);
  const info = await stat(full).catch(() => null);
  if (!info?.isFile()) throw new Error("Required Living City source file missing: " + file);
}
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
const html = await readFile(path.join(output, "index.html"), "utf8");
if (!html.includes('id="app"') || !html.includes('assets/js/app.js')) throw new Error("Built entry point failed structural validation");
const files = await readdir(output, { recursive: true });
process.stdout.write(JSON.stringify({ ok: true, project: "tgg-living-city", files: files.length, output: "dist" }) + "\n");
