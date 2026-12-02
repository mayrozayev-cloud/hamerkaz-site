#!/usr/bin/env bash
# Builds a license-free SFX + music library with FFmpeg synthesis (no downloads).
# Output: public/sfx/*.wav, public/music/bed-*.wav. Re-run any time; idempotent.
set -euo pipefail
cd "$(dirname "$0")/.."
S=public/sfx; M=public/music; mkdir -p "$S" "$M"
f() { ffmpeg -v error -y "$@"; }

# whoosh: band-passed noise with a fast swept filter and fade in/out (transitions)
f -f lavfi -i "anoisesrc=d=0.55:c=pink:a=0.9" -af "highpass=f=300,lowpass=f=5000,bandpass=f=1800:width_type=o:w=1.4,afade=t=in:d=0.18,afade=t=out:st=0.25:d=0.3,volume=1.6" -ar 44100 -ac 2 "$S/whoosh.wav"
# whoosh-long: slower sweep
f -f lavfi -i "anoisesrc=d=0.9:c=pink:a=0.8" -af "highpass=f=200,lowpass=f=4000,afade=t=in:d=0.45,afade=t=out:st=0.45:d=0.45,volume=1.4" -ar 44100 -ac 2 "$S/whoosh-long.wav"
# pop: short pitched blip (word highlights, bubbles)
f -f lavfi -i "sine=f=880:d=0.09" -af "asetrate=44100*1.25,aresample=44100,afade=t=out:st=0.02:d=0.07,volume=0.7" -ac 2 "$S/pop.wav"
# click: UI tick (list items)
f -f lavfi -i "sine=f=2400:d=0.03" -af "afade=t=out:st=0.005:d=0.025,volume=0.5" -ar 44100 -ac 2 "$S/click.wav"
# impact: low boom + noise transient (price reveal, logo)
f -f lavfi -i "sine=f=55:d=0.7" -f lavfi -i "anoisesrc=d=0.12:c=brown:a=1" -filter_complex "[0]afade=t=out:st=0.05:d=0.65,volume=2.2[a];[1]afade=t=out:d=0.12,lowpass=f=900[b];[a][b]amix=inputs=2:normalize=0,alimiter=limit=0.9" -ar 44100 -ac 2 "$S/impact.wav"
# riser: rising tone + noise into a reveal (1.2s)
f -f lavfi -i "aevalsrc='0.35*sin(2*PI*(200*t+300*t*t))':d=1.2" -f lavfi -i "anoisesrc=d=1.2:c=white:a=0.25" -filter_complex "[0][1]amix=inputs=2:normalize=0,highpass=f=150,afade=t=in:d=1.0,afade=t=out:st=1.12:d=0.08" -ar 44100 -ac 2 "$S/riser.wav"
# sparkle: high shimmer (clean result)
f -f lavfi -i "aevalsrc='0.25*sin(2*PI*2093*t)*exp(-6*t)+0.2*sin(2*PI*2637*t)*exp(-5*(t-0.08))*gt(t,0.08)+0.18*sin(2*PI*3136*t)*exp(-5*(t-0.16))*gt(t,0.16)':d=0.9" -af "aecho=0.8:0.7:60:0.35" -ar 44100 -ac 2 "$S/sparkle.wav"
# spray: hiss for cleaning shots
f -f lavfi -i "anoisesrc=d=1.4:c=white:a=0.5" -af "highpass=f=2500,afade=t=in:d=0.1,afade=t=out:st=1.0:d=0.4" -ar 44100 -ac 2 "$S/spray.wav"

# Music bed: 100 BPM, Am–F–C–G pad + soft kick/hat, 34 s (covers the 30 s cut).
BPM=100; BEAT=$(python3 -c "print(60/$BPM)"); LEN=34
python3 - "$M/bed-drive.wav" "$LEN" "$BPM" <<'PY'
import sys, math, wave, struct, random
out, LEN, BPM = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
sr = 44100; n = int(sr * LEN); beat = 60 / BPM
chords = [[220.00, 261.63, 329.63], [174.61, 220.00, 261.63], [196.00, 261.63, 329.63], [196.00, 246.94, 293.66]]
random.seed(4)
L = [0.0] * n; R = [0.0] * n
bar = beat * 4
for i in range(n):
    t = i / sr
    ch = chords[int(t // bar) % 4]
    pos = (t % bar) / bar
    env = 0.6 + 0.4 * math.sin(math.pi * pos)
    pad = sum(math.sin(2 * math.pi * f * t) + 0.3 * math.sin(2 * math.pi * 2 * f * t + 0.5) for f in ch) / 6
    bass = 0.5 * math.sin(2 * math.pi * ch[0] / 2 * t)
    bt = t % beat
    kick = math.sin(2 * math.pi * (55 + 90 * math.exp(-bt * 30)) * bt) * math.exp(-bt * 9) if int(t / beat) % 1 == 0 else 0
    ht = (t + beat / 2) % beat
    hat = (random.random() * 2 - 1) * math.exp(-ht * 60) * 0.35
    s = 0.22 * pad * env + 0.18 * bass + 0.55 * kick + 0.12 * hat
    fade = min(1, t / 1.5, (LEN - t) / 1.5)
    L[i] = s * fade; R[i] = (0.22 * pad * env * 0.95 + 0.18 * bass + 0.55 * kick + 0.12 * hat) * fade
w = wave.open(out, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
w.writeframes(b''.join(struct.pack('<hh', int(max(-1, min(1, a)) * 26000), int(max(-1, min(1, b)) * 26000)) for a, b in zip(L, R)))
w.close()
PY
f -i "$M/bed-drive.wav" -af "lowpass=f=9000,loudnorm=I=-20:TP=-2:LRA=11" -ar 44100 "$M/bed-drive.norm.wav" && mv "$M/bed-drive.norm.wav" "$M/bed-drive.wav"
ls -1 "$S" "$M"
