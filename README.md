# GenMeta Pro — Cross-Platform AI Metadata Generator

A production-ready desktop application built with **Tauri 2.0 (Rust + Tokio + SQLite)** and **React 18 + TypeScript + Tailwind CSS + Radix/shadcn UI + Zustand**. Designed for microstock contributors to batch-analyze raster images, vector illustrations (`.eps`, `.ai`, `.svg`, `.pdf`), videos, and audio using multi-provider AI vision models with automatic key rotation/failover, and export RFC 4180 compliant CSV files for **9 stock marketplaces**.

---

## Architecture Overview

```
genmeta-pro/
├── src/                        # React 18 + TypeScript + Tailwind + Zustand UI
│   ├── components/layout/      # TopBar, StatusBar
│   ├── components/workspace/   # MainWorkspace (Dropzone + Sliders), ResultsEditorModal
│   ├── components/modals/      # ExportCsv (3x3 grid), ExportComplete, History, Settings (6 tabs), Help, Account, Notice, Upgrade, Refer
│   ├── components/ui/          # Radix + CVA shadcn/ui primitives
│   ├── lib/tauri.ts            # Typed Tauri 2.0 IPC bridge (+ Vite browser preview fallback)
│   └── store/useAppStore.ts    # Centralized Zustand state synced to SQLite
├── src-tauri/                  # Rust Backend
│   ├── src/db.rs               # Bundled rusqlite schema (settings, api_keys, generation_history, generated_items)
│   ├── src/scanner.rs          # Recursive folder scanner + Non-ASCII filename detector
│   ├── src/sidecars/           # Internal Ghostscript, ExifTool & FFmpeg/FFprobe manager, auto-extractor & probes
│   ├── src/media_preview.rs    # Native image resize, pure-Rust resvg SVG render, Ghostscript EPS/AI/PDF raster, FFmpeg keyframe
│   ├── src/ai/                 # KeyPool failover, dynamic prompt builder, 7 provider adapters, strict JSON/SEO validator
│   ├── src/csv_engine.rs       # Pure-Rust RFC 4180 CSV exporter for all 9 marketplaces
│   ├── src/processor.rs        # Tokio Semaphore (1x/2x) + CancellationToken batch runner
│   └── src/commands.rs         # Tauri invoke commands
└── scripts/
    ├── fetch-sidecars.mjs      # Auto-downloads/stages Ghostscript, ExifTool & FFmpeg + generates manifest.json
    └── build-installer.mjs     # Runs sidecar staging -> Vite build -> `tauri build`
```

---

## Key Features

- **Universal File Format Support:**
  - Raster Images: `.jpg`, `.jpeg`, `.png`, `.tiff`, `.tif`, `.bmp`, `.webp`, `.psd`, `.psb`, `.heic`
  - Vectors & Documents: `.eps`, `.ai`, `.svg`, `.ps`, `.pdf`
  - Video: `.mp4`, `.mov`, `.mkv`, `.avi`, `.wmv`, `.flv`, `.mpeg`, `.mpg`, `.webm`, `.gif`
  - Audio: `.mp3`, `.wav`, `.aac`, `.flac`, `.ogg`
- **Bundled Sidecar Tooling (Zero Manual User Setup):**
  - **Ghostscript:** Rasterizes `.eps`/`.ai`/`.ps`/`.pdf` at configurable DPI (72–600), converts CMYK → RGB for AI Vision, extracts DSC BoundingBox & color space.
  - **ExifTool:** Reads IPTC/EXIF/XMP metadata and optionally embeds generated titles, descriptions, and keywords directly back into source files.
  - **FFmpeg & FFprobe:** Extracts video keyframes at 25% duration plus resolution, FPS, codec, duration, sample rate, and channels.
  - **SVG Fast Path:** Renders `.svg` in pure Rust via `resvg` even if Ghostscript is unavailable.
  - First-launch auto-extraction of `.zip` / `.tar.gz` bundles, POSIX `chmod +x`, and a one-click **Repair / Re-extract Bundled Tools** button.
- **Multi-Provider AI & Automatic Failover:**
  - Supports **Google Gemini (v2 / v3 toggle)**, **OpenAI**, **Anthropic Claude**, **Groq**, **OpenRouter**, **DeepSeek**, and **Ollama (local `/api/tags` discovery)**.
  - Round-robin key rotation with SQLite cooldown tracking on HTTP `429`, `401`, `403`, and quota/billing errors.
- **Built-in 9-Marketplace CSV Engine:**
  - `metadata_general.csv`, `metadata_adobestock.csv` (1–21 IDs, ≤49 kw), `metadata_shutterstock.csv`, `metadata_magnific.csv` (semicolon delimiter), `metadata_istock.csv`, `metadata_pond5.csv`, `metadata_123rf.csv`, `metadata_dreamstime.csv`, `metadata_vecteezy.csv`.
  - Per-marketplace column mapping, delimiter, UTF-8 BOM, editorial defaults, and file extension overrides.
  - Saves automatically to `<SourceFolder>/GenMeta_Result_<YYYY-MM-DDTHH-mm-ss-SSSZ>/csv/`.
- **Inline Results Editor & History:**
  - Searchable inline editor for Title, Description, Keyword chips, Adobe Stock category, Editorial/Illustration flags, and ExifTool embedding.
  - Persistent SQLite history with `Open`, `Open Folder`, `Delete`, and `Clear All`.
- **Theme & Notifications:**
  - Obsidian Dark Mode default (`#0F1115`, `#161920`, `#1C2029`, `#2A2F3A`, `#2F80ED`) with instant Light Mode toggle and native OS completion notifications.

---

## Prerequisites

- **Node.js** 18+ and **npm**
- **Rust** 1.77+ (`rustup`)
- Tauri 2.0 platform prerequisites:
  - **Windows:** Visual Studio Build Tools (C++), WebView2 Runtime (preinstalled on Win 10/11)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)
  - **Linux (Ubuntu/Debian):** `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`

---

## Getting Started (Development)

```bash
# 1. Install frontend dependencies
npm install

# 2. Stage bundled sidecars (downloads official releases or copies from system PATH)
npm run fetch:sidecars
# Or explicitly copy binaries installed on your build machine:
node scripts/fetch-sidecars.mjs --from-system

# 3. Launch the desktop app in dev mode
npm run tauri:dev
```

*(Note: Running `npm run dev` alone launches the UI in browser preview mode with localStorage fallback for fast styling checks; native file scanning, Ghostscript/ExifTool/FFmpeg execution, and SQLite run inside `npm run tauri:dev`.)*

---

## Building Standalone Installers

> **Sidecar Binary Note:** Compiled native binaries (`gswin64c.exe`/`gs`, `exiftool`, `ffmpeg`/`ffprobe`) are not committed inside the source zip archive. Run `npm run fetch:sidecars` or `npm run build:installer` on your build machine to populate `src-tauri/resources/bin/` prior to bundling. Override download URLs via `GENMETA_GS_URL_WIN`, `GENMETA_EXIFTOOL_URL_WIN`, `GENMETA_FFMPEG_URL_WIN` (and `_MAC` / `_LINUX`) for air-gapped CI mirrors.

```bash
# Full pipeline: stage sidecars -> Vite build -> Tauri bundle
npm run build:installer

# Build specific platform target/bundle
npm run build:installer -- --bundles nsis,msi
npm run build:installer -- --bundles dmg
npm run build:installer -- --bundles appimage,deb

# Skip sidecar fetch if binaries are already staged
npm run build:installer:skip-sidecars
```

Outputs are written to `src-tauri/target/release/bundle/`:
- **Windows:** `.msi` (WiX) and `.exe` (NSIS)
- **macOS:** `.dmg` and `.app`
- **Linux:** `.AppImage` and `.deb`

---

## Troubleshooting

- **Non-ASCII filenames:** Avoid accented/CJK/emoji characters in filenames; the app flags them with amber warnings in both the top bar and queue preview.
- **Ghostscript/ExifTool/FFmpeg shows `missing`:** Click **Repair / Re-extract Bundled Tools** inside *Settings → Vector & Output*, or ensure binaries exist in `src-tauri/resources/bin/{ghostscript,exiftool,ffmpeg}/`.
- **Rate limits (HTTP 429):** Add multiple API keys for your active provider inside *Settings → API Configuration* to enable automatic cooldown & rotation.
