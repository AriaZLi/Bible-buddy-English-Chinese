"""Generate a background painting per chapter (or per book) with OpenAI gpt-image-2.

  python tools/make_backgrounds.py --only "Esther 2,Genesis 1,Psalms 23"   # samples
  python tools/make_backgrounds.py --all --quality medium                     # every chapter (~1189 images!)
  python tools/make_backgrounds.py --books                                   # one image per book (66)

Key is read from ../openai_key.txt (never printed). Existing images are skipped.
Approx gpt-image-2 cost per 1536x1024 image: low $0.005, medium $0.041, high $0.165.
"""
import argparse, base64, io, json, os, sys, time
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
KEYFILE = ROOT.parent / "openai_key.txt"
IMG = ROOT / "img"
BOOKS = json.loads((ROOT / "data" / "books.json").read_text(encoding="utf-8"))
PRICE = {"low": 0.005, "medium": 0.041, "high": 0.165}

STYLE = ("Style: luminous, painterly fine-art illustration, soft golden light, gentle atmospheric depth, "
         "rich but calm colors, reverent and peaceful mood, historically plausible ancient Near Eastern setting. "
         "Wide landscape composition with soft, uncluttered areas so overlaid text stays readable. "
         "Figures small or seen from a distance, no close-up faces. Absolutely no text, letters, words or captions. "
         "Never depict God (the Father, the LORD) as a human figure, face or body: show God's presence only as light, "
         "radiance, glory, cloud or fire.")


def find_book(name):
    n = name.lower().replace(" ", "")
    for b in BOOKS:
        if b["en"].lower().replace(" ", "") == n or b["ab"] == n or b["zh"] == name:
            return b
    sys.exit(f"Unknown book: {name}")


def verses(book, ch):
    data = json.loads((ROOT / "data" / "b" / f"{book['id']:02d}.json").read_text(encoding="utf-8"))
    return [v[0] for v in data[ch - 1]]


def prompt_for(book, ch):
    if ch == 0:
        return (f"A single evocative painting that represents the whole biblical book of {book['en']} "
                f"(KJV): its central story, setting and themes. {STYLE}")
    text = " ".join(verses(book, ch))[:1400]
    return (f"Paint the most memorable scene or central image of {book['en']} chapter {ch} from the Bible. "
            f"Chapter text for reference (KJV): \"{text}\" {STYLE}")


def generate(client, book, ch, quality, out):
    r = client.images.generate(model=os.environ.get("IMAGE_MODEL", "gpt-image-2"),
                               prompt=prompt_for(book, ch), size="1536x1024", quality=quality, n=1)
    img = Image.open(io.BytesIO(base64.b64decode(r.data[0].b64_json))).convert("RGB")
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "WEBP", quality=78, method=6)
    return out.stat().st_size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help='comma list like "Esther 2,Psalms 23"')
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--whole", help='every chapter of these books, e.g. "Esther,Psalms"')
    ap.add_argument("--books", action="store_true", help="one image per book")
    ap.add_argument("--quality", default="medium", choices=PRICE)
    ap.add_argument("--suffix", default="", help="filename suffix, for style comparisons")
    a = ap.parse_args()

    jobs = []
    if a.only:
        for item in a.only.split(","):
            name, ch = item.strip().rsplit(" ", 1)
            jobs.append((find_book(name), int(ch)))
    elif a.whole:
        for name in a.whole.split(","):
            b = find_book(name.strip())
            jobs += [(b, c) for c in range(1, len(b["ch"]) + 1)]
    elif a.books:
        jobs = [(b, 0) for b in BOOKS]
    elif a.all:
        jobs = [(b, c) for b in BOOKS for c in range(1, len(b["ch"]) + 1)]
    else:
        ap.error("choose --only, --books or --all")

    def path(b, c):
        return IMG / ("book" if c == 0 else "ch") / (f"{b['id']:02d}" + ("" if c == 0 else f"-{c:03d}") + a.suffix + ".webp")

    todo = [(b, c) for b, c in jobs if not path(b, c).exists()]
    print(f"{len(todo)} to generate, est. ${len(todo) * PRICE[a.quality]:.2f} at {a.quality}")
    if not todo:
        return
    from openai import OpenAI
    client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY") or KEYFILE.read_text(encoding="utf-8").strip())
    for i, (b, c) in enumerate(todo, 1):
        for attempt in range(4):
            try:
                size = generate(client, b, c, a.quality, path(b, c))
                print(f"[{i}/{len(todo)}] {b['en']} {c or '(book)'} -> {path(b, c).name} {size // 1024} KB", flush=True)
                break
            except Exception as e:  # retry transient errors
                print(f"  retry {attempt + 1}: {type(e).__name__}: {str(e)[:160]}", flush=True)
                time.sleep(5 * (attempt + 1))


if __name__ == "__main__":
    main()
