"""Free local speech-to-text with word timestamps (faster-whisper), same JSON shape cut_suno.py reads.

  python tools/transcribe.py <audio.mp3> <out.json> [--model small.en]
"""
import json, subprocess, sys
import numpy as np
import imageio_ffmpeg
from faster_whisper import WhisperModel


def load(path):  # decode with ffmpeg to 16 kHz mono (avoids PyAV version issues)
    raw = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-i", path, "-ac", "1", "-ar", "16000",
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()

audio, out = sys.argv[1], sys.argv[2]
name = sys.argv[4] if len(sys.argv) > 4 and sys.argv[3] == "--model" else "small.en"
model = WhisperModel(name, device="cpu", compute_type="int8")
segs, _ = model.transcribe(load(audio), word_timestamps=True, language="en", vad_filter=False)
words, text = [], []
for s in segs:
    text.append(s.text)
    words += [{"word": w.word.strip(), "start": w.start, "end": w.end} for w in (s.words or [])]
json.dump({"text": "".join(text).strip(), "words": words}, open(out, "w", encoding="utf-8"))
print(len(words), "words")
