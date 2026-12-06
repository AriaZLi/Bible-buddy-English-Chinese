"""Build per-book JSON for the app from KJV (thiagobodruk JSON) + CUV simplified (eBible VPL).
Output: data/books.json and data/b/NN.json = [[ [en, zh], ... ] per chapter]."""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "_src"
OUT = ROOT / "data"

ZH = "创世记 出埃及记 利未记 民数记 申命记 约书亚记 士师记 路得记 撒母耳记上 撒母耳记下 列王纪上 列王纪下 历代志上 历代志下 以斯拉记 尼希米记 以斯帖记 约伯记 诗篇 箴言 传道书 雅歌 以赛亚书 耶利米书 耶利米哀歌 以西结书 但以理书 何西阿书 约珥书 阿摩司书 俄巴底亚书 约拿书 弥迦书 那鸿书 哈巴谷书 西番雅书 哈该书 撒迦利亚书 玛拉基书 马太福音 马可福音 路加福音 约翰福音 使徒行传 罗马书 哥林多前书 哥林多后书 加拉太书 以弗所书 腓立比书 歌罗西书 帖撒罗尼迦前书 帖撒罗尼迦后书 提摩太前书 提摩太后书 提多书 腓利门书 希伯来书 雅各书 彼得前书 彼得后书 约翰一书 约翰二书 约翰三书 犹大书 启示录".split()
ZH_SHORT = "创 出 利 民 申 书 士 得 撒上 撒下 王上 王下 代上 代下 拉 尼 斯 伯 诗 箴 传 歌 赛 耶 哀 结 但 何 珥 摩 俄 拿 弥 鸿 哈 番 该 亚 玛 太 可 路 约 徒 罗 林前 林后 加 弗 腓 西 帖前 帖后 提前 提后 多 门 来 雅 彼前 彼后 约一 约二 约三 犹 启".split()
EN = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs","Ecclesiastes","Song of Solomon","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"]
assert len(ZH) == len(ZH_SHORT) == len(EN) == 66

kjv = json.loads((SRC / "en_kjv.json").read_text(encoding="utf-8-sig"))
codes, zh = [], {}
for line in (SRC / "cuv" / "cmn-cu89s_vpl.txt").read_text(encoding="utf-8-sig").splitlines():
    m = re.match(r"^(\S+) (\d+):(\d+)(?:-(\d+))? ?(.*)$", line)
    if not m:
        continue
    b, c, v, v2, t = m.groups()
    if b not in codes:
        codes.append(b)
    zh[(codes.index(b), int(c), int(v))] = t.strip()
assert len(codes) == 66

(OUT / "b").mkdir(parents=True, exist_ok=True)
books, missing = [], []
for i, book in enumerate(kjv):
    chs = []
    for c, verses in enumerate(book["chapters"], 1):
        row = []
        for v, en in enumerate(verses, 1):
            z = zh.get((i, c, v))
            if z is None:
                missing.append(f"{EN[i]} {c}:{v}")
                z = ""
            row.append([en.strip(), z])
        chs.append(row)
    (OUT / "b" / f"{i+1:02d}.json").write_text(json.dumps(chs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    books.append({"id": i + 1, "en": EN[i], "zh": ZH[i], "zhs": ZH_SHORT[i], "ab": book["abbrev"], "ch": [len(x) for x in chs]})
(OUT / "books.json").write_text(json.dumps(books, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("books", len(books), "chapters", sum(len(b["ch"]) for b in books), "zh missing", len(missing), missing[:10])
