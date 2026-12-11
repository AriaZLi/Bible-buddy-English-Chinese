# Bible Buddy · 圣经伙伴

A free, bilingual Bible study app: the King James Version with the Chinese Union Version (和合本) under every verse, notes for Bible classes, read-aloud with word-by-word highlighting, and a painting behind every book.

**Try it:** https://bible-buddy-8ee8b.web.app (works on phones and computers; "Add to Home Screen" to install)

**News (December 2026):** every chapter from Genesis to Revelation now has a recorded English voice, and the whole app (text, pictures and voices) can be saved for offline use.

**Help make it better!** We'd love your ideas for making Bible Buddy easier and friendlier to use, especially for older readers and Bible study groups. Use the **"💡 Suggest an idea"** form in [Issues](../../issues/new/choose). Human narrators are still very welcome too: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Features
- KJV English with the Chinese Union Version (新标点和合本, simplified) under each verse; show English, Chinese or both.
- Tap a verse to select it, or select a range; or type a reference such as `Genesis 1:3-5` or `创 1:3`.
- Notes tied to a passage, with teacher, lesson and date, searchable by words, teacher, lesson or dates. Notes need Google sign-in and sync across devices.
- Read-aloud with the word being read highlighted, using recorded voices for every chapter (Exodus by Suno, the rest by OpenAI), with adjustable speed.
- A painting for every book, and for every chapter of Genesis, Ruth, Esther, Jonah, Daniel, John and Psalms.
- Works offline: one tap saves the Bible text and pictures (61 MB); add voices book by book, or save everything (about 1.4 GB).

## How it's built
Plain HTML, CSS and JavaScript with no build step, hosted on Firebase. Google sign-in and Firestore hold each person's notes; `firestore.rules` lets people read and write only their own notes.

| Path | What it is |
|---|---|
| `index.html`, `app.js`, `store.js`, `style.css`, `sw.js` | The app and its offline service worker |
| `data/b/NN.json` | Bible text per book: `[chapter][verse] = [english, chinese]` |
| `data/audio.json` | Which books/chapters have recorded voices |
| `audio/en/BB/CCC-VVV.mp3` | One recorded clip per verse |
| `img/book/`, `img/ch/` | Background paintings |
| `tools/` | Scripts to build data, add recordings, list offline files |
| `narration/` | How long chapters were split for recording, and verses read by a different voice |

Run it locally: `python -m http.server 8765` in this folder, then open http://localhost:8765.

Publish (maintainers): `python tools/build_offline.py && firebase deploy --only hosting`.

## Credits and licences
- Made by **Aria Z Li** with **Claude** (Anthropic's AI assistant).
- Bible text: King James Version (public domain); Chinese Union Version, 新标点和合本 simplified (public domain, text from [eBible.org](https://ebible.org)).
- Code: MIT licence (see [LICENSE](LICENSE)).
- Paintings and voice recordings were made with AI tools (OpenAI, Suno) for this project and are © Aria Z Li. Please ask before using them elsewhere. Volunteer recordings are credited to the reader and shared under CC BY 4.0 (see CONTRIBUTING.md).

Found a mistake? Open an issue, or email aria135246@gmail.com.
