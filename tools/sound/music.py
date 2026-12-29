"""Makes the background music equally loud and evens out its swells. Run: python3 tools/sound/music.py <0ad> public/music

<0ad>  the folder audio/ out of public.zip in the Ubuntu package 0ad-data 0.0.26 (CC BY-SA 3.0)
Needs ffmpeg. The credits are in public/sounds/CREDITS.txt.
"""
import re, subprocess, sys
from pathlib import Path

zeroad, out = map(Path, sys.argv[1:3])
PIECES = {
    'as-seasons-change': zeroad / 'music/As_Seasons_Change.ogg',
    'mountain-idyll': zeroad / 'music/Mountain_Idyll.ogg',
}
LOUD = -20  # LUFS


def loudness(file, filters):
    log = subprocess.run(['ffmpeg', '-nostats', '-i', str(file), '-af', f'{filters},ebur128', '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', log)[-1])


out.mkdir(parents=True, exist_ok=True)
for name, file in PIECES.items():
    even = f'volume={-24 - loudness(file, "anull")}dB,acompressor=threshold=-26dB:ratio=3:attack=60:release=900:makeup=1'
    even += f',volume={LOUD - loudness(file, even)}dB,alimiter=limit=0.9:level=false'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(file), '-map', 'a', '-af', even, '-ar', '44100', '-map_metadata', '-1', '-b:a', '96k', str(out / f'{name}.mp3')], check=True)
    print(name, (out / f'{name}.mp3').stat().st_size // 1024, 'KB')
