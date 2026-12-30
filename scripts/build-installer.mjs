#!/usr/bin/env node
/**
 * GenMeta Pro — Production Installer Build Pipeline
 *
 * 1. Stages bundled Ghostscript, ExifTool, and FFmpeg/FFprobe sidecars into src-tauri/resources/bin/
 * 2. Runs TypeScript type-check + Vite production build
 * 3. Runs `tauri build` to generate native standalone installers:
 *    - Windows: .msi (WiX) and .exe (NSIS)
 *    - macOS:   .dmg and .app
 *    - Linux:   .AppImage and .deb
 *
 * Usage:
 *   npm run build:installer
 *   npm run build:installer -- --bundles nsis,msi
 *   npm run build:installer -- --skip-sidecars
 *   npm run build:installer -- --target x86_64-pc-windows-msvc
 */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
const skipSidecars = args.includes("--skip-sidecars");
const passThrough = args.filter((a) => a !== "--skip-sidecars");

function run(cmd, cmdArgs) {
  console.log(`\n> ${cmd} ${cmdArgs.join(" ")}`);
  const res = spawnSync(cmd, cmdArgs, {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

console.log("=====================================================");
console.log("  GenMeta Pro v6.9.1 — Standalone Installer Builder  ");
console.log("=====================================================");

if (!skipSidecars) {
  run("node", ["scripts/fetch-sidecars.mjs"]);
} else {
  console.log("[i] Skipping sidecar fetch (--skip-sidecars passed).");
}

run("npm", ["run", "build"]);

const tauriArgs = ["tauri", "build", ...passThrough];
run("npx", tauriArgs);

console.log("\n[✓] Standalone installer build complete!");
console.log("    Output directory: src-tauri/target/release/bundle/");
