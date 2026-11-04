# SGTX explainer — ambient corporate music bed (synthesized, royalty-free by construction)
# Warm pad progression Am9 → Fmaj9 → Cmaj9 → G6, soft bass, gentle plucks, subtle shimmer.
import numpy as np, wave, sys

SR = 48000
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 155.0
OUT = sys.argv[2] if len(sys.argv) > 2 else "/home/z/my-project/video-work/music.wav"
rng = np.random.default_rng(42)

BAR = 8.0  # seconds per chord
CHORDS = [
    dict(root=110.00, notes=[220.00, 261.63, 329.63, 493.88]),   # A2; A3 C4 E4 B4 (Am9)
    dict(root=87.31,  notes=[174.61, 220.00, 261.63, 392.00]),   # F2; F3 A3 C4 G4 (Fmaj9)
    dict(root=130.81, notes=[261.63, 329.63, 392.00, 587.33]),   # C3; C4 E4 G4 D5 (Cmaj9)
    dict(root=98.00,  notes=[196.00, 246.94, 293.66, 329.63]),   # G2; G3 B3 D4 E4 (G6)
]

N = int(SR * DUR)
L = np.zeros(N); R = np.zeros(N)
t_all = np.arange(N) / SR

def env_bar(k, n):
    """slow attack/release envelope for bar k of length n"""
    e = np.ones(n)
    a = int(2.2 * SR); r = int(2.8 * SR)
    a = min(a, n // 2); r = min(r, n // 2)
    e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    e[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return e

def lowpass(x, alpha=0.12):
    y = np.empty_like(x); acc = 0.0
    for i in range(len(x)):  # one-pole; fine for shimmer only (short arrays not used here)
        acc += alpha * (x[i] - acc); y[i] = acc
    return y

pos = 0.0
bar_idx = 0
while pos < DUR:
    chord = CHORDS[bar_idx % 4]
    n = int(min(BAR, DUR - pos) * SR)
    s0 = int(pos * SR)
    e = env_bar(bar_idx, n)
    tt = np.arange(n) / SR
    # pad — detuned sines, stereo width
    padL = np.zeros(n); padR = np.zeros(n)
    for f in chord["notes"]:
        det = f * 0.0016
        padL += np.sin(2 * np.pi * (f - det) * tt + rng.uniform(0, 6.28))
        padR += np.sin(2 * np.pi * (f + det) * tt + rng.uniform(0, 6.28))
    padL *= e * 0.045; padR *= e * 0.045
    # bass — root, soft
    bass = np.sin(2 * np.pi * chord["root"] * tt) * e * 0.075
    # gentle plucks on 1/4 notes cycling chord tones (quiet, decaying)
    for step in range(0, int(min(BAR, DUR - pos) / 0.5)):
        f = chord["notes"][(bar_idx * 3 + step) % len(chord["notes"])] * 2
        sn = int(0.9 * SR); ss = s0 + int(step * 0.5 * SR)
        if ss + sn > N: sn = N - ss
        if sn <= 0: break
        ts = np.arange(sn) / SR
        decay = np.exp(-ts * 5.5)
        tone = np.sin(2 * np.pi * f * ts) * decay * 0.016
        if (step % 2) == 0: L[ss:ss+sn] += tone * 0.8; R[ss:ss+sn] += tone * 0.35
        else:               L[ss:ss+sn] += tone * 0.35; R[ss:ss+sn] += tone * 0.8
    e0, e1 = s0, s0 + n
    L[e0:e1] += padL + bass; R[e0:e1] += padR + bass
    pos += BAR; bar_idx += 1

# very subtle air shimmer
noise = rng.standard_normal(N) * 0.0016
# cheap FFT lowpass for the noise (fast)
spec = np.fft.rfft(noise)
freqs = np.fft.rfftfreq(N, 1 / SR)
spec *= np.exp(-(freqs / 900) ** 2)
noise = np.fft.irfft(spec, N)
L += noise; R += noise * 0.92

# master fades + soft saturation + normalize
fade_in = int(3.0 * SR); fade_out = int(6.0 * SR)
L[:fade_in] *= np.linspace(0, 1, fade_in) ** 2; R[:fade_in] *= np.linspace(0, 1, fade_in) ** 2
L[-fade_out:] *= np.linspace(1, 0, fade_out) ** 2; R[-fade_out:] *= np.linspace(1, 0, fade_out) ** 2
L = np.tanh(L * 1.2) / 1.2; R = np.tanh(R * 1.2) / 1.2
peak = max(np.abs(L).max(), np.abs(R).max())
L *= 0.42 / peak; R *= 0.42 / peak

stereo = np.empty(N * 2)
stereo[0::2] = L; stereo[1::2] = R
pcm = (stereo * 32767).astype(np.int16)
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f"music: {DUR}s → {OUT}")
