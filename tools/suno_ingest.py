"""Take the newest Suno MP3 from Downloads, file it, time it locally, and cut the verses.

  python tools/suno_ingest.py <book> <ch> <from> <to>
Exit 2 if the recording is cut off or doesn't match (download the other version and retry).
"""
import json, os, shutil, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
book, ch, a, b = map(int, sys.argv[1:5])
dl = Path(os.environ["USERPROFILE"]) / "Downloads"
if len(sys.argv) > 5:  # wait for the named download to finish
    src = dl / (sys.argv[5] + ".mp3")
    for _ in range(120):
        if src.exists() and not (dl / (src.name + ".crdownload")).exists():
            break
        time.sleep(2)
    else:
        sys.exit(f"download {src.name} never arrived")
    time.sleep(1)
else:
    cands = [p for p in dl.glob("*.mp3") if time.time() - p.stat().st_mtime < 600]
    if not cands:
        sys.exit("no new mp3 in Downloads")
    src = max(cands, key=lambda p: p.stat().st_mtime)
name = json.loads((ROOT / "data" / "books.json").read_text(encoding="utf-8"))[book - 1]["en"].replace(" ", "_")
folder = ROOT.parent / "bible-text-for-suno" / f"{book:02d}_{name}"
dst = folder / f"{book:02d}_{name}_{ch:03d}_v{a}-{b}.mp3"
for _ in range(30):  # Chrome may still hold the file for a moment
    try:
        shutil.copy2(src, dst); src.unlink(); break
    except PermissionError:
        time.sleep(2)
tj = ROOT / "_src" / "transcripts" / f"{book:02d}-{ch:03d}-{a}.json"
tj.parent.mkdir(exist_ok=True)
py = sys.executable
subprocess.run([py, str(ROOT / "tools" / "transcribe.py"), str(dst), str(tj)], check=True, capture_output=True)
r = subprocess.run([py, str(ROOT / "tools" / "cut_suno.py"), str(dst), str(tj), str(book), str(ch), str(a), str(b)],
                   capture_output=True, text=True)
out = (r.stdout + r.stderr).strip().splitlines()
print(f"{book} {ch}:{a}-{b}", src.name, "->", dst.name)
print("\n".join(l for l in out if "matched" in l or "chapter" in l or "cut off" in l or "closely" in l))
if r.returncode:
    dst.rename(dst.with_suffix(".rejected.mp3"))
    sys.exit(2)
