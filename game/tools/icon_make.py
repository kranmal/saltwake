# Puts the app icon together from the craft picture: icon_make.py <hero.png> <res folder> <preview.png>
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops
hero, res, prev = sys.argv[1:]
S = 432*3  # work at three times the largest size
def lerp(a, b, t): return np.array(a)*(1-t)+np.array(b)*t
yy = np.linspace(0, 1, S)[:, None, None]
def ramp(a, b): return Image.fromarray(np.uint8(np.broadcast_to(lerp(a, b, yy), (S, S, 3))))
# back: deep teal, with the sun cut by the lines of a wake
back = ramp((18, 98, 104), (3, 26, 32)).convert('RGBA')
R = S*.262; cx = cy = S*.5
m = Image.new('L', (S, S), 0); d = ImageDraw.Draw(m); d.ellipse((cx-R, cy-R, cx+R, cy+R), fill=255)
u = lambda v: cy-R+v*R*2/100; ux = lambda v: cx-R+v*R*2/100
for a, b in ((52, 57), (67, 73), (82, 90)): d.rectangle((0, u(a), S, u(b)), fill=0)
glow = m.filter(ImageFilter.GaussianBlur(S*.05)).point(lambda v: v*.55); back.paste((255, 120, 70), (0, 0, S, S), glow)
back.paste(ramp((255, 246, 205), (255, 168, 84)), (0, 0), m)
# front: the craft, its shadow edge and the glow of its jets
im = Image.open(hero).convert('RGBA'); a = np.asarray(im).astype(int); jet = np.zeros(a.shape[:2], np.uint8)
for x0, y0, x1, y1 in ((.165, .57, .215, .63), (.262, .655, .32, .712), (.385, .728, .442, .793)):  # where the three burners are in the picture
    s = (slice(int(y0*im.height), int(y1*im.height)), slice(int(x0*im.width), int(x1*im.width))); jet[s] = ((a[s][..., 2] > 225) & (a[s][..., 2]-a[s][..., 0] > 50))*255
ys, xs = np.nonzero(a[..., 3] > 60); c = np.array([xs.mean(), ys.mean()])  # the smallest circle round the whole craft, so no round mask can cut it
for n in range(400): e = np.hypot(xs-c[0], ys-c[1]).argmax(); c = c + (np.array([xs[e], ys[e]])-c)/(n+2)
r = np.hypot(xs-c[0], ys-c[1]).max(); k = S*.326/r; size = (round(im.width*k), round(im.height*k)); at = (round(cx-c[0]*k), round(cy-c[1]*k)); print('radius', r)
f = Image.new('RGBA', (S, S)); f.paste(im.resize(size, Image.LANCZOS), at); jj = Image.new('L', (S, S)); jj.paste(Image.fromarray(jet).resize(size, Image.LANCZOS), at); jet = jj
halo = ImageChops.lighter(jet.filter(ImageFilter.GaussianBlur(S*.022)).point(lambda v: min(255, int(v*1.9))), jet.filter(ImageFilter.GaussianBlur(S*.008)).point(lambda v: int(v*.8)))
front = Image.new('RGBA', (S, S)); sh = f.getchannel('A').filter(ImageFilter.GaussianBlur(S*.014)).point(lambda v: int(v*.62)); front.paste((2, 20, 26), (0, 0, S, S), sh); front.alpha_composite(f)
g = Image.new('RGBA', (S, S), (70, 165, 255, 0)); g.putalpha(halo); front.alpha_composite(g)
flat = Image.new('RGBA', (S, S), (255, 255, 255, 0)); mono = Image.new('RGBA', (S, S), (255, 255, 255, 0)); mono.putalpha(f.getchannel('A').point(lambda v: 255 if v > 90 else 0))
for name, i in (('back', back.convert('RGB')), ('front', front), ('mono', mono)):
    for dn, px in (('xxhdpi', 324), ('xxxhdpi', 432)): o = os.path.join(res, 'mipmap-'+dn); os.makedirs(o, exist_ok=True); i.resize((px, px), Image.LANCZOS).save(os.path.join(o, name+'.png'), optimize=True)
# preview: as a launcher shows it (the middle 72 of 108), round, big and at real size, and as a themed icon
full = back.copy(); full.alpha_composite(front); q = S*18/108; full = full.crop((q, q, S-q, S-q))
def disc(i, px): i = i.resize((px*4, px*4), Image.LANCZOS); m = Image.new('L', i.size, 0); ImageDraw.Draw(m).ellipse((0, 0, px*4-1, px*4-1), fill=255); i = i.convert('RGBA'); i.putalpha(m); return i.resize((px, px), Image.LANCZOS)
th = Image.new('RGBA', (S, S), (205, 218, 255, 255)); t = Image.new('RGBA', (S, S), (38, 58, 140, 0)); t.putalpha(mono.getchannel('A')); th.alpha_composite(t); th = th.crop((q, q, S-q, S-q))
P = Image.new('RGBA', (1120, 480), (24, 28, 34, 255)); P.alpha_composite(disc(full, 420), (30, 30)); P.alpha_composite(disc(full, 158), (500, 60)); P.alpha_composite(disc(full, 80), (540, 290)); P.alpha_composite(disc(th, 158), (720, 60)); P.convert('RGB').save(prev)
