"""How much of the picture each switch changes, against two untouched pictures. Usage: switches.py <folder>"""
import sys, numpy as np; from PIL import Image
N = ['Procedural noise','Wave shader','Normal maps','Ambient occlusion','HDRI sky','Soft shadows','Planar reflection','Subsurface light','Particles','Volumetric light','Color grade','Erosion noise','PBR materials','Air scattering','Volumetric clouds','Roughness maps','Shadow map','Global illumination','Screen reflections','Instancing','Direct lighting','Dynamic shadows','Clear coat','Unlit signs','Wet road','Fine geometry','Modular facades','Landmarks','Motion blur']
def pic(n): return np.asarray(Image.open(f'{sys.argv[1]}/{n}.png').convert('RGB')).astype(int)
a, b = pic('base0'), pic('base1'); lo, hi = np.minimum(a, b), np.maximum(a, b)
def diff(p): d = np.maximum(p-hi, lo-p).max(2); return (d > 8).mean()*100, d.max()
print('untouched against itself: %.2f%%' % ((np.abs(a-b).max(2) > 8).mean()*100))
for i, n in enumerate(N): s, m = diff(pic(f'fx{i}')); print('%2d %-20s %6.2f%% changed (%d dots), largest %3d %s' % (i, n, s, s/100*a.shape[0]*a.shape[1], m, '' if s > .05 else '<-- little or nothing'))
print('all off: %.1f%%' % diff(pic('none'))[0])
