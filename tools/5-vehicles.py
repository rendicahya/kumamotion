# Normalises downloaded vehicles: metres, origin on the ground, forward = +Z in glTF, one body + one wheel mesh, few materials.
# usage: blender -b -P tools/5-vehicles.py -- <glbDir> <outDir> [ids]
import bpy, sys, math, json, bmesh
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]
C = {
 'keitruck': dict(id='0203f5e1', f='-x', L=3.39, tris=9000),
 'hatch': dict(id='055ff8a2', f='-x', L=3.99, glass=['GLASS'], drop=['MODERNHATCH_INTERIOR'], paintTex=['MODERNHATCH_body'], tris=9000),
 'suv': dict(id='2866efdf', f='-x', L=4.3, paint=['dust_body'], glass=['dust_glass'], light=['dust_headlights'], tris=12000),
 'truck': dict(id='3be03b6a', f='-x', L=5.6, paint=[], glass=['GLASS'], light=['LIGHT', 'LIGHTS_GLASS'], tris=9000),
 'sedan86': dict(id='5c17c582', f='-x', L=4.52, paint=['Bodycolor'], glass=['UCB_GLASS_CLEAN'], light=['krmlgtbdy85_headlights'], drop=['GENERIC_BADGES', 'Numberplates_dif'], tris=13000),
 'keivan': dict(id='5c0007c0', f='auto', L=3.32, paint=['S_Boya'], glass=['Material_326'], light=['Lights', 'Signal', 'Stop'], drop=['Zemin', '08_-_Default', '10_-_Default', 'mirror'], dropObj=['Object_12'], tris=14000),
 'keicar': dict(id='6689ab2b', f='-y', L=3.395, paint=['body'], glass=['glass'], light=['headlamp', 'taillight'], tris=9000, sx=.8),
 'sedan10': dict(id='7fd6e157', f='-x', L=4.5, paint=['solar_body'], glass=['solar_glass'], light=['solar_headlights'], tris=11000),
 'mzsedan': dict(id='87208c27', f='-y', L=4.66, paint=['Clearcoat'], glass=['Windows'], light=['Chrome_Red'], tris=11000),
 'mark2': dict(id='38348342', f='-x', L=4.75, paint=['standard', 'material_13x'], glass=['glass'], light=['material', 'red1', 'red2', 'orange'], tris=12000),
 'ae86': dict(id='59a0eaaa', f='-x', L=4.2, paint=['ae_body'], glass=['ae_glass'], light=['ae_headlights'], drop=['Material_2061'], tris=11000),
 'crown': dict(id='3630b9ef', f='-y', L=4.82, paint=['Croco_Black_Skin'], paint2=['Croco_Black_S1'], glass=['plt1', 'Black_glass'], light=['lamp__car'], tris=16000),
 'moto': dict(id='f1213016', f='-y', L=2.1, paint=['boby'], drop=['hondabac', 'hondaseat', 'hondaside', 'lines'], two=1, tris=12000),
 'bicycle': dict(id='4cc719f3', f='+x', L=1.82, paint=['Material.001'], two=1, tris=5000),
}
only = a[2].split(',') if len(a) > 2 else list(C)
meta = {}
def base(m):
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    img = None
    if b and b.inputs['Base Color'].is_linked:
        st = [b.inputs['Base Color'].links[0].from_node]; seen = 0
        while st and not img and seen < 12:
            n = st.pop(); seen += 1
            if n.type == 'TEX_IMAGE': img = n.image
            for i in n.inputs:
                for l in i.links: st.append(l.from_node)
    return (list(b.inputs['Base Color'].default_value) if b else [.5] * 4), img, (b.inputs['Metallic'].default_value if b else 0)
def mk(name, img=None, vcol=False):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = .5
    if img: t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if vcol: t = nt.nodes.new('ShaderNodeVertexColor'); t.layer_name = 'Col'; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
for key in only:
    c = C[key]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f"{a[0]}/{c['id']}.glb")
    sc = bpy.context.scene; M = [o for o in sc.objects if o.type == 'MESH']
    for o in M:
        if o.data.users > 1: o.data = o.data.copy()
        o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
    for o in [o for o in sc.objects if o.type != 'MESH']: bpy.data.objects.remove(o)
    # role per source material
    roles = {}
    for m in list(bpy.data.materials):
        n = m.name; col, img, met = base(m)
        if n in c.get('drop', []): roles[n] = ('drop',)
        elif n in c.get('paint', []): roles[n] = ('paint', [1, 1, 1, 1])
        elif n in c.get('paint2', []): roles[n] = ('paint2', [1, 1, 1, 1])
        elif n in c.get('paintTex', []): roles[n] = ('ptex', img)
        elif n in c.get('glass', []): roles[n] = ('glass', [1, 1, 1, 1])
        elif n in c.get('light', []): roles[n] = ('ltex', img) if img else ('light', col)
        elif img: roles[n] = ('tex', img)
        else: roles[n] = ('chrome' if met > .7 and max(col[:3]) > .4 else 'vcol', col)
    bpy.ops.object.select_all(action='DESELECT')
    for o in M:
        me = o.data
        if not me.color_attributes.get('Col'): me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        while len(me.color_attributes) > 1:
            x = next(q for q in me.color_attributes if q.name != 'Col'); me.color_attributes.remove(x)
        ca = me.color_attributes['Col'].data; dropf = []; newm = []; idx = {}; asg = []
        for p in me.polygons:
            sm = me.materials[p.material_index] if len(me.materials) else None; r = roles.get(sm.name, ('vcol', [.3, .3, .3, 1])) if sm else ('vcol', [.3, .3, .3, 1])
            if r[0] == 'drop': dropf.append(p.index); asg.append(0); continue
            if r[0] in ('tex', 'ptex', 'ltex'): nm = r[0] + '_' + r[1].name; mt = mk(nm, r[1]); col = [1, 1, 1, 1]
            else: nm = r[0]; mt = mk(nm, None, r[0] != 'glass'); col = r[1]
            if nm not in idx: idx[nm] = len(newm); newm.append(mt)
            asg.append(idx[nm])
            for li in p.loop_indices: ca[li].color = (col[0], col[1], col[2], 1)
        me.materials.clear()
        for mt in newm: me.materials.append(mt)
        for p, i in zip(me.polygons, asg): p.material_index = i
        if dropf:
            bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in dropf], context='FACES'); bm.to_mesh(me); bm.free()
        for uv in list(me.uv_layers)[1:]: me.uv_layers.remove(uv)
        if me.uv_layers: me.uv_layers[0].name = 'UVMap'
        o.select_set(True)
    bpy.context.view_layer.objects.active = M[0]; bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active; me = ob.data
    # orientation
    f = c['f']; rot = {'-y': 0, '-x': math.pi / 2, '+x': -math.pi / 2, '+y': math.pi}.get(f)
    if rot is None:
        best = None
        for k in range(0, 180, 1):
            t = math.radians(k); xs = [v.co.x * math.cos(t) - v.co.y * math.sin(t) for v in list(me.vertices)[::7]]; w = max(xs) - min(xs)
            if best is None or w < best[0]: best = (w, t)
        rot = best[1] + c.get('flip', 0) * math.pi
    me.transform(Matrix.Rotation(rot, 4, 'Z'))
    def bb(vs): return [min(v[i] for v in vs) for i in range(3)], [max(v[i] for v in vs) for i in range(3)]
    mn, mx = bb([v.co for v in me.vertices]); s = c['L'] / (mx[1] - mn[1]); sx = s * c.get('sx', 1) if 0 else s
    me.transform(Matrix.Scale(s, 4) @ Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2])))
    if key == 'keicar': me.transform(Matrix.Scale(1.475 / ((mx[0] - mn[0]) * s), 4, (1, 0, 0)))
    # triangle budget
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); bm.to_mesh(me); bm.free()
    me.calc_loop_triangles(); nt = len(me.loop_triangles)
    if nt > c['tris'] * 1.1:
        d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = c['tris'] / nt; bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='d')
    # islands → wheels
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); seen = set(); isl = []
    for f0 in bm.faces:
        if f0.index in seen: continue
        st = [f0]; seen.add(f0.index); g = []
        while st:
            q = st.pop(); g.append(q.index)
            for e in q.edges:
                for l in e.link_faces:
                    if l.index not in seen: seen.add(l.index); st.append(l)
        vs = [v.co for i in g for v in bm.faces[i].verts]; isl.append((g, *bb(vs)))
    H = max(v.co.z for v in bm.verts); L = c['L']; two = c.get('two'); wheels = {}
    rmin, rmax = .2, .5
    if key in ('keitruck', 'keicar', 'keivan'): rmin, rmax = .2, .34
    for g, lo, hi in isl:
        dy, dz, dx = hi[1] - lo[1], hi[2] - lo[2], hi[0] - lo[0]
        if rmin < dz / 2 < rmax and abs(dy - dz) < .16 * dz and lo[2] < .12 and dx < .45 and (two or abs((lo[0] + hi[0]) / 2) > .35):
            cx, cy, cz, r = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, dz / 2; k = ('F' if cy < 0 else 'R') + ('' if two else ('L' if cx > 0 else 'R'))
            if k not in wheels or r > wheels[k][3]: wheels[k] = [cx, cy, cz, r]
    wf = {k: [] for k in wheels}
    for g, lo, hi in isl:
        for k, (cx, cy, cz, r) in wheels.items():
            m = r * 1.04
            if lo[1] > cy - m and hi[1] < cy + m and lo[2] > cz - m and hi[2] < cz + m and (two or (abs((lo[0] + hi[0]) / 2 - cx) < .3 and (hi[0] - lo[0]) < .5)):
                if two and (hi[1] - lo[1]) < r * .9 and (hi[0] - lo[0]) > .2: continue
                wf[k] += g; break
    if key == 'keicar':
        wn = [i for i, m in enumerate(me.materials) if m.name in ('tex_Image_9', 'tex_Image_0')]; wheels = {}; wf = {}
        for q in bm.faces:
            if q.material_index in wn: c0 = q.calc_center_median(); wf.setdefault(('F' if c0.y < 0 else 'R') + ('L' if c0.x > 0 else 'R'), []).append(q.index)
        for k, v in wf.items():
            lo, hi = bb([x.co for i in v for x in bm.faces[i].verts]); r = (hi[1] - lo[1]) / 2; wheels[k] = [(.6 if lo[0] > 0 else -.6), (lo[1] + hi[1]) / 2, lo[2] + r, r]
    print('VEH', key, 'tris', nt, 'islands', len(isl), {k: [round(x, 2) for x in v] + [len(wf[k])] for k, v in wheels.items()}, 'dims', [round(x, 2) for x in ob.dimensions])
    allw = set(i for v in wf.values() for i in v); keep = 'F' if two else 'FL'
    if keep not in wf or not wf[keep]: keep = next(iter(wf), None)
    def sub(faces, name, off):
        b2 = bm.copy(); b2.faces.ensure_lookup_table(); fs = set(faces); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.index not in fs], context='FACES'); mm = me.copy(); b2.to_mesh(mm); b2.free(); mm.transform(Matrix.Translation(-Vector(off))); o = bpy.data.objects.new(name, mm); sc.collection.objects.link(o); return o
    objs = [sub([f.index for f in bm.faces if f.index not in allw], 'body', (0, 0, 0))]
    if keep: w = wheels[keep]; objs.append(sub(wf[keep], 'wheel', w[:3]))
    bm.free(); bpy.data.objects.remove(ob)
    for o in objs:
        for p in o.data.polygons: p.use_smooth = True
        o.data.set_sharp_from_angle(angle=math.radians(38)); 
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.material_slot_remove_unused()
    bpy.data.orphans_purge(do_recursive=True)
    print('IMGS', key, [(i.name, tuple(i.size), i.users) for i in bpy.data.images], [m.name for m in bpy.data.materials])
    meta[key] = dict(wheels={k: [round(v[0], 3), round(v[2], 3), round(-v[1], 3), round(v[3], 3)] for k, v in wheels.items()}, dims=[round(max(v.co.x for v in objs[0].data.vertices) * 2, 3), round(H, 3), L])
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{a[1]}/{key}.glb', export_format='GLB', export_image_format='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True, export_animations=False, export_tangents=False)
try: old = json.load(open(a[1] + '/meta.json'))
except Exception: old = {}
old.update(meta); json.dump(old, open(a[1] + '/meta.json', 'w'))
