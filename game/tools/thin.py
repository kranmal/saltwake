# Blender: takes the .raw craft meshes in a folder and removes triangles that add nothing.  blender -b --factory-startup -P thin.py -- <folder>
import bpy, sys, os, struct, numpy as np
d = sys.argv[-1]
for t in range(4):
    for q, want in (('near', 30000), ('far', 5200)):
        b = open(os.path.join(d, f'{t}_{q}.raw'), 'rb').read(); nv, nf = struct.unpack('2I', b[:8]); V = np.frombuffer(b, np.float32, nv*3, 8).reshape(-1, 3); F = np.frombuffer(b, np.uint32, nf*3, 8+nv*12).reshape(-1, 3)
        me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], F.tolist()); ob = bpy.data.objects.new('o', me); bpy.context.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, want/nf); m.use_symmetry = True; m.symmetry_axis = 'X'; m.use_collapse_triangulate = True
        r = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); r.calc_loop_triangles(); v = np.empty(len(r.vertices)*3, np.float32); r.vertices.foreach_get('co', v); f = np.empty(len(r.loop_triangles)*3, np.int32); r.loop_triangles.foreach_get('vertices', f)
        open(os.path.join(d, f'{t}_{q}.thin'), 'wb').write(struct.pack('2I', len(v)//3, len(f)//3) + v.tobytes() + f.astype(np.uint32).tobytes()); bpy.data.objects.remove(ob)
