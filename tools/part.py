"""Cross-chapter Suno parts for one book (plan in _src/<book>_parts.json).

  python tools/part.py stage <book> <n>            # copy part n's text to the clipboard
  python tools/part.py ingest <book> <n> "<title>" # file the download, time it, cut every chapter segment
"""
import json, os, shutil, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
cmd, book, n = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
plan = json.loads((ROOT / "narration" / f"{book:02d}_parts.json").read_text())
segs = plan[n - 1]
bible = json.loads((ROOT / "data" / "b" / f"{book:02d}.json").read_text(encoding="utf-8"))
label = ",".join(f"{c}:{a}-{b}" for c, a, b in segs)

if cmd == "stage":
    text = "\n".join(bible[c - 1][v - 1][0] for c, a, b in segs for v in range(a, b + 1))
    subprocess.run(["powershell", "-NoProfile", "-Command", "[Console]::InputEncoding=[Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())"],
                   input=text.encode("utf-8"), check=True)
    print(f"part {n}/{len(plan)} {label} {len(text)} chars")
elif cmd == "ingest":
    dl = Path(os.environ["USERPROFILE"]) / "Downloads"
    src = dl / (sys.argv[4] + ".mp3")
    for _ in range(120):
        if src.exists() and not (dl / (src.name + ".crdownload")).exists():
            break
        time.sleep(2)
    else:
        sys.exit("download never arrived")
    name = json.loads((ROOT / "data" / "books.json").read_text(encoding="utf-8"))[book - 1]["en"].replace(" ", "_")
    c0, a0, _ = segs[0]
    dst = ROOT.parent / "bible-text-for-suno" / f"{book:02d}_{name}" / f"{book:02d}_{name}_{c0:03d}_part{n:03d}.mp3"
    for _ in range(30):
        try:
            shutil.copy2(src, dst); src.unlink(); break
        except PermissionError:
            time.sleep(2)
    tj = ROOT / "_src" / "transcripts" / f"{book:02d}-part{n:03d}.json"
    tj.parent.mkdir(exist_ok=True)
    py = sys.executable
    subprocess.run([py, str(ROOT / "tools" / "transcribe.py"), str(dst), str(tj)], check=True, capture_output=True)
    for c, a, b in segs:
        r = subprocess.run([py, str(ROOT / "tools" / "cut_suno.py"), str(dst), str(tj), str(book), str(c), str(a), str(b)],
                           capture_output=True, text=True)
        lines = (r.stdout + r.stderr).splitlines()
        print(f"{c}:{a}-{b}", " | ".join(l for l in lines if "matched" in l or "chapter" in l or "cut off" in l or "closely" in l),
              "" if r.returncode == 0 else "FAILED")
