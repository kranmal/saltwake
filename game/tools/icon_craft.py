# Blender: photographs the game's own Petrel for the app icon, on a clear background.
# blender -b --factory-startup -P icon_craft.py -- <craft.bin> <out folder>
import bpy, sys, os, math, numpy as np
from mathutils import Vector
src, out = sys.argv[-2:]
b = open(src, 'rb').read(); k = np.frombuffer(b, np.uint32, 1)[0]; h = np.frombuffer(b, np.uint32, k*2, 4).reshape(-1, 2); at = 4+k*8
nv, ni = int(h[0][0]), int(h[0][1]); V = np.frombuffer(b, np.float32, nv*8, at).reshape(-1, 8); I = np.frombuffer(b, np.uint32, ni, at+int(h[:, 0].sum())*32).reshape(-1, 3)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
me = bpy.data.meshes.new('petrel'); P = V[:, [0, 2, 1]].copy(); P[:, 0] *= -1  # game: x side, y up, z ahead. Blender: y ahead, z up
me.from_pydata(P.tolist(), [], I.tolist()); ob = bpy.data.objects.new('petrel', me); bpy.context.collection.objects.link(ob)
N = V[:, [4, 6, 5]].copy(); N[:, 0] *= -1; me.normals_split_custom_set_from_vertices(N.tolist())
print('materials', sorted(set(np.round(V[:, 3]).astype(int).tolist())), 'size', P.min(0), P.max(0))
def mat(name, col, metal, rough, emit=None, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; q = m.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value = (*col, 1); q.inputs['Metallic'].default_value = metal; q.inputs['Roughness'].default_value = rough; q.inputs['Coat Weight'].default_value = coat
    if emit: q.inputs['Emission Color'].default_value = (*emit, 1); q.inputs['Emission Strength'].default_value = 3
    me.materials.append(m)
mat('white', (.80, .77, .70), .05, .36, coat=.6); mat('coral', (.85, .10, .025), .05, .34, coat=.7); mat('glass', (.01, .025, .035), .2, .06, coat=1); mat('burner', (.1, .4, 1), 0, .5, (.16, .52, 1)); mat('carbon', (.035, .042, .048), .3, .42); mat('metal', (.50, .47, .43), 1, .30)
IDS = {2: 0, 3: 1, 6: 2, 7: 3, 12: 4, 14: 5}; ids = np.round(V[:, 3]).astype(int)
for p, t in zip(me.polygons, I):
    m = IDS.get(int(ids[t[0]]), 4); c = P[t].mean(0)
    if m == 0 and (c[1] > 2.05 or (abs(c[0]) > .5 and -.35 < c[1] < .25) or (abs(c[0]) < .5 and -.95 < c[1] < -.45)): m = 1  # coral nose and bands
    p.material_index = m; p.use_smooth = True
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .62, .70, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42
def lamp(loc, col, power, size):
    l = bpy.data.lights.new('l', 'AREA'); l.color = col; l.energy = power; l.size = size; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
lamp((-5, 4, 6), (1, .80, .58), 800, 2); lamp((6, -3, 3), (.35, .75, 1), 420, 3); lamp((0, 1, 8), (1, .95, .9), 130, 4)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 96; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 1200
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co; cam.lens = 50
for name, loc, roll in (('hero', (3.0, -6.4, 7.0), 16),):
    co.location = loc; d = Vector((0, .3, 0)) - Vector(loc); q = d.to_track_quat('-Z', 'Y'); co.rotation_euler = (q.to_matrix().to_4x4() @ __import__('mathutils').Matrix.Rotation(math.radians(roll), 4, 'Z')).to_euler()
    sc.render.filepath = os.path.join(out, name+'.png'); bpy.ops.render.render(write_still=True)
