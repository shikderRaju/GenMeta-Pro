#!/usr/bin/env node
/**
 * GenMeta Pro — Automated Sidecar Binary Staging Script
 *
 * Stages Ghostscript, ExifTool, and FFmpeg/FFprobe into:
 *   src-tauri/resources/bin/<tool>/
 *
 * Supports:
 *   1. Copying pre-installed binaries from host system if `--from-system` is passed
 *      or if network download URLs are unavailable.
 *   2. Downloading official standalone releases via HTTPS (with redirect support)
 *      and extracting archives into the Tauri bundle resource folders.
 *   3. Verifying presence + generating manifest.json with SHA-256 checksums.
 *
 * Usage:
 *   node scripts/fetch-sidecars.mjs
 *   node scripts/fetch-sidecars.mjs --from-system
 *   node scripts/fetch-sidecars.mjs --platform win32|darwin|linux
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import https from "node:https";
import { execFileSync, execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BIN_DIR = path.join(ROOT, "src-tauri", "resources", "bin");

const args = process.argv.slice(2);
const fromSystem = args.includes("--from-system");
const platformArgIdx = args.indexOf("--platform");
const targetPlatform = platformArgIdx >= 0 ? args[platformArgIdx + 1] : process.platform;
const isWin = targetPlatform === "win32" || targetPlatform === "windows";

// Configurable release mirror URLs (override via environment variables for CI air-gapped builds)
const SIDECAR_URLS = {
  win32: {
    ghostscript: process.env.GENMETA_GS_URL_WIN || "",
    exiftool: process.env.GENMETA_EXIFTOOL_URL_WIN || "https://exiftool.org/exiftool-13.25_64.zip",
    ffmpeg: process.env.GENMETA_FFMPEG_URL_WIN || "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip",
  },
  darwin: {
    ghostscript: process.env.GENMETA_GS_URL_MAC || "",
    exiftool: process.env.GENMETA_EXIFTOOL_URL_MAC || "https://exiftool.org/Image-ExifTool-13.25.tar.gz",
    ffmpeg: process.env.GENMETA_FFMPEG_URL_MAC || "",
  },
  linux: {
    ghostscript: process.env.GENMETA_GS_URL_LINUX || "",
    exiftool: process.env.GENMETA_EXIFTOOL_URL_LINUX || "https://exiftool.org/Image-ExifTool-13.25.tar.gz",
    ffmpeg: process.env.GENMETA_FFMPEG_URL_LINUX || "https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz",
  },
};

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function findInPath(cmd) {
  try {
    const out = isWin
      ? execFileSync("where", [cmd], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      : execFileSync("which", [cmd], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return out.trim().split(/\r?\n/)[0] || null;
  } catch {
    return null;
  }
}

function downloadFile(url, dest, maxRedirects = 6) {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) return reject(new Error(`Too many redirects for ${url}`));
    const req = https.get(url, { headers: { "User-Agent": "GenMetaPro-Builder/6.9.1" } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        return resolve(downloadFile(nextUrl, dest, maxRedirects - 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} downloading ${url}`));
      }
      const stream = fs.createWriteStream(dest);
      res.pipe(stream);
      stream.on("finish", () => stream.close(() => resolve(dest)));
      stream.on("error", reject);
    });
    req.on("error", reject);
  });
}

function copySystemBinary(tool, names, destDir) {
  ensureDir(destDir);
  let found = 0;
  for (const name of names) {
    const p = findInPath(name);
    if (p && fs.existsSync(p)) {
      const target = path.join(destDir, path.basename(p));
      fs.copyFileSync(p, target);
      if (!isWin) fs.chmodSync(target, 0o755);
      console.log(`  [+] Staged ${tool}: ${p} -> ${target}`);
      found++;
    }
  }
  return found > 0;
}

function extractArchive(archivePath, destDir) {
  ensureDir(destDir);
  const lower = archivePath.toLowerCase();
  if (lower.endsWith(".zip")) {
    if (isWin) {
      execSync(`powershell -NoProfile -Command "Expand-Archive -Path '${archivePath}' -DestinationPath '${destDir}' -Force"`, { stdio: "inherit" });
    } else {
      execFileSync("unzip", ["-o", archivePath, "-d", destDir], { stdio: "inherit" });
    }
  } else if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz")) {
    execFileSync("tar", ["-xzf", archivePath, "-C", destDir], { stdio: "inherit" });
  } else if (lower.endsWith(".tar.xz")) {
    execFileSync("tar", ["-xJf", archivePath, "-C", destDir], { stdio: "inherit" });
  }
}

function walkFiles(dir, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, result);
    else result.push(full);
  }
  return result;
}

async function stageTool(tool, systemNames, url) {
  const destDir = path.join(BIN_DIR, tool);
  ensureDir(destDir);

  const existing = walkFiles(destDir).filter((f) => !f.endsWith("README.txt") && !f.endsWith(".gitkeep"));
  if (existing.length > 0 && !args.includes("--force")) {
    console.log(`  [✓] ${tool} already staged (${existing.length} file(s)). Use --force to replace.`);
    return true;
  }

  if (fromSystem) {
    return copySystemBinary(tool, systemNames, destDir);
  }

  if (url) {
    const tmpArchive = path.join(BIN_DIR, `${tool}_download_${path.basename(new URL(url).pathname)}`);
    try {
      console.log(`  [↓] Downloading ${tool} from ${url} ...`);
      await downloadFile(url, tmpArchive);
      console.log(`  [*] Extracting ${tmpArchive} -> ${destDir}`);
      extractArchive(tmpArchive, destDir);
      fs.rmSync(tmpArchive, { force: true });
      // Ensure executables are marked +x on POSIX
      if (!isWin) {
        for (const f of walkFiles(destDir)) {
          const base = path.basename(f);
          if (["gs", "exiftool", "ffmpeg", "ffprobe"].includes(base)) {
            fs.chmodSync(f, 0o755);
          }
        }
      }
      return true;
    } catch (err) {
      console.warn(`  [!] Download failed for ${tool}: ${err.message}`);
      fs.rmSync(tmpArchive, { force: true });
    }
  }

  // Fallback: attempt to stage from host PATH so local developer builds succeed cleanly
  const copied = copySystemBinary(tool, systemNames, destDir);
  if (!copied) {
    console.warn(
      `  [!] ${tool} not found online or in PATH. Place standalone binaries manually in ${destDir} or set GENMETA_*_URL_* env vars.`
    );
  }
  return copied;
}

function buildManifest() {
  const tools = ["ghostscript", "exiftool", "ffmpeg"];
  const manifest = {
    generatedAt: new Date().toISOString(),
    platform: targetPlatform,
    tools: {},
  };
  for (const tool of tools) {
    const dir = path.join(BIN_DIR, tool);
    const files = walkFiles(dir)
      .filter((f) => !f.endsWith("README.txt") && !f.endsWith(".gitkeep"))
      .map((f) => ({
        relativePath: path.relative(dir, f).replace(/\\/g, "/"),
        sizeBytes: fs.statSync(f).size,
        sha256: sha256File(f),
      }));
    manifest.tools[tool] = {
      staged: files.length > 0,
      fileCount: files.length,
      files,
    };
  }
  fs.writeFileSync(path.join(BIN_DIR, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`\n[✓] Wrote sidecar manifest: ${path.join(BIN_DIR, "manifest.json")}`);
}

async function main() {
  console.log(`GenMeta Pro — Staging bundled sidecars for platform: ${targetPlatform}`);
  const urls = SIDECAR_URLS[targetPlatform === "windows" ? "win32" : targetPlatform] || {};
  await stageTool("ghostscript", isWin ? ["gswin64c", "gswin32c", "gs"] : ["gs"], urls.ghostscript);
  await stageTool("exiftool", isWin ? ["exiftool.exe", "exiftool(-k).exe"] : ["exiftool"], urls.exiftool);
  await stageTool("ffmpeg", isWin ? ["ffmpeg.exe", "ffprobe.exe"] : ["ffmpeg", "ffprobe"], urls.ffmpeg);
  buildManifest();
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
