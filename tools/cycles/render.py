"""Build editable Blender scenes and render silent Blood Bank website assets."""
import argparse
from math import sin, cos, tau, pi, atan2
from pathlib import Path

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument("model", choices=("claw", "conveyor"))
parser.add_argument("--out", type=Path, default=Path("dist/cycles"))
parser.add_argument("--samples", type=int, default=32)
parser.add_argument("--width", type=int, default=960)
parser.add_argument("--frames", nargs="+", type=int)
parser.add_argument("--metal", action="store_true")
args = parser.parse_args()
out = args.out.resolve() / args.model
out.mkdir(exist_ok=True, parents=True)
vault = args.model == "claw"

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
if args.metal:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use = device.type == "METAL"
    s.cycles.device = "GPU"

s.cycles.samples = args.samples
s.cycles.max_bounces = 12
s.cycles.transmission_bounces = 10
s.cycles.glossy_bounces = 4
s.cycles.diffuse_bounces = 2
s.cycles.caustics_reflective = False
s.cycles.caustics_refractive = False
s.cycles.sample_clamp_indirect = 5
s.cycles.use_denoising = True
s.cycles.use_adaptive_sampling = False
s.render.use_persistent_data = True
s.render.resolution_x = args.width
s.render.resolution_y = round(args.width*.675)
s.render.resolution_percentage = 100
s.render.image_settings.file_format = 'PNG'
s.render.image_settings.color_mode = 'RGB'
s.render.fps = 24
s.render.use_motion_blur = True
s.render.motion_blur_shutter = .43
s.frame_end = 96 if vault else 72
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.world = bpy.data.worlds.new("Window fill")
s.world.color = (.12, .17, .21)

def material(name, rgb, metal=0, rough=.3, trans=0, grain=0, light=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bs = tree.nodes.get("Principled BSDF")
    for key, value in {"Base Color":(*rgb,1), "Roughness":rough, "Metallic":metal,
                       "Transmission Weight":trans, "Emission Color":(*rgb,1),
                       "Emission Strength":light}.items():
        bs.inputs[key].default_value = value
    if grain:
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 165
        bump = tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = .008
        tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        tree.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    return mat

steel = material("Brushed stainless", (.43,.5,.54), .88, .245, grain=.17)
chrome = material("Polished alloy", (.74,.78,.81), .97,.115)
blue = material("Cobalt polypropylene", (.028,.056,.28), rough=.32, grain=.13)
cap = material("Polypropylene", (.7,.77,.79), rough=.35, grain=.09)
rubber = material("Nitrile", (.008,.013,.02), rough=.55, grain=.12)
dark = material("Anodized graphite", (.048,.069,.087), .68,.32, grain=.16)
white = material("Powder coat", (.5,.63,.68), .36,.26, grain=.13)
glass = material("Borosilicate", (.97,.99,1), rough=.035, trans=1)
fluid = material("Whole blood", (.49,.0015,.003), rough=.26, trans=.32, light=.21)
tree = fluid.node_tree
tree.nodes.get("Principled BSDF").inputs["IOR"].default_value = 1.35
volume = tree.nodes.new("ShaderNodeVolumeAbsorption")
volume.inputs["Color"].default_value = (.78,.008,.016,1)
volume.inputs["Density"].default_value = 4
tree.links.new(volume.outputs["Volume"], tree.nodes.get("Material Output").inputs["Volume"])
panel = material("Fluorescent", (.8,.95,1), light=11)
led = material("Status diode", (1,.014,.006), light=3)

def obj(name, xyz, data=None, parent=None):
    ob = bpy.data.objects.new(name,data)
    s.collection.objects.link(ob)
    ob.parent = parent
    ob.location = xyz
    return ob

cache = {}
def mesh(mat, pos, key, shape, parent=None, bevel=0):
    if (mat,key) not in cache:
        verts, faces, smooth = shape()
        data = bpy.data.meshes.new(mat.name)
        data.from_pydata(verts, [], faces)
        data.materials.append(mat)
        if smooth:
            for face in data.polygons:
                face.use_smooth = True
        data.update()
        cache[mat,key] = data
    ob = obj(mat.name,pos,cache[mat,key],parent)
    if bevel:
        modifier = ob.modifiers.new("Machined edge","BEVEL")
        modifier.width = bevel
        modifier.segments = 3
        modifier.harden_normals = True
    return ob

def box(mat, xyz, dims, parent=None, edge=0):
    def shape():
        a,b,c = [v*.5 for v in dims]
        verts = [(x,y,z) for z in [-c,c] for x,y in [(-a,-b),(a,-b),(a,b),(-a,b)]]
        faces = [(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]
        return verts, faces, False
    return mesh(mat,xyz,dims,shape,parent,edge)

def turned(mat, xyz, profile, parent=None, n=48):
    # Closed radial section, ordered from lower outside edge up the wall.
    def shape():
        verts = [(max(.0001,r)*cos(i*tau/n),max(.0001,r)*sin(i*tau/n),h)
                 for r,h in profile for i in range(n)]
        faces = []
        for j in range(len(profile)):
            a,b = n*j,n*((j+1)%len(profile))
            for i in range(n):
                k = (i+1)%n
                faces.append((a+i,a+k,b+k,b+i))
        return verts,faces,True
    return mesh(mat,xyz,(tuple(profile),n),shape,parent)

def cyl(mat, xyz, r, h, parent=None, n=40):
    b = min(.012,h*.13,r*.08)
    a = h/2
    return turned(mat,xyz,[(r-b,-a),(r,-a+b),(r,a-b),(r-b,a),
                           (r-2*b,a),(0,a),(0,-a),(r-2*b,-a)],parent,n)

def look(ob, point):
    ob.rotation_euler = (Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()

def light(pos, aim, width, height, power, color=(.78,.91,1)):
    data = bpy.data.lights.new("Softbox", "AREA")
    data.shape = "RECTANGLE"
    data.size, data.size_y, data.energy, data.color = width,height,power,color
    look(obj("Softbox",pos,data),aim)

def key(ob, frame, xyz):
    ob.location = xyz
    ob.keyframe_insert(data_path="location",frame=frame)

def vial(parent, level=1.58):
    turned(glass,(0,0,0),[(.175,0),(.206,.01),(.226,.032),(.23,.08),(.23,1.92),
        (.224,1.99),(.201,1.99),(.209,1.91),(.209,.105),(.193,.071),(.173,.063),(0,.063),(0,0)],parent,72)
    turned(fluid,(0,0,0),[(.17,.065),(.192,.073),(.208,.106),(.208,level+.018),
        (.198,level+.005),(.176,level),(0,level),(0,.065)],parent,64)
    cyl(rubber,(0,0,1.946),.232,.057,parent)
    turned(blue if vault else cap,(0,0,1.97),[(.24,0),(.254,.012),(.254,.206),
        (.245,.22),(.233,.222),(.184,.222),(.173,.21),(.173,.159),(0,.159),(0,0)],parent)
    cyl(rubber,(0,0,2.148),.171,.042,parent)

cam = obj("Macro lens", (0,0,0), bpy.data.cameras.new("Macro lens"))
s.camera = cam
cam.data.dof.use_dof = True
cam.data.dof.aperture_blades = 9
cam.data.clip_end = 100
light((-4,-4,7),(0,0,1),4,5,560)
light((2,3,5),(0,0,1),5,2,910,(.65,.85,1))
light((-2,1,4),(0,0,0),.18,6,180,(1,.92,.84))
light((5,-2,3),(0,0,1),.45,6,380)
box(dark,(0,11,-3),(55,45,.5))
box(dark,(0,26,3),(60,1,20))

def conveyor():
    cam.location = (0,-7.6,3.26)
    look(cam,(0,0,1.45))
    cam.data.lens = 37
    cam.data.dof.focus_distance = 7.82
    cam.data.dof.aperture_fstop = .19
    for i in range(-6,7):
        x = i*3.8
        box(steel,(x,20,3),(.6,1,15))
        box(dark,(x,17,0),(2.4,2,6))
        if i%2:
            box(led,(x+.42,15.98,2.96),(.13,.05,.13))
        for j in range(3):
            box(panel,(x+.2,6+j*7,4.25+(i%3)*.2),(.79,2.5,.11))
    for x in (-6,5):
        box(white,(x,7,1),(.48,.48,9))
    center = (-6,8,0)
    rotor = obj("Conveyor drive",center)
    for r,w,z,h,m in [(10,2,-.21,.81,dark),(10,2.04,-.34,.25,steel),
            (9.19,.24,-.035,.34,white),(10.82,.32,-.085,.47,white),
            (10.43,.07,.021,.29,chrome),(9.56,.074,.04,.17,chrome),
            (11.09,.41,-.26,.33,rubber),(11.48,.44,-.18,.67,white)]:
        a,b = r-w/2,r+w/2
        turned(m,center,[(b,z-h),(b,z-.021),(b-.018,z),(a+.018,z),(a,z-.02),(a,z-h)],n=320)
    for i in range(88):
        angle = atan2(6,8)+tau*i/88
        nest = obj("Specimen %02d"%i,(10*sin(angle),-10*cos(angle),0),parent=rotor)
        nest.rotation_euler.z = angle
        box(steel,(0,0,-.06),(.68,.8,.115),nest,.02)
        cyl(rubber,(0,0,0),.31,.032,nest)
        cyl(chrome,(0,0,.024),.27,.035,nest)
        vial(nest,1.51+.092*cos(i*tau/4))
        for j in range(6):
            box(dark,((j-2.5)*.13,-1.08,-.215),(.095,.33,.086),nest,.01)
    for frame,angle in [(1,0),(72,tau*16/88)]:
        rotor.rotation_euler.z = angle
        rotor.keyframe_insert(data_path='rotation_euler',frame=frame)
    # A return lane crosses the rear of the room.
    turned(steel,(-13,9,0),[(9.5,-.7),(9.5,0),(8.5,0),(8.5,-.7)],n=180)
    for i in range(31):
        a = i*.079
        x,y = -13+9*sin(a),9-9*cos(a)
        cyl(fluid,(x,y,.84),.23,1.68,n=16)
        cyl(cap,(x,y,1.97),.252,.22,n=16)

def hose(head, mat, coords, radius):
    data = bpy.data.curves.new("Pneumatic hose","CURVE")
    data.dimensions = "3D"
    data.bevel_depth = radius
    data.bevel_resolution = 4
    spline = data.splines.new("BEZIER")
    spline.bezier_points.add(len(coords)-1)
    for pt,xyz in zip(spline.bezier_points,coords):
        pt.co = xyz
        pt.handle_left_type = pt.handle_right_type = "AUTO"
    data.materials.append(mat)
    obj("Supply line",(0,0,0),data,head)

def claw():
    cam.location = (3.6,-10.55,4.15)
    look(cam,(0,0,1.87))
    cam.data.lens = 47
    cam.data.dof.focus_distance = 10.62
    cam.data.dof.aperture_fstop = .28
    light((-3,1,6),(0,5,1),3,1,380)
    light((4,-4,4),(.5,.4,1),1,3,220)
    for i in range(-5,4):
        bay = obj("Storage cabinet",(i*3.62,5.8-abs(i)*.25,0))
        bay.rotation_euler.z = -i*.03
        box(rubber,(0,.25,2),(3.56,.45,11),bay)
        box(steel,(-1.77,-.14,2),(.095,.51,11),bay,.012)
        for j in range(13):
            z = j*.62-1.6
            box(dark,(0,-.17,z),(3.46,.41,.16),bay)
            box(steel,(0,-.415,z+.05),(3.45,.08,.054),bay)
            for k in range(14):
                if (i+j*13+k*7)%23:
                    cyl(steel,((k-6.5)*.239,-.19,z-.242),.074,.315,bay,10)
    for i in [-1,1]:
        cyl(steel,(i*4.45,.85,2.1),.127,5.8)
        cyl(dark,(i*4.45,.85,.22),.207,.44)
    box(dark,(0,2.5,-.63),(11,7,1.18),edge=.04)
    box(steel,(0,2.5,-.08),(11,7,.15),edge=.025)
    for j in range(9):
        for i in range(-7,8):
            x,y = i*.74,j*.72
            cyl(rubber,(x,y,0),.318,.023,n=28)
            if j==0 and abs(i)==2:
                continue
            cyl(blue,(x,y,.125),.253,.219,n=36)
            cyl(rubber,(x,y,.235),.167,.018,n=28)
    for j in range(-6,7):
        cyl(chrome,(j*.75,-1.01,-.214),.042,.038,n=6).rotation_euler.x = pi/2
        box(white,(j*.75,-1.02,-.41),(.53,.026,.12))

    left = obj("Return vial",(0,0,0))
    right = obj("Collect vial",(0,0,0))
    for v in [left,right]:
        vial(v,1.6)
        # Printed ID strip wrapped around a partial cylinder.
        for i in range(64):
            a = (i-31.5)*.027
            strip = obj("Label",(.232*sin(a),-.232*cos(a),1.25),parent=v)
            strip.rotation_euler.z = a
            box(cap,(0,0,0),(.0065,.002,.375),strip)
            if (i*i*7+i*21)%31 < 13 and 4<i<59:
                box(rubber,(0,-.0013,.018),(.00645,.001,.235),strip)

    head = obj("Extraction carriage",(0,0,0))
    for r,h,z,m in [(.28,7,4.88,chrome),(.65,1.19,2.23,white),(.68,.14,1.72,steel),
                    (.49,.79,1.13,steel),(.53,.12,1.44,dark),(.51,.1,.75,chrome),
                    (.47,.13,.65,dark),(.37,.17,.51,steel)]:
        cyl(m,(0,0,z),r,h,head,64)
    for i in range(10):
        cyl(dark,(0,0,.85+.049*i),.5,.021,head)
        cyl(chrome,(.395*sin(tau*i/10),.395*cos(tau*i/10),.57),.047,.077,head,6)
    box(dark,(0,0,.34),(.95,.61,.21),head,.028)
    box(steel,(0,-.3,.34),(.91,.03,.17),head,.008)
    for d in [-1,1]:
        cyl(rubber,(d*.356,-.32,.33),.035,.03,head,6).rotation_euler.x = pi/2
        jaw = obj("Jaw",(0,0,0),parent=head)
        box(steel,(0,0,.092),(.112,.201,.41),jaw,.014)
        box(rubber,(-d*.055,0,-.026),(.022,.192,.142),jaw,.006)
        cyl(dark,(0,-.113,.148),.037,.028,jaw,6).rotation_euler.x = pi/2
        for f,w in [(1,.318),(23,.318),(29,.39),(56,.39),(62,.318),(96,.318)]:
            key(jaw,f,(d*w,0,0))
        for m,r,z in [(rubber,.056,1.36),(steel,.032,.83)]:
            cyl(chrome,(d*.51,0,z),.09,.2,head,6).rotation_euler.y = pi/2
            hose(head,m,[(.59*d,0,z),(.83*d,-.19,z-.18),
                (1.44*d,-.38,z-.26),(1.97*d,-.21,z+.55),(2.17*d,.28,5.6)],r)

    # Lower, release and clear the rack before travelling laterally.
    for f,x,y,z in [(1,0,-.83,3.09),(10,-1.48,0,3.09),(23,-1.48,0,.14),
                    (29,-1.48,0,.14),(35,-1.48,0,.65),(49,1.48,0,.65),
                    (56,1.48,0,.14),(62,1.48,0,.14),(81,1.48,0,3.09),
                    (94,0,-.83,3.09),(96,0,-.83,3.09)]:
        key(head,f,(x,y,z))
        key(left,f,(x,y,z-2.09) if f<=23 else (-1.48,0,-1.95))
        key(right,f,(x,y,z-2.09) if f>=62 else (1.48,0,-1.95))

if vault:
    claw()
else:
    conveyor()
s.frame_set(1)
s.render.filepath = "//frames/"
bpy.ops.wm.save_as_mainfile(filepath=str(out / (args.model+".blend")),compress=True)
for frame in args.frames or range(1,s.frame_end+1):
    s.frame_set(frame)
    s.render.filepath = str(out / f"{frame:04d}.png")
    bpy.ops.render.render(write_still=True)
