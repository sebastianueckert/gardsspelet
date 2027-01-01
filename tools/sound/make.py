"""Cuts, cleans and evens out the sounds of the game. Run: python3 tools/sound/make.py <pack> <0ad> public/sounds

<pack>  the unpacked npm package game-sound-effects 0.2.6 (CC0), folder public/sounds
<0ad>   the folder audio/ out of public.zip in the Ubuntu package 0ad-data 0.0.26 (CC BY-SA 3.0)
Needs ffmpeg and numpy. Who made what is in public/sounds/CREDITS.txt; keep it up to date.
"""
import subprocess, sys
from pathlib import Path
import numpy as np

pack, zeroad, out = map(Path, sys.argv[1:4])
RATE = 44100
OGA, FREE, STEP, RPG = pack / 'opengameart', pack / 'freesound', pack / 'impact-sounds', pack / 'rpg-audio'
FAUNA, DAY, HORSE, WIND = zeroad / 'actor/fauna/animal', zeroad / 'ambient/dayscape', zeroad / 'actor/mounted/movement', zeroad / 'ambient/weather'

# name: file, from, seconds, lowest frequency to keep
CLIPS = {
    'bird.1': (OGA / 'bird-1.mp3', 0, 5, 1500),
    'bird.2': (OGA / 'bird-2.mp3', 0.1, 2.1, 1500),
    'bird.3': (OGA / 'bird-2.mp3', 3.5, 1.5, 1500),
    'bird.4': (OGA / 'bird-3.mp3', 0, 3.5, 1500),
    'bird.5': (OGA / 'forest-1.mp3', 0.35, 4.85, 1000),
    'bird.6': (OGA / 'forest-1.mp3', 5.3, 4.1, 1000),
    'bird.7': (OGA / 'forest-1.mp3', 9.45, 4.2, 1000),
    'bird.8': (DAY / 'day_temperate_11.ogg', 4.85, 2.6, 1000),
    'bird.9': (DAY / 'day_temperate_11.ogg', 17.85, 2.8, 1000),
    'cluck.1': (FAUNA / 'chicken_11.ogg', 0, 1.8, 200),
    'cluck.2': (FAUNA / 'chicken_12.ogg', 0.38, 2.05, 200),
    'cluck.3': (FAUNA / 'chicken_13.ogg', 0.15, 2.35, 200),
    'cluck.4': (FREE / 'chicken-1.mp3', 0.1, 1.05, 200),
    'cackle.1': (FREE / 'chicken-3.mp3', 0.35, 1.25, 200),
    'crow.1': (FREE / 'rooster-1.mp3', 0, 1.95, 200),
    'crow.2': (FREE / 'rooster-2.mp3', 0, 2.8, 200),
    'crow.3': (FREE / 'rooster-4.mp3', 0, 1.9, 200),
    'neigh.1': (OGA / 'horse-1.mp3', 0, 1.5, 150),
    'snort.1': (FAUNA / 'horse_idle1.ogg', 0, 1.39, 100),
    'snort.2': (FAUNA / 'horse_idle2.ogg', 0.2, 0.9, 100),
    'hoof.1': (HORSE / 'mstep113.ogg', 0.43, 0.14, 80),
    'hoof.2': (HORSE / 'mstep113.ogg', 0.99, 0.14, 80),
    'hoof.3': (HORSE / 'mstep113.ogg', 1.555, 0.14, 80),
    'hoof.4': (HORSE / 'mstep111.ogg', 0.44, 0.14, 80),
    'meow.1': (OGA / 'cat-1.mp3', 0.05, 0.85, 200),
    'meow.2': (OGA / 'cat-2.mp3', 0, 0.95, 200),
    'woof.1': (OGA / 'dog-1.mp3', 0, 0.3, 100),
    'woof.2': (OGA / 'dog-2.mp3', 0, 0.35, 100),
    'woof.3': (OGA / 'dog-5.mp3', 0, 0.28, 100),
    'sow.1': (OGA / 'sprinkle-1.mp3', 0.55, 0.5, 300),
    'sow.2': (OGA / 'sprinkle-1.mp3', 1.7, 0.5, 300),
    'water.1': (OGA / 'water_flow-1.mp3', 0.5, 0.9, 300),
    'water.2': (OGA / 'water_flow-1.mp3', 2, 0.9, 300),
    'cut.1': (OGA / 'leaves-1.mp3', 0, 0.75, 200),
    'cut.2': (OGA / 'leaves-3.mp3', 0, 0.72, 200),
    'coin.1': (RPG / 'handleCoins.mp3', 0, 0.55, 200),
    'coin.2': (RPG / 'handleCoins2.mp3', 0, 0.45, 200),
    'hammer.1': (OGA / 'hammer-1.mp3', 0, 0.25, 100),
    'bell.1': (OGA / 'bicycle_bell-1.mp3', 0, 1.2, 300),
    'creak.1': (RPG / 'creak1.mp3', 0, 0.65, 150),
    'creak.2': (RPG / 'creak2.mp3', 0, 0.86, 150),
    'creak.3': (RPG / 'creak3.mp3', 0, 0.36, 150),
    'sack.1': (RPG / 'cloth1.mp3', 0, 0.62, 150),
    'sack.2': (RPG / 'cloth3.mp3', 0, 0.49, 150),
    'baa.1': (OGA / 'sheep-1.mp3', 0.03, 0.95, 150),
    'baa.2': (OGA / 'sheep-2.mp3', 0.28, 0.56, 150),
    'baa.3': (OGA / 'sheep-3.mp3', 0.03, 0.74, 150),
    'moo.1': (OGA / 'cow-1.mp3', 0.12, 1.08, 80),
    'gust.1': (WIND / 'windleaves_10.ogg', 0, 4.7, 100),
    'gust.2': (WIND / 'windleaves_11.ogg', 0, 4.7, 100),
    **{f'grass.{i + 1}': (STEP / f'footstep_grass_00{i}.mp3', 0, 0.3, 60) for i in range(5)},
    **{f'snow.{i + 1}': (STEP / f'footstep_snow_00{i}.mp3', 0, 0.45, 60) for i in range(5)},
}
SHARP = ('hoof', 'woof', 'grass', 'snow', 'hammer', 'bell', 'coin')  # begin at once, without a fade
LEVEL, PEAK = 10 ** (-20 / 20), 10 ** (-2 / 20)


def read(file, start, seconds, low):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(file), '-ac', '1', '-ar', str(RATE), '-af', f'highpass=f={low}:p=2,highpass=f={low}:p=2', '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32)
    return a[int(start * RATE):int((start + seconds) * RATE)].astype(np.float64)


def peep(seed):
    """Chicks: there was no free recording, so these few pips are made here. Each falls from about 4.4 to 3 kHz."""
    dice, parts = np.random.default_rng(seed), []
    for _ in range(2 + seed % 2):
        n = int(RATE * dice.uniform(0.08, 0.12))
        k = np.linspace(0, 1, n)
        f = dice.uniform(4100, 4600) * (1 - 0.32 * k ** 0.7)
        phase = 2 * np.pi * np.cumsum(f) / RATE
        parts += [(np.sin(phase) + 0.12 * np.sin(2 * phase)) * np.sin(np.pi * k ** 0.6) ** 1.5, np.zeros(int(RATE * dice.uniform(0.1, 0.22)))]
    return np.concatenate(parts)


def crackle(seed):
    """The fire in the oven, made here: a soft roar with small snaps of burning wood."""
    dice, n = np.random.default_rng(90 + seed), int(RATE * 2.6)
    f = np.fft.rfftfreq(n, 1 / RATE)
    roar = np.fft.irfft(np.fft.rfft(dice.standard_normal(n)) * np.exp(-((np.log2(np.maximum(f, 1) / 220)) / 1.1) ** 2), n)
    a = roar / np.abs(roar).max() * 0.16 * (1 + 0.4 * np.sin(np.linspace(0, 9, n) + seed))
    for at in np.sort(dice.uniform(0.05, 2.4, 26)):
        m = int(RATE * dice.uniform(0.003, 0.014))
        snap = np.convolve(dice.standard_normal(m), np.ones(5) / 5, 'same') * np.exp(-np.linspace(0, 6, m))
        i = int(at * RATE)
        a[i:i + m] += snap * dice.uniform(0.15, 1) ** 2
    return a


def even(a, sharp):
    """The same loudness for all, measured where there is sound, with soft ends."""
    n = int(RATE * 0.02)
    rms = np.sqrt((a[: len(a) // n * n].reshape(-1, n) ** 2).mean(1))
    loud = np.sqrt((rms[rms > rms.max() / 6] ** 2).mean())
    a = a * min(LEVEL / loud, PEAK / np.abs(a).max())
    start, end = int(RATE * (0.002 if sharp else 0.03)), int(min(RATE * 0.15, len(a) / 3))
    a[:start] *= np.linspace(0, 1, start)
    a[-end:] *= np.linspace(1, 0, end) ** 2
    return a


out.mkdir(parents=True, exist_ok=True)
for old in out.glob('*.mp3'):
    old.unlink()
sounds = {name: even(read(*c), name.startswith(SHARP)) for name, c in CLIPS.items()}
sounds.update({f'peep.{i}': even(peep(i), True) for i in (1, 2, 3)})
sounds.update({f'crackle.{i}': even(crackle(i), False) for i in (1, 2, 3)})
for name, a in sounds.items():
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '72k', str(out / f'{name}.mp3')],
                   input=a.astype(np.float32).tobytes(), check=True)
print(len(sounds), 'sounds,', sum(p.stat().st_size for p in out.glob('*.mp3')) // 1024, 'KB')
