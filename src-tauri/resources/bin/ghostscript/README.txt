Place or auto-fetch platform Ghostscript binaries in this directory:
- Windows: gswin64c.exe + gsdll64.dll (or bundle as ghostscript-win64.zip for auto-extraction)
- macOS:   gs (and required dylibs, or bundle as ghostscript-macos.tar.gz)
- Linux:   gs (or bundle as ghostscript-linux.tar.gz)

Run `npm run fetch:sidecars` to download and stage binaries automatically before `tauri build`.
