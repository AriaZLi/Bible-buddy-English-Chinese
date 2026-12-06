"""Plan Suno parts and stage one on the clipboard.

  python tools/suno_parts.py plan <book-id>             # list parts: id ch from to chars
  python tools/suno_parts.py clip <book-id> <part-id>   # copy that part's text to the Windows clipboard
  python tools/suno_parts.py next                       # first part (Exodus on) with no audio yet, as 'book part ch from to'
"""
import json, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIMIT = 2600  # Suno Speech stops at about 5 minutes


def parts(book):
    chs = json.loads((ROOT / "data" / "b" / f"{book:02d}.json").read_text(encoding="utf-8"))
    out = []
    for c, ch in enumerate(chs, 1):
        vs = [v[0] for v in ch]
        total = sum(len(v) + 1 for v in vs)
        n = max(1, -(-total // LIMIT))
        target = total / n
        start, size = 1, 0
        for i, v in enumerate(vs, 1):
            size += len(v) + 1
            if size >= target and i < len(vs) and len([p for p in out if p[1] == c]) < n - 1:
                out.append((len(out) + 1, c, start, i, size)); start, size = i + 1, 0
        out.append((len(out) + 1, c, start, len(vs), size))
    return out, chs


def have(book, c, v):
    return (ROOT / "audio" / "en" / f"{book:02d}" / f"{c:03d}-{v:03d}.mp3").exists()


cmd = sys.argv[1]
if cmd == "plan":
    ps, _ = parts(int(sys.argv[2]))
    for p in ps:
        print(*p)
    print(len(ps), "parts")
elif cmd == "clip":
    book, pid = int(sys.argv[2]), int(sys.argv[3])
    ps, chs = parts(book)
    _, c, a, b, _ = ps[pid - 1]
    text = "\n".join(v[0] for v in chs[c - 1][a - 1:b])
    subprocess.run(["powershell", "-NoProfile", "-Command", "[Console]::InputEncoding = [Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())"],
                   input=text.encode("utf-8"), check=True)
    print(f"clipboard: book {book} ch {c} v{a}-{b}, {len(text)} chars")
elif cmd == "next":
    for book in range(2, 67):
        ps, _ = parts(book)
        for pid, c, a, b, _ in ps:
            if not all(have(book, c, v) for v in range(a, b + 1)):
                print(book, pid, c, a, b); sys.exit()
    print("all done")
