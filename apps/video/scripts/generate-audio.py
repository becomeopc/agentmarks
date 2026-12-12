#!/usr/bin/env python3
"""
Synthesizes bespoke, studio-grade editorial BGM and tactile UI SFX for AgentMarks
social videos (48 kHz, 16-bit stereo WAV). Zero external audio dependencies —
100% reproducible and royalty-free.
"""

import math
import os
import random
import struct
import wave

SR = 48000
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "audio")
os.makedirs(OUT_DIR, exist_ok=True)


def write_wav(path: str, left: list[float], right: list[float]) -> None:
    n = min(len(left), len(right))
    peak = max(1e-6, max(max(abs(x) for x in left[:n]), max(abs(x) for x in right[:n])))
    scale = min(1.0, 0.92 / peak)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray(n * 4)
        for i in range(n):
            l_val = max(-1.0, min(1.0, left[i] * scale))
            r_val = max(-1.0, min(1.0, right[i] * scale))
            struct.pack_into("<hh", frames, i * 4, int(l_val * 32767), int(r_val * 32767))
        wf.writeframes(frames)


def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def add_rhodes_note(
    left: list[float],
    right: list[float],
    start_s: float,
    dur_s: float,
    midi_note: float,
    amp: float,
    pan: float = 0.0,
) -> None:
    """Warm felt Rhodes electric piano tone with bell tine attack & gentle stereo chorus."""
    start_i = int(start_s * SR)
    n_samples = int((dur_s + 0.65) * SR)
    end_i = min(len(left), start_i + n_samples)
    hz = midi_to_hz(midi_note)
    l_gain = amp * math.cos((pan + 1.0) * math.pi / 4.0)
    r_gain = amp * math.sin((pan + 1.0) * math.pi / 4.0)
    two_pi = 2.0 * math.pi

    for idx in range(max(0, start_i), end_i):
        t = (idx - start_i) / SR
        if t < 0.012:
            env = t / 0.012
        elif t < dur_s:
            env = math.exp(-1.15 * (t - 0.012))
        else:
            rel_t = t - dur_s
            env = math.exp(-1.15 * max(0.0, dur_s - 0.012)) * math.exp(-6.5 * rel_t)
        if env < 1e-4:
            continue

        # Subtle bell tine transient + warm fundamental + soft 2nd/3rd harmonics
        tine = 0.22 * math.exp(-16.0 * t) * math.sin(two_pi * hz * 4.0 * t)
        trem = 1.0 + 0.045 * math.sin(two_pi * 3.8 * t)
        # Slight stereo detune for lush width
        s_l = (
            math.sin(two_pi * hz * t)
            + 0.24 * math.sin(two_pi * hz * 2.0 * t) * math.exp(-1.8 * t)
            + 0.07 * math.sin(two_pi * hz * 3.0 * t) * math.exp(-3.0 * t)
            + tine
        )
        s_r = (
            math.sin(two_pi * (hz * 1.0014) * t + 0.2)
            + 0.24 * math.sin(two_pi * (hz * 2.0014) * t + 0.2) * math.exp(-1.8 * t)
            + 0.07 * math.sin(two_pi * (hz * 3.0014) * t) * math.exp(-3.0 * t)
            + tine
        )
        val_l = s_l * env * trem * l_gain
        val_r = s_r * env * trem * r_gain
        left[idx] += val_l
        right[idx] += val_r


def add_bass_note(
    left: list[float],
    right: list[float],
    start_s: float,
    dur_s: float,
    midi_note: float,
    amp: float,
) -> None:
    """Warm round sub/electric bass."""
    start_i = int(start_s * SR)
    end_i = min(len(left), start_i + int((dur_s + 0.25) * SR))
    hz = midi_to_hz(midi_note)
    two_pi = 2.0 * math.pi
    for idx in range(max(0, start_i), end_i):
        t = (idx - start_i) / SR
        if t < 0.015:
            env = t / 0.015
        elif t < dur_s:
            env = math.exp(-0.9 * (t - 0.015))
        else:
            env = math.exp(-0.9 * max(0.0, dur_s - 0.015)) * math.exp(-12.0 * (t - dur_s))
        if env < 1e-4:
            continue
        sig = 0.82 * math.sin(two_pi * hz * t) + 0.18 * math.sin(two_pi * hz * 2.0 * t) * math.exp(-2.5 * t)
        v = sig * env * amp
        left[idx] += v
        right[idx] += v


def add_felt_kick(left: list[float], right: list[float], start_s: float, amp: float) -> None:
    """Soft muted lo-fi felt kick."""
    start_i = int(start_s * SR)
    end_i = min(len(left), start_i + int(0.18 * SR))
    phase = 0.0
    for idx in range(max(0, start_i), end_i):
        t = (idx - start_i) / SR
        freq = 50.0 + 78.0 * math.exp(-34.0 * t)
        phase += 2.0 * math.pi * freq / SR
        env = math.exp(-18.0 * t) * (1.0 - math.exp(-240.0 * t))
        v = math.sin(phase) * env * amp
        left[idx] += v
        right[idx] += v


def add_rim_tick(left: list[float], right: list[float], start_s: float, amp: float, pan: float = 0.15) -> None:
    """Organic soft wood/rim click on beats 2 & 4."""
    rng = random.Random(int(start_s * 1000))
    start_i = int(start_s * SR)
    end_i = min(len(left), start_i + int(0.055 * SR))
    l_g = amp * math.cos((pan + 1.0) * math.pi / 4.0)
    r_g = amp * math.sin((pan + 1.0) * math.pi / 4.0)
    for idx in range(max(0, start_i), end_i):
        t = (idx - start_i) / SR
        env = math.exp(-95.0 * t)
        tone = 0.65 * math.sin(2.0 * math.pi * 1120.0 * t) + 0.35 * math.sin(2.0 * math.pi * 1790.0 * t)
        noise = (rng.random() * 2.0 - 1.0) * 0.25 * math.exp(-180.0 * t)
        s = (tone + noise) * env
        left[idx] += s * l_g
        right[idx] += s * r_g


def add_shaker(left: list[float], right: list[float], start_s: float, amp: float, pan: float = -0.2) -> None:
    """Delicate brushed hi-hat / shaker pulse."""
    rng = random.Random(int(start_s * 48000))
    start_i = int(start_s * SR)
    end_i = min(len(left), start_i + int(0.045 * SR))
    l_g = amp * math.cos((pan + 1.0) * math.pi / 4.0)
    r_g = amp * math.sin((pan + 1.0) * math.pi / 4.0)
    prev = 0.0
    for idx in range(max(0, start_i), end_i):
        t = (idx - start_i) / SR
        w = rng.random() * 2.0 - 1.0
        hp = w - 0.82 * prev
        prev = w
        env = (t / 0.004 if t < 0.004 else math.exp(-85.0 * (t - 0.004)))
        s = hp * env
        left[idx] += s * l_g
        right[idx] += s * r_g


def apply_simple_reverb(left: list[float], right: list[float], mix: float = 0.22) -> None:
    """Light algorithmic multi-tap stereo reverb for lush Apple-style warmth."""
    n = len(left)
    taps_l = [(int(0.029 * SR), 0.42), (int(0.067 * SR), 0.28), (int(0.113 * SR), 0.18), (int(0.179 * SR), 0.11)]
    taps_r = [(int(0.037 * SR), 0.40), (int(0.079 * SR), 0.26), (int(0.131 * SR), 0.17), (int(0.197 * SR), 0.10)]
    wet_l = [0.0] * n
    wet_r = [0.0] * n
    for delay, gain in taps_l:
        for i in range(delay, n):
            wet_l[i] += left[i - delay] * gain
    for delay, gain in taps_r:
        for i in range(delay, n):
            wet_r[i] += right[i - delay] * gain
    # Gentle low-pass smoothing on reverb tail
    lp_l = 0.0
    lp_r = 0.0
    for i in range(n):
        lp_l = lp_l * 0.78 + wet_l[i] * 0.22
        lp_r = lp_r * 0.78 + wet_r[i] * 0.22
        left[i] = left[i] * (1.0 - mix * 0.4) + lp_l * mix
        right[i] = right[i] * (1.0 - mix * 0.4) + lp_r * mix


def generate_bgm() -> None:
    """34.5s warm editorial Rhodes + lo-fi groove BGM (108 BPM, D major 9)."""
    dur_s = 34.5
    n = int(dur_s * SR)
    left = [0.0] * n
    right = [0.0] * n

    bpm = 108.0
    beat = 60.0 / bpm  # 0.5556s per beat, 2.222s per bar (4 beats)

    # Warm uplifting progression in D Major:
    # Bar 0: Dmaj9  | Bar 1: Bm9   | Bar 2: Gmaj9  | Bar 3: A13sus4
    chords = [
        (50, [62, 66, 69, 73, 76]),  # Dmaj9 (D3 bass; D4 F#4 A4 C#5 E5)
        (47, [59, 62, 66, 69, 73]),  # Bm9
        (43, [59, 62, 66, 69, 74]),  # Gmaj9
        (45, [61, 64, 67, 69, 74]),  # A13sus4
    ]

    # 16 bars covers ~35.5s; groove runs bars 2..12 (~4.4s..28.9s), resolves cleanly on bars 13..15
    for bar in range(15):
        bar_t = bar * 4.0 * beat
        if bar_t >= 33.2:
            break
        bass_root, voicing = chords[bar % 4]

        # Scene 6 End Card (bar >= 13, ~28.9s+): lush final Dmaj9 sustained resolution
        if bar >= 13:
            if bar == 13:
                for idx_v, note in enumerate(chords[0][1]):
                    add_rhodes_note(
                        left, right, bar_t + idx_v * 0.045, 4.2, note, 0.145, pan=-0.35 + idx_v * 0.17
                    )
                add_bass_note(left, right, bar_t, 4.0, 50, 0.24)
            continue

        # Rolled Rhodes chord on beat 1
        chord_amp = 0.125 if bar < 2 else 0.135
        for idx_v, note in enumerate(voicing):
            add_rhodes_note(
                left,
                right,
                bar_t + idx_v * 0.024,
                2.0 * beat,
                note,
                chord_amp,
                pan=-0.38 + idx_v * 0.19,
            )

        # Syncopated warm chord answer on beat 2.5
        if bar >= 1:
            for idx_v, note in enumerate(voicing[1:4]):
                add_rhodes_note(
                    left,
                    right,
                    bar_t + 2.5 * beat + idx_v * 0.018,
                    1.3 * beat,
                    note,
                    chord_amp * 0.68,
                    pan=-0.2 + idx_v * 0.2,
                )

        # Warm bass pulse (enters softly bar 1, fuller from bar 2)
        if bar >= 1:
            bass_amp = 0.18 if bar == 1 else 0.24
            add_bass_note(left, right, bar_t, 1.8 * beat, bass_root, bass_amp)
            add_bass_note(left, right, bar_t + 2.5 * beat, 1.2 * beat, bass_root + 7 if bar % 2 == 1 else bass_root, bass_amp * 0.78)

        # Crisp micro-percussion groove (bars 2..12: 4.4s to 28.9s)
        if 2 <= bar <= 12:
            add_felt_kick(left, right, bar_t + 0.0 * beat, 0.34)
            add_felt_kick(left, right, bar_t + 2.5 * beat, 0.26)
            add_rim_tick(left, right, bar_t + 1.0 * beat, 0.16, pan=0.22)
            add_rim_tick(left, right, bar_t + 3.0 * beat, 0.18, pan=0.18)
            for step in range(8):
                shaker_amp = 0.055 if step % 2 == 0 else 0.032
                add_shaker(left, right, bar_t + step * 0.5 * beat, shaker_amp, pan=-0.28 if step % 2 == 0 else 0.24)

        # Uplifting sparkling high Rhodes melody / arpeggio on Scene 5 payoff (bars 11..12, ~24.4s..28.9s)
        if bar in (11, 12):
            melody = [74, 78, 81, 85, 86, 81, 78, 76] if bar == 11 else [78, 81, 86, 88, 86, 85, 81, 78]
            for s_i, m_note in enumerate(melody):
                add_rhodes_note(
                    left,
                    right,
                    bar_t + s_i * 0.5 * beat,
                    0.7 * beat,
                    m_note,
                    0.078,
                    pan=-0.35 + (s_i % 4) * 0.24,
                )

    apply_simple_reverb(left, right, mix=0.25)

    # Smooth fade-in (0.6s) and graceful end fade-out (32.0s -> 34.4s)
    fade_in = int(0.6 * SR)
    for i in range(fade_in):
        g = i / fade_in
        left[i] *= g
        right[i] *= g

    fade_start = int(31.8 * SR)
    fade_end = int(34.3 * SR)
    for i in range(fade_start, n):
        g = max(0.0, 1.0 - (i - fade_start) / max(1, fade_end - fade_start))
        g = g * g
        left[i] *= g
        right[i] *= g

    write_wav(os.path.join(OUT_DIR, "bgm-social-34s.wav"), left, right)


def generate_sfx() -> None:
    # 1. Soft linen-paper whoosh (0.38s)
    n = int(0.38 * SR)
    l, r = [0.0] * n, [0.0] * n
    rng = random.Random(42)
    lp1, lp2 = 0.0, 0.0
    for i in range(n):
        t = i / SR
        env = math.sin(math.pi * min(1.0, t / 0.36)) ** 1.6
        # Sweeping cutoff for organic air movement
        alpha = 0.04 + 0.16 * math.sin(math.pi * min(1.0, t / 0.36))
        w = rng.random() * 2.0 - 1.0
        lp1 = lp1 + alpha * (w - lp1)
        lp2 = lp2 + (alpha * 0.7) * (lp1 - lp2)
        bp = lp1 - lp2
        pan = -0.25 + 0.5 * (t / 0.38)
        l[i] = bp * env * (0.7 - pan * 0.3) * 1.4
        r[i] = bp * env * (0.7 + pan * 0.3) * 1.4
    write_wav(os.path.join(OUT_DIR, "whoosh-soft.wav"), l, r)

    # 2. Tactile mechanical/MacBook key tap (0.09s)
    n = int(0.09 * SR)
    l, r = [0.0] * n, [0.0] * n
    rng = random.Random(7)
    for i in range(n):
        t = i / SR
        body = math.sin(2.0 * math.pi * (420.0 * math.exp(-22.0 * t) + 190.0) * t) * math.exp(-75.0 * t)
        click = (rng.random() * 2.0 - 1.0) * math.exp(-280.0 * t) * 0.45
        snap = math.sin(2.0 * math.pi * 2400.0 * t) * math.exp(-190.0 * t) * 0.25
        v = (body * 0.7 + click + snap) * 0.9
        l[i] = v
        r[i] = v
    write_wav(os.path.join(OUT_DIR, "key-tap.wav"), l, r)

    # 3. Crisp UI mouse click (0.11s)
    n = int(0.11 * SR)
    l, r = [0.0] * n, [0.0] * n
    rng = random.Random(19)
    for i in range(n):
        t = i / SR
        down = math.sin(2.0 * math.pi * 1650.0 * t) * math.exp(-140.0 * t) * 0.75
        thump = math.sin(2.0 * math.pi * 310.0 * t) * math.exp(-90.0 * t) * 0.55
        up = 0.0
        if t > 0.032:
            tu = t - 0.032
            up = math.sin(2.0 * math.pi * 2150.0 * tu) * math.exp(-160.0 * tu) * 0.42
        noise = (rng.random() * 2.0 - 1.0) * math.exp(-260.0 * t) * 0.35
        v = down + thump + up + noise
        l[i] = v
        r[i] = v
    write_wav(os.path.join(OUT_DIR, "ui-click.wav"), l, r)

    # 4. Subtle MCP tool pop (0.14s)
    n = int(0.14 * SR)
    l, r = [0.0] * n, [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / SR
        freq = 540.0 + 380.0 * (1.0 - math.exp(-38.0 * t))
        phase += 2.0 * math.pi * freq / SR
        env = math.exp(-28.0 * t) * min(1.0, t / 0.004)
        v = (math.sin(phase) + 0.18 * math.sin(phase * 2.0)) * env * 0.75
        l[i] = v
        r[i] = v
    write_wav(os.path.join(OUT_DIR, "tool-pop.wav"), l, r)

    # 5. Connect success chime — warm two-note A5 -> D6 crystalline marimba (0.75s)
    n = int(0.75 * SR)
    l, r = [0.0] * n, [0.0] * n
    notes = [(0.0, 81, 0.55, -0.18), (0.095, 86, 0.75, 0.18)]  # A5 -> D6
    for start_s, midi_n, amp, pan in notes:
        si = int(start_s * SR)
        hz = midi_to_hz(midi_n)
        lg = amp * math.cos((pan + 1.0) * math.pi / 4.0)
        rg = amp * math.sin((pan + 1.0) * math.pi / 4.0)
        for i in range(si, n):
            t = (i - si) / SR
            env = min(1.0, t / 0.005) * math.exp(-5.8 * t)
            s = (
                math.sin(2.0 * math.pi * hz * t)
                + 0.25 * math.sin(2.0 * math.pi * hz * 2.0 * t) * math.exp(-10.0 * t)
                + 0.08 * math.sin(2.0 * math.pi * hz * 3.0 * t) * math.exp(-16.0 * t)
            ) * env
            l[i] += s * lg
            r[i] += s * rg
    apply_simple_reverb(l, r, mix=0.25)
    write_wav(os.path.join(OUT_DIR, "chime-connect.wav"), l, r)

    # 6. Tidy payoff chime — lush ascending Dmaj9 arpeggio shimmer (1.15s)
    n = int(1.15 * SR)
    l, r = [0.0] * n, [0.0] * n
    arp = [(0.0, 74, 0.45, -0.3), (0.065, 78, 0.48, -0.1), (0.13, 81, 0.52, 0.12), (0.195, 88, 0.58, 0.32)]
    for start_s, midi_n, amp, pan in arp:
        si = int(start_s * SR)
        hz = midi_to_hz(midi_n)
        lg = amp * math.cos((pan + 1.0) * math.pi / 4.0)
        rg = amp * math.sin((pan + 1.0) * math.pi / 4.0)
        for i in range(si, n):
            t = (i - si) / SR
            env = min(1.0, t / 0.006) * math.exp(-4.2 * t)
            s = (
                math.sin(2.0 * math.pi * hz * t)
                + 0.22 * math.sin(2.0 * math.pi * hz * 2.0 * t) * math.exp(-9.0 * t)
            ) * env
            l[i] += s * lg
            r[i] += s * rg
    apply_simple_reverb(l, r, mix=0.32)
    write_wav(os.path.join(OUT_DIR, "chime-tidy.wav"), l, r)

    # 7. Subtle end-card lockup shimmer (0.9s)
    n = int(0.9 * SR)
    l, r = [0.0] * n, [0.0] * n
    for start_s, midi_n, amp, pan in [(0.0, 74, 0.36, -0.2), (0.05, 81, 0.40, 0.2)]:
        si = int(start_s * SR)
        hz = midi_to_hz(midi_n)
        lg = amp * math.cos((pan + 1.0) * math.pi / 4.0)
        rg = amp * math.sin((pan + 1.0) * math.pi / 4.0)
        for i in range(si, n):
            t = (i - si) / SR
            env = min(1.0, t / 0.015) * math.exp(-4.0 * t)
            s = math.sin(2.0 * math.pi * hz * t) * env
            l[i] += s * lg
            r[i] += s * rg
    apply_simple_reverb(l, r, mix=0.35)
    write_wav(os.path.join(OUT_DIR, "end-resolve.wav"), l, r)


if __name__ == "__main__":
    generate_bgm()
    generate_sfx()
    print("Generated studio BGM + 7 UI SFX in", OUT_DIR)
