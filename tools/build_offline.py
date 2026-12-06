"""List every file the app needs offline, with sizes -> data/offline.json.
Run before every deploy:  python tools/build_offline.py && firebase deploy --only hosting"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
groups = {"text": [], "pictures": [], "voices": []}
for p in ["data/books.json", "data/audio.json", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"]:
    groups["text"].append([p, (ROOT / p).stat().st_size])
for p in sorted((ROOT / "data" / "b").glob("*.json")):
    groups["text"].append([p.relative_to(ROOT).as_posix(), p.stat().st_size])
for p in sorted((ROOT / "img").rglob("*.webp")):
    groups["pictures"].append([p.relative_to(ROOT).as_posix(), p.stat().st_size])
for p in sorted((ROOT / "audio").rglob("*.mp3")):
    groups["voices"].append([p.relative_to(ROOT).as_posix(), p.stat().st_size])
out = {k: {"files": v, "bytes": sum(s for _, s in v)} for k, v in groups.items()}
(ROOT / "data" / "offline.json").write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
print({k: f"{v['bytes'] / 1e6:.0f} MB, {len(v['files'])} files" for k, v in out.items()})
