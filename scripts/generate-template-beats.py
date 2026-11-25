#!/usr/bin/env python3
"""
Generates the bundled template beats (android/app/src/main/assets/template-music/beat-<bpm>.m4a).
Everything is synthesised with ffmpeg's aevalsrc (no samples, no third-party audio), so the
output is ours to ship (CC0). Needs ffmpeg on PATH. Run from the repo root:

    python3 scripts/generate-template-beats.py

Structure (bar = 4 beats): 1 intro bar (pad + riser) -> impact on bar 2 -> drums + bass,
riser in the last bar of every 4-bar phrase, impact on every phrase start. Template scenes that
are one bar long land their transitions on the downbeats.
"""
import os
import subprocess
import sys

OUT_DIR = os.path.join('android', 'app', 'src', 'main', 'assets', 'template-music')

STYLES = {
    # bpm: kicks (beats in a bar), snares, hat step (beats), weights [kick, snare, hats, bass, pad, fx]
    96: dict(kicks=[0, 1.5, 2.5], snares=[1, 3], hat=0.5, weights=[1.0, 0.55, 0.22, 0.55, 0.30, 0.45]),
    120: dict(kicks=[0, 1, 2, 3], snares=[1, 3], hat=0.5, weights=[0.95, 0.5, 0.25, 0.45, 0.28, 0.4]),
    80: dict(kicks=[0, 2.5], snares=[2], hat=0.5, weights=[0.8, 0.45, 0.16, 0.45, 0.45, 0.35]),
}
BARS = 16
RATE = 44100

# Bass roots and pad chords per bar (A minor, F, C, G).
ROOTS = [55.0, 43.65, 65.41, 49.0]
CHORDS = [(220.0, 261.63, 329.63), (174.61, 220.0, 261.63), (261.63, 329.63, 392.0), (196.0, 246.94, 293.66)]


def pick(values, n):
    """Nested if() choosing values[n] (n = expression 0..3)."""
    expr = f'{values[-1]}'
    for i in range(len(values) - 2, -1, -1):
        expr = f'if(eq({n},{i}),{values[i]},{expr})'
    return expr


def build(bpm, style):
    b = 60.0 / bpm
    bar = 4 * b
    phrase = 4 * bar
    dur = BARS * bar
    on = f'gte(t,{bar})'  # drums start after the intro bar
    since = lambda beat: f'mod(t-{beat * b},{bar})'
    n = f'mod(floor(t/{bar}),4)'
    x_phrase = f'mod(t-{bar},{phrase})'

    kick = '+'.join(f'sin(2*PI*(45*{since(k)}+3.6*(1-exp(-25*{since(k)}))))*exp(-7*{since(k)})' for k in style['kicks'])
    boom = f'sin(2*PI*38*{x_phrase})*exp(-2.2*{x_phrase})*{on}'
    kick_src = f'({kick})*{on}*0.9+{boom}*0.8'

    snare = '+'.join(f'((random(0)*2-1)*exp(-20*{since(s)})*0.8+sin(2*PI*185*{since(s)})*exp(-35*{since(s)})*0.6)' for s in style['snares'])
    snare_src = f'({snare})*{on}'

    hat_period = style['hat'] * b
    hat_src = f'(random(1)*2-1)*exp(-70*mod(t,{hat_period}))*(0.6+0.4*mod(floor(t/{hat_period}),2))*{on}'

    root = pick(ROOTS, n)
    env = '+'.join(f'exp(-1.6*{since(k)})' for k in style['kicks'][:2])
    bass_src = f'tanh(1.8*sin(2*PI*{root}*t))*min(1,{env})*{on}'

    tones = []
    for i in range(3):
        f = pick([c[i] for c in CHORDS], n)
        tones.append(f'(sin(2*PI*{f}*t*(1+0.002*sin(2*PI*5*t)))+0.3*sin(4*PI*{f}*t))')
    x_bar = f'mod(t,{bar})'
    pad_src = f'({"+".join(tones)})/3.9*(1-exp(-3*{x_bar}))*exp(-0.25*{x_bar})'

    riser_on = f'if(lt(t,{bar}),t/{bar},if(gt({x_phrase},{3 * bar}),({x_phrase}-{3 * bar})/{bar},0))'
    crash = f'exp(-3*{x_phrase})*{on}'
    fx_src = f'(random(2)*2-1)*(pow({riser_on},2)*0.7+{crash}*0.6)'

    sources = [
        (kick_src, ''),
        (snare_src, ',highpass=f=180,aecho=0.8:0.5:60:0.25'),
        (hat_src, ',highpass=f=7000'),
        (bass_src, ',lowpass=f=900'),
        (pad_src, ',lowpass=f=2600,aecho=0.8:0.6:180|340:0.35|0.25'),
        (fx_src, ',highpass=f=1500,aecho=0.8:0.6:120:0.3'),
    ]
    args = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error']
    for expr, _ in sources:
        args += ['-f', 'lavfi', '-i', f"aevalsrc=exprs='{expr}':s={RATE}:d={dur:.3f}"]
    chains = [f'[{i}:a]volume={style["weights"][i]}{flt}[s{i}]' for i, (_, flt) in enumerate(sources)]
    mix = ''.join(f'[s{i}]' for i in range(len(sources)))
    fade_start = dur - 1.5
    graph = ';'.join(chains) + f';{mix}amix=inputs={len(sources)}:normalize=0,volume=1.6,' \
        f'acompressor=threshold=0.2:ratio=3:attack=5:release=120,alimiter=limit=0.89,' \
        f'afade=t=out:st={fade_start:.3f}:d=1.5,aformat=channel_layouts=stereo[out]'
    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, f'beat-{bpm}.m4a')
    args += ['-filter_complex', graph, '-map', '[out]', '-c:a', 'aac', '-b:a', '128k', out]
    subprocess.run(args, check=True)
    return out


if __name__ == '__main__':
    for bpm, style in STYLES.items():
        path = build(bpm, style)
        print(f'{path}  {os.path.getsize(path) // 1024} KB', file=sys.stderr)
