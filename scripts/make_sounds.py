"""Generates the rest-over alarm sounds in public/sounds (original, made from sine waves).

Usage: python3 scripts/make_sounds.py public/sounds
Every sound is matched to the same perceived loudness, so switching sounds doesn't change the volume.
The Android build copies these files into the app for the notification.
"""
import sys
import wave

import numpy as np

SR = 32000
LOUDNESS = 0.42  # A-weighted level of the loudest 125 ms, about 5 dB under the first alarm (Android app 1.0.7)


def note(freq, dur, decay=None, partials=((1, 1.0),), attack=0.004, release=0.03):
    """One note. `decay` is the time constant of a struck sound; None holds the note."""
    t = np.arange(int(SR * dur)) / SR
    x = np.zeros_like(t)
    for ratio, level in partials:
        # higher partials of a struck object die away faster
        env = np.exp(-t * ratio**0.7 / decay) if decay else 1.0
        x += level * env * np.sin(2 * np.pi * freq * ratio * t)
    return x * np.minimum(1, t / attack) * np.minimum(1, (dur - t) / release)


def mix(*events):
    out = np.zeros(int(SR * max(at + len(x) / SR for at, x in events)) + 1)
    for at, x in events:
        i = int(at * SR)
        out[i:i + len(x)] += x
    return out


BRIGHT = ((1, 1.0), (2, 0.45), (3, 0.3))
CHIME = ((1, 1.0), (2, 0.35), (3, 0.12))
BELL = ((0.5, 0.35), (1, 1.0), (1.19, 0.5), (1.5, 0.35), (2, 0.6), (2.74, 0.3), (3.76, 0.15))
WOOD = ((1, 1.0), (3.93, 0.3), (9.2, 0.06))

SOUNDS = {
    # the original three beeps
    'beep': lambda: mix(*[(i * 0.28, np.tanh(1.6 * note(f, 0.2, partials=BRIGHT))) for i, f in enumerate((880, 880, 1175))]),
    # two soft notes, like a doorbell
    'chime': lambda: mix((0, note(1047, 1.1, 0.35, CHIME)), (0.28, note(784, 1.4, 0.45, CHIME))),
    # two strikes of a gym round bell
    'bell': lambda: mix((0, note(1320, 0.9, 0.4, BELL, attack=0.001)), (0.32, note(1320, 1.5, 0.5, BELL, attack=0.001))),
    # quick rising wooden notes
    'marimba': lambda: mix(*[(i * 0.13, note(f, 0.7, 0.16, WOOD, attack=0.002)) for i, f in enumerate((523, 659, 784, 1047))]),
    # sports watch: beep-beep, beep-beep
    'watch': lambda: mix(*[(at, note(2093, 0.075, partials=((1, 1.0), (3, 0.12)), release=0.008)) for at in (0, 0.13, 0.5, 0.63)]),
    # warm low tone that swells twice
    'soft': lambda: mix(*[(at, note(440, 0.45, partials=((1, 1.0), (1.5, 0.5), (2, 0.3)), attack=0.12, release=0.25)) for at in (0, 0.5)]),
}


def a_weighted_peak(x):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    f2 = f**2
    with np.errstate(divide='ignore', invalid='ignore'):
        w = 1.2589 * (12194**2 * f2**2) / ((f2 + 20.6**2) * np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2)) * (f2 + 12194**2))
    y = np.fft.irfft(np.fft.rfft(x) * np.nan_to_num(w), len(x))
    n = int(0.125 * SR)
    return np.sqrt(np.max(np.convolve(y**2, np.ones(n) / n, 'full')))


for name, make in SOUNDS.items():
    x = make()
    for _ in range(20):  # round off peaks that would clip, and make up the level
        x = x * LOUDNESS / a_weighted_peak(x)
        peak = np.abs(x).max()
        if peak <= 0.95:
            break
        x = np.tanh(x * 0.9)
    assert peak < 1, f'{name} clips'
    with wave.open(f'{sys.argv[1]}/{name}.wav', 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print(f'{name}: {len(x) / SR:.2f}s peak {peak:.2f}')
