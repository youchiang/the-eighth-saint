"""Package a complete HTML game for Windows x64 using a pinned Electron release."""

import argparse
import hashlib
import os
import shutil
import struct
import tempfile
import urllib.request
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
VERSION = "45.7.0"
BINARY = f"electron-v{VERSION}-win32-x64.zip"
URL = f"https://github.com/electron/electron/releases/download/v{VERSION}/{BINARY}"
# SHA-256 published by github.com/electron/electron/releases/tag/v45.7.0
DIGEST = "911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82"
RUNTIME = Path(tempfile.gettempdir()) / f"oath-{BINARY}"
PREFIX = "The-Eighth-Saint/"
APP = PREFIX + "resources/app/"
GUIDE = """第八聖徒  |  Windows 10、11 x64

請先將整個 ZIP 解壓縮到同一個資料夾，再雙擊 The-Eighth-Saint.exe。
遊戲可以離線執行，請保留同一資料夾內的所有執行檔、資源和 DLL。
請使用支援 WebGL 2 的顯示卡並安裝最新版驅動程式。

按 F11 切換全螢幕，按 Alt + F4 離開。
遊戲進度儲存在本機 Windows 使用者設定檔。網頁版和單機版各自保存進度。
"""


def digest(source):
    result = hashlib.sha256()
    for chunk in iter(lambda: source.read(1024 * 1024), b""):
        result.update(chunk)
    return result.hexdigest()


def get_runtime():
    if RUNTIME.exists():
        with RUNTIME.open("rb") as src:
            if digest(src) == DIGEST:
                return
    print(f"Fetching {URL}", flush=True)
    with tempfile.NamedTemporaryFile(dir=RUNTIME.parent, delete=False) as tmp:
        download = Path(tmp.name)
        try:
            with urllib.request.urlopen(URL, timeout=180) as response:
                shutil.copyfileobj(response, tmp, length=1024 * 1024)
            tmp.seek(0)
            if digest(tmp) != DIGEST:
                raise ValueError("Electron SHA-256 mismatch")
            tmp.close()
            download.replace(RUNTIME)
        finally:
            tmp.close()
            download.unlink(missing_ok=True)


def build(html, destination):
    get_runtime()
    print("Packaging the verified runtime and game...", flush=True)
    with ZipFile(RUNTIME) as src, ZipFile(destination, "w", ZIP_DEFLATED, compresslevel=5) as out:
        for filename in src.namelist():
            if filename == "resources/default_app.asar":
                continue
            if filename.startswith("locales/") and filename[8:] not in ("zh-TW.pak", "zh-CN.pak", "en-US.pak"):
                continue
            target = "The-Eighth-Saint.exe" if filename == "electron.exe" else filename
            with src.open(filename) as inp, out.open(PREFIX + target, "w") as dst:
                shutil.copyfileobj(inp, dst, length=1024 * 1024)
        out.write(html, APP + "index.html")
        out.write(HERE / "package.json", APP + "package.json")
        out.write(HERE / "main.cjs", APP + "main.cjs")
        out.writestr(PREFIX + "README.txt", GUIDE.replace("\n", "\r\n").encode("utf-8-sig"))


def verify(html, destination):
    with ZipFile(destination) as archive:
        bad = archive.testzip()
        if bad:
            raise ValueError("Corrupt ZIP member: " + bad)
        for name in ("LICENSE", "LICENSES.chromium.html", "icudtl.dat", "locales/zh-TW.pak",
                     "resources.pak", "v8_context_snapshot.bin", "d3dcompiler_47.dll"):
            archive.getinfo(PREFIX + name)
        with archive.open(PREFIX + "The-Eighth-Saint.exe") as executable:
            header = executable.read(4096)
        offset = struct.unpack_from("<I", header, 0x3C)[0]
        if header[:2] != b"MZ" or header[offset:offset + 6] != b"PE\x00\x00\x64\x86":
            raise ValueError("Not a Windows x64 PE executable")
        for filename, source in [("index.html", html), ("package.json", HERE / "package.json"),
                                 ("main.cjs", HERE / "main.cjs")]:
            with archive.open(APP + filename) as member, source.open("rb") as file:
                if digest(member) != digest(file):
                    raise ValueError(f"Packaged file differs: {source}")
        print(f"Verified ZIP, PE x64, resources and game files ({destination.stat().st_size:,} bytes)")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--html", type=Path, default=ROOT / "The-Eighth-Saint.html")
    cli.add_argument("--output", type=Path, default=ROOT / "Eighth-Saint-Windows-x64.zip")
    cli.add_argument("--verify-only", action="store_true")
    args = cli.parse_args()
    if not args.html.is_file() or args.html.suffix.lower() != ".html":
        cli.error(f"Supply the final HTML game: {args.html}")
    if args.output.suffix.lower() != ".zip":
        cli.error("Output filename must end in .zip")
    if args.verify_only:
        verify(args.html, args.output)
    else:
        with tempfile.TemporaryDirectory(dir=args.output.parent) as folder:
            temp_zip = Path(folder) / args.output.name
            build(args.html, temp_zip)
            verify(args.html, temp_zip)
            os.replace(temp_zip, args.output)
        print(args.output)
