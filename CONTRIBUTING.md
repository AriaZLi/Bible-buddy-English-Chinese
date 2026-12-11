# Helping with Bible Buddy

Thank you for wanting to help! Every chapter now has a recorded English voice (mostly AI voices). The biggest needs now are:
- **Ideas to make the app friendlier**: use the "💡 Suggest an idea" issue form. No programming needed.
- **Human narration**: real voices are warmer than AI ones. If you'd like to record a chapter in your own voice, we'll use it in place of the AI recording.

## Ideas and suggestions
Open an issue with the **"💡 Suggest an idea"** form. Tell us who it would help (for example "my grandmother" or "our Tuesday Bible study"), what's hard today, and what you'd like instead. Screenshots or sketches are welcome. Chinese or English is fine.

## Narrate a chapter (in your own voice)

### 1. Claim a chapter
Look at [NARRATION.md](NARRATION.md) for open chapters, then open a new issue with the **"Narrate a chapter"** template, for example `Narrate: Leviticus 1`. That tells others not to record the same chapter. Please claim a few chapters at a time, not a whole book.

### 2. Get the text
Read from the King James Version exactly as written. Each chapter's text is in the app (choose **EN** at the top), or ask in your issue and we'll send you a plain text file.

### 3. Record
- **Read each verse in order, without verse numbers.** You may say the chapter title first, for example "Leviticus chapter one."
- **Pause briefly between verses** (about half a second). That's how the app finds where each verse starts.
- Calm, clear, unhurried reading. A quiet room, phone or computer microphone close to your mouth, no music or background noise.
- Any common format is fine: MP3, M4A or WAV. A long chapter can be split into several files; just say which verses each file covers.
- Human voices are very welcome. If you use an AI voice tool, please say which one and make sure its terms allow sharing.

### 4. Send it
- **No GitHub skills:** zip the file(s) and drag the zip into a comment on your issue (GitHub accepts .zip attachments).
- **Comfortable with Git:** add the file(s) under `incoming/` named like `03_Leviticus_001.mp3` (book number, book name, chapter) and open a pull request linking your issue.

### 5. What happens next
A maintainer runs `python tools/add_recording.py <file> <book> <chapter>`. This times the reading with free speech-to-text, cuts it into one clip per verse, and adds it to the app. If a verse doesn't line up, we'll ask you to re-record just that part.

### Rights
By sending a recording you confirm it's your own voice (or a voice you have the right to share), and you agree it can be published in Bible Buddy under **CC BY 4.0**, credited to the name you give in your issue.

## Other ways to help
- **Report mistakes** in the text, the Chinese, the app or the read-aloud: open an issue with the reference (for example `Ruth 2:4`), what you expected and what you saw.
- **Code:** small, focused pull requests are welcome. The app has no build step; open `index.html` through a local server (`python -m http.server`). Please test on a phone-sized screen too.
- **Translations of the app's labels** into other languages.

## Be kind
This is a community Bible project for people of all ages and backgrounds. Please be patient and respectful in issues and reviews.
