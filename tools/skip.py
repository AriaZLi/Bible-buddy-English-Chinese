"""Mark verses Suno refuses as skipped (the app uses the phone voice for them).
  python tools/skip.py <book> <ch> <from> <to>"""
import json, sys
from pathlib import Path
p = Path(__file__).resolve().parent.parent / "narration" / "skipped.json"
s = set(map(tuple, json.loads(p.read_text()))) if p.exists() else set()
b, c, a, z = map(int, sys.argv[1:5])
s |= {(b, c, v) for v in range(a, z + 1)}
p.write_text(json.dumps(sorted(s)))
print(len(s), "verses skipped in total")
