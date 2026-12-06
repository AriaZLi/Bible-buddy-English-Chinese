"""Add a volunteer's recording of one chapter (or part of a chapter) to the app.

  python tools/add_recording.py <recording.mp3|.m4a|.wav> <book> <chapter> [first-verse last-verse]

<book> is a number (2 = Exodus) or an English name ("Leviticus", "1 Samuel").
The recording should read the KJV verses in order (a title line at the start is fine).
It is timed with free local speech-to-text, cut into one clip per verse
(audio/en/BB/CCC-VVV.mp3) and listed in data/audio.json once every verse is covered.
Then run: python tools/build_offline.py && python tools/narration_status.py
"""
import json, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if len(sys.argv) not in (4, 6):
    sys.exit(__doc__)
src, book, ch = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3])
books = json.loads((ROOT / "data" / "books.json").read_text(encoding="utf-8"))
if book.isdigit():
    b = books[int(book) - 1]
else:
    b = next((x for x in books if x["en"].lower() == book.lower()), None)
    if not b:
        sys.exit(f"Unknown book: {book}")
nverses = b["ch"][ch - 1]
first, last = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) == 6 else (1, nverses)

keep = ROOT / "_src" / "recordings" / f"{b['id']:02d}_{b['en'].replace(' ', '_')}_{ch:03d}_v{first}-{last}{src.suffix}"
keep.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(src, keep)
tj = ROOT / "_src" / "transcripts" / f"{b['id']:02d}-{ch:03d}-{first}.json"
tj.parent.mkdir(parents=True, exist_ok=True)
py = sys.executable
print(f"Timing {b['en']} {ch}:{first}-{last} …")
subprocess.run([py, str(ROOT / "tools" / "transcribe.py"), str(keep), str(tj)], check=True)
r = subprocess.run([py, str(ROOT / "tools" / "cut_suno.py"), str(keep), str(tj), str(b["id"]), str(ch), str(first), str(last)])
sys.exit(r.returncode)
