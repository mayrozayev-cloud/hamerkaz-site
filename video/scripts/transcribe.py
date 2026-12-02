#!/usr/bin/env python3
"""Word-level Hebrew transcription of raw footage (technician talking to camera) with faster-whisper.

Writes <clip>.words.json: [{"text", "start", "end"}...] that can feed the Captions overlay
when a scene uses the footage's own speech instead of ElevenLabs narration.

Model: faster-whisper downloads it from huggingface.co on first use. That host is blocked in this
cloud sandbox, so either allow huggingface.co in the environment's network settings, or copy a
CTranslate2 model folder (e.g. "large-v3" or "ivrit-ai/whisper-large-v3-turbo-ct2") to models/whisper/
and pass --model models/whisper.

Usage: python3 scripts/transcribe.py public/footage/wall2.mp4 [--model large-v3] [--from 0 --to 15]
"""
import argparse
import json
import pathlib
import subprocess
import tempfile

ap = argparse.ArgumentParser()
ap.add_argument("clip")
ap.add_argument("--model", default="large-v3")
ap.add_argument("--from", dest="t0", type=float, default=0.0)
ap.add_argument("--to", dest="t1", type=float, default=None)
a = ap.parse_args()

from faster_whisper import WhisperModel  # noqa: E402  (imported after arg parsing for fast --help)

with tempfile.TemporaryDirectory() as d:
    wav = pathlib.Path(d) / "a.wav"
    cmd = ["ffmpeg", "-v", "error", "-y", "-ss", str(a.t0), "-i", a.clip]
    if a.t1:
        cmd += ["-t", str(a.t1 - a.t0)]
    subprocess.run(cmd + ["-ac", "1", "-ar", "16000", str(wav)], check=True)
    import wave
    import numpy as np
    with wave.open(str(wav)) as wf:  # load PCM ourselves (avoids PyAV API drift)
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    model = WhisperModel(a.model, device="cpu", compute_type="int8")
    segs, info = model.transcribe(pcm, language="he", word_timestamps=True, vad_filter=True)
    words = [{"text": w.word.strip(), "start": round(w.start + a.t0, 3), "end": round(w.end + a.t0, 3)} for s in segs for w in s.words]

out = pathlib.Path(a.clip).with_suffix(".words.json")
out.write_text(json.dumps(words, ensure_ascii=False, indent=1))
print(f"{len(words)} words → {out}")
