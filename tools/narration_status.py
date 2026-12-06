"""Write NARRATION.md: which chapters already have a recorded English voice."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
books = json.loads((ROOT / "data" / "books.json").read_text(encoding="utf-8"))
audio = json.loads((ROOT / "data" / "audio.json").read_text(encoding="utf-8"))
whole = set(audio.get("en", []))
chs = {int(k): set(v) for k, v in audio.get("ch", {}).items()}

lines = ["# Narration status", "",
         "Chapters with a recorded English voice in the app. Everything else is open for volunteers:",
         "see [CONTRIBUTING.md](CONTRIBUTING.md) for how to claim a chapter.", "",
         "| Book | Chapters | Recorded | Status |", "|---|---|---|---|"]
total = done_total = 0
for b in books:
    n = len(b["ch"])
    done = n if b["id"] in whole else len(chs.get(b["id"], set()))
    total += n
    done_total += done
    status = "✅ complete" if done == n else ("🟡 in progress" if done else "⬜ open")
    lines.append(f"| {b['en']} {b['zh']} | {n} | {done} | {status} |")
lines[2:2] = [f"**{done_total} of {total} chapters recorded.**", ""]
(ROOT / "NARRATION.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"{done_total}/{total} chapters recorded")
