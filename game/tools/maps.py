# Draws the four course layouts from shots/maps.json, with tenths of a lap marked and colour for curvature
import json, os, re
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__)); M = json.load(open(os.path.join(here, '..', 'shots', 'maps.json')))
im = Image.new('RGB', (1500, 1300), 'white'); d = ImageDraw.Draw(im); S = .33
for m in M:
    T = m['T']; ox, oy = 60 + (m['c'] % 2)*740, (620 if m['c'] < 2 else 1240); x0 = min(t[0] for t in T); z0 = min(t[2] for t in T); P = [(ox + (t[0]-x0)*S, oy - (t[2]-z0)*S) for t in T]
    for i in range(len(P)):
        k = min(1, abs(T[i][3])*70); d.line([P[i-1], P[i]], fill=(int(30+225*k), int(110*(1-k)), int(200*(1-k))), width=6)
    for q in range(20):
        i = int(len(P)*q/20); d.ellipse([P[i][0]-4, P[i][1]-4, P[i][0]+4, P[i][1]+4], fill='black'); d.text((P[i][0]+7, P[i][1]-5), f'{q/20:.2f} h{T[i][1]:.0f}', fill='black')
im.save(os.path.join(here, '..', 'shots', 'maps.png'))
