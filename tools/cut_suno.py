"""Cut a whole-chapter recording (e.g. from Suno) into per-verse clips for the app.

  python tools/cut_suno.py <chapter.mp3> <transcript.json> <book-id> <chapter>

transcript.json = OpenAI whisper verbose_json with word timestamps (or any {"words":[{word,start,end}]}).
Writes audio/en/BB/CCC-VVV.mp3 and records the chapter in data/audio.json ("ch": {book: [chapters]}).
"""
import difflib, json, re, subprocess, sys
from pathlib import Path
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
FF = imageio_ffmpeg.get_ffmpeg_exe()
norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())


def main(mp3, tjson, book, ch, vfrom=1, vto=None):
    """Cut verses vfrom..vto (1-based, inclusive) of a chapter from one recording."""
    book, ch, vfrom = int(book), int(ch), int(vfrom)
    allv = [en for en, _ in json.loads((ROOT / "data" / "b" / f"{book:02d}.json").read_text(encoding="utf-8"))[ch - 1]]
    vto = int(vto) if vto else len(allv)
    verses = allv[vfrom - 1:vto]
    words = [w for w in json.loads(Path(tjson).read_text(encoding="utf-8"))["words"] if norm(w["word"])]
    heard = [norm(w["word"]) for w in words]
    text, owner = [], []  # every word of the chapter text, and which verse it belongs to
    for i, v in enumerate(verses):
        for w in v.split():
            if norm(w):
                text.append(norm(w)); owner.append(i)
    sm = difflib.SequenceMatcher(None, text, heard, autojunk=False)
    first = {}  # verse -> index into heard words of its first matched word
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            first.setdefault(owner[blk.a + k], blk.b + k)
    matched = sum(b.size for b in sm.get_matching_blocks()) / max(1, len(text))
    print(f"{len(verses)} verses, {matched:.0%} of words matched")
    if matched < 0.75:
        sys.exit("Recording doesn't follow the text closely enough to cut safely.")
    last_owner = owner[-1]
    if not any(owner[blk.a + k] == last_owner for blk in sm.get_matching_blocks() for k in range(blk.size)):
        sys.exit("The recording seems to stop before the last verse (cut off).")
    # start time of each verse; fill unmatched verses by interpolation
    starts = [None] * len(verses)
    for i, k in first.items():
        prev_end = words[k - 1]["end"] if k > 0 else 0.0
        starts[i] = (prev_end + words[k]["start"]) / 2 if k > 0 else max(0.0, words[k]["start"] - 0.2)
    for i in range(len(starts)):
        if starts[i] is None:
            j = next((x for x in range(i + 1, len(starts)) if starts[x] is not None), None)
            starts[i] = starts[i - 1] if j is None else (starts[i - 1] + starts[j]) / 2
    for i in range(1, len(starts)):  # keep verse starts in order
        if starts[i] <= starts[i - 1]:
            starts[i] = starts[i - 1] + 0.05
    last_heard = max(blk.b + k for blk in sm.get_matching_blocks() for k in range(blk.size) if owner[blk.a + k] == last_owner)
    nxt = words[last_heard + 1]["start"] if last_heard + 1 < len(words) else words[last_heard]["end"] + 0.8
    end_all = min(words[last_heard]["end"] + 0.6, (words[last_heard]["end"] + nxt) / 2 + 0.05)
    out = ROOT / "audio" / "en" / f"{book:02d}"
    out.mkdir(parents=True, exist_ok=True)
    for i, s in enumerate(starts):
        e = starts[i + 1] if i + 1 < len(starts) else end_all
        dst = out / f"{ch:03d}-{vfrom + i:03d}.mp3"
        subprocess.run([FF, "-y", "-loglevel", "error", "-ss", f"{s:.3f}", "-to", f"{e:.3f}", "-i", mp3,
                        "-af", "afade=t=in:d=0.03,areverse,afade=t=in:d=0.08,areverse", "-ac", "1", "-b:a", "40k", str(dst)], check=True)
        print(f"{ch}:{vfrom + i}  {s:7.2f}-{e:7.2f}s  {'' if i in first else '(estimated)'}")
    meta_p = ROOT / "data" / "audio.json"
    meta = json.loads(meta_p.read_text(encoding="utf-8"))
    skip_p = ROOT / "narration" / "skipped.json"  # verses Suno refused (moderation): the app reads them with the phone voice
    skipped = set(map(tuple, json.loads(skip_p.read_text()))) if skip_p.exists() else set()
    done = all((out / f"{ch:03d}-{v:03d}.mp3").exists() or (book, ch, v) in skipped for v in range(1, len(allv) + 1))
    if done:  # only list the chapter in the app once every verse has a clip
        chs = set(meta.setdefault("ch", {}).get(str(book), [])) | {ch}
        meta["ch"][str(book)] = sorted(chs)
        meta_p.write_text(json.dumps(meta), encoding="utf-8")
    print("chapter complete" if done else "chapter still has verses missing")


if __name__ == "__main__":
    main(*sys.argv[1:7])
