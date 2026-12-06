"""Copy verses <book> <ch> <from> <to> to the clipboard (UTF-8 safe)."""
import json, subprocess, sys
from pathlib import Path
b, c, a, z = map(int, sys.argv[1:5])
d = json.loads((Path(__file__).resolve().parent.parent / "data" / "b" / f"{b:02d}.json").read_text(encoding="utf-8"))
t = "\n".join(v[0] for v in d[c - 1][a - 1:z])
subprocess.run(["powershell", "-NoProfile", "-Command", "[Console]::InputEncoding=[Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())"], input=t.encode("utf-8"), check=True)
print(f"clipboard {b} {c}:{a}-{z} {len(t)} chars")
