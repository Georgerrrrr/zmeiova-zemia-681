"""Пресъздава музиката: python3 render.py <bank.pkl> <изходна папка> [теми…]. Нужни са numpy, scipy, ffmpeg. Банката се прави с bank.py.
След това: python3 render.py --index <папка> > ../../client/js/audio/records.js (дължините до мястото, където темата почва отначало)."""
import json, os, pickle, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
import engine as E
from themes import THEMES


def index(d):
    print('// Записаните теми: сек. до мястото, на което започва следващото изсвирване (след него звучи само опашката). Прави се от tools/music/render.py --index.')
    print('export const RECORDS = { ' + ', '.join(f"{n}: {json.load(open(f'{d}/z_{n}.json'))}" for n in THEMES) + ' };')


def main():
    if sys.argv[1] == '--index': return index(sys.argv[2])
    E.BANK.update(pickle.load(open(sys.argv[1], 'rb'))); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    for name in sys.argv[3:] or THEMES:
        P = THEMES[name](); x, body = P.render(); c = P.clashes(); p = f'{out}/z_{name}.mp3'
        with tempfile.NamedTemporaryFile(suffix='.wav') as f:
            wavfile.write(f.name, E.SR, (np.clip(x, -1, 1) * 32767 + np.random.default_rng(1).uniform(-.5, .5, x.shape)).astype(np.int16))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f.name, '-c:a', 'libmp3lame', '-q:a', os.environ.get('Q', '6.4'), '-map_metadata', '-1', '-metadata', f'title={name}', '-metadata', 'artist=681: Земя на змейове', p], check=True)
        json.dump(round(float(body), 2), open(f'{out}/z_{name}.json', 'w'))
        print(f'{name:15} {body:6.1f} сек  {os.path.getsize(p) / 1e6:.2f} MB  LUFS {E.loudness(x):.1f}  връх {np.abs(x).max():.2f}  сблъсъци {len(c)}', c[:6], flush=True)


main()
