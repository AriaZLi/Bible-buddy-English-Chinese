"""Record English (KJV) audio per verse with OpenAI tts-1.

  python tools/make_audio.py --book Genesis [--voice onyx] [--max-dollars 4]

Writes audio/en/BB/CCC-VVV.mp3 and data/audio.json (books that have audio).
Cost: tts-1 is $15 per 1M characters. Existing files are skipped. Key from ../openai_key.txt.
"""
import argparse, json, os, subprocess, sys, time
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def shrink(raw, path):
    """Re-encode to small mono MP3 (about 3x smaller, still clear for speech)."""
    tmp = path.with_suffix(".raw.mp3")
    tmp.write_bytes(raw)
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(tmp), "-ac", "1", "-b:a", "40k", str(path)], check=True)
    tmp.unlink()
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOOKS = json.loads((ROOT / "data" / "books.json").read_text(encoding="utf-8"))
PRICE = 15 / 1_000_000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--book", required=True)
    ap.add_argument("--voice", default="onyx")
    ap.add_argument("--max-dollars", type=float, default=4.0)
    ap.add_argument("--limit", type=int, default=0, help="only the first N verses (for a test)")
    a = ap.parse_args()
    book = BOOKS[int(a.book) - 1] if a.book.isdigit() else next(b for b in BOOKS if b["en"].lower() == a.book.lower())
    chs = json.loads((ROOT / "data" / "b" / f"{book['id']:02d}.json").read_text(encoding="utf-8"))
    out = ROOT / "audio" / "en" / f"{book['id']:02d}"
    out.mkdir(parents=True, exist_ok=True)
    jobs = [(c, v, en) for c, ch in enumerate(chs, 1) for v, (en, _) in enumerate(ch, 1)
            if not (out / f"{c:03d}-{v:03d}.mp3").exists()]
    if a.limit:
        jobs = jobs[: a.limit]
    cost = sum(len(t) for *_, t in jobs) * PRICE
    print(f"{len(jobs)} verses to record, est. ${cost:.2f}", flush=True)
    if cost > a.max_dollars:
        sys.exit(f"Stopping: over the ${a.max_dollars} limit")
    from openai import OpenAI
    client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY") or (ROOT.parent / "openai_key.txt").read_text(encoding="utf-8").strip())

    def one(job):
        c, v, text = job
        path = out / f"{c:03d}-{v:03d}.mp3"
        for attempt in range(5):
            try:
                r = client.audio.speech.create(model="tts-1", voice=a.voice, input=text, response_format="mp3")
                shrink(r.content, path)
                return f"{c}:{v}"
            except Exception as e:
                msg = str(e)
                if "insufficient_quota" in msg or "billing" in msg.lower() or "401" in msg or "api key" in msg.lower():
                    raise SystemExit("OpenAI credit ran out: " + msg[:200])
                time.sleep(3 * (attempt + 1))
        return f"{c}:{v} FAILED"

    done = 0
    with ThreadPoolExecutor(10) as pool:
        for res in pool.map(one, jobs):
            done += 1
            if done % 50 == 0 or "FAILED" in res:
                print(f"[{done}/{len(jobs)}] {res}", flush=True)
    meta_p = ROOT / "data" / "audio.json"
    meta = json.loads(meta_p.read_text(encoding="utf-8"))
    complete = all((out / f"{c:03d}-{v:03d}.mp3").exists() for c, ch in enumerate(chs, 1) for v in range(1, len(ch) + 1))
    if complete:  # list a book only once every verse has a clip
        meta["en"] = sorted(set(meta.get("en", [])) | {book["id"]})
        meta_p.write_text(json.dumps(meta), encoding="utf-8")
    print("book complete" if complete else "book still has verses missing", flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
