"""Build editable Blender scenes and render silent Blood Bank website assets."""
import argparse
from math import sin, cos, tau, pi, atan2
from pathlib import Path

import bpy
from primitives import box, cyl, key, light, look, material, mesh, obj, turned

parser = argparse.ArgumentParser()
parser.add_argument("model", choices=("claw", "conveyor"))
parser.add_argument("--out", type=Path)
parser.add_argument("--samples", type=int, default=32)
parser.add_argument("--width", type=int, default=960)
parser.add_argument("--frames", nargs="+", type=int)
parser.add_argument("--proof", action="store_true")
parser.add_argument("--metal", action="store_true")
args = parser.parse_args()
root = args.out or Path("dist/proofs" if args.proof else "dist/cycles-v3")
out = root.resolve() / args.model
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
s.render.resolution_y = round(args.width*(848/960 if vault else 2/3))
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
s.world.color = (.088,.155,.18)


cam = obj("Matched camera", (0,0,0), bpy.data.cameras.new("Photographic plate"))
s.camera = cam
cam.data.clip_end = 220
cam.data.dof.use_dof = True
cam.data.dof.aperture_blades = 8
guide = Path("dist/photo-guides") / (args.model + ".png")
if guide.exists():
    cam.data.show_background_images = True
    bg = cam.data.background_images.new()
    bg.image = bpy.data.images.load(str(guide.resolve()))
    bg.frame_method = 'FIT'
    bg.display_depth = 'FRONT'
    bg.alpha = .5
    # Map just the 821 x 724 photograph in the supplied 874 x 840 figure.
    if vault:
        bg.scale = 840/724
        bg.offset = (-1.5/821, -36/724)

black = material("Gasket",(.006,.012,.015),rough=.61,grain=.14)
slate = material("Phosphated steel",(.026,.046,.058),.64,.35,grain=.22)
metal = material("Brushed 316",(.405,.52,.56),.87,.235,grain=.18)
mirror = material("Machined lip",(.76,.84,.87),.98,.091)
coat = material("Ceramic paint",(.51,.675,.72),.26,.26,grain=.11)
plastic = material("Molded stopper",(.58,.72,.76),rough=.37,grain=.18)
blue = material("Ultramarine",(.019,.032,.182),rough=.32,grain=.19)
glass = material("Clear silica",(.974,.995,1),rough=.02,trans=1)
red = material("Sample",(.456,.002,.005) if not vault else (.118,.0004,.001),
               trans=.42, rough=.22, light=.212 if not vault else .044)
tree = red.node_tree
tree.nodes.get("Principled BSDF").inputs["IOR"].default_value = 1.35
absorption = tree.nodes.new("ShaderNodeVolumeAbsorption")
absorption.inputs["Color"].default_value = (.69,.003,.004,1)
absorption.inputs["Density"].default_value = 4.2
tree.links.new(absorption.outputs["Volume"],tree.nodes.get("Material Output").inputs["Volume"])
strip = material("Cold luminous diffuser",(.79,.95,1),light=17)
warning = material("Pilot lamp",(.97,.012,.018),light=3)

def conveyor():
    # In the 1920px source the first cap is at (460,612), the fifth at
    # (974,528). The straight section recedes along this measured diagonal.
    cam.location = (0,0,3.96)
    cam.rotation_euler.x = pi/2-.17
    cam.data.lens = 42
    cam.data.dof.focus_distance = 14.75
    cam.data.dof.aperture_fstop = .138
    pitch = 1.118
    direction = atan2(.91,.65)
    radius = 13.5
    bend = 24*pitch
    def path(u):
        a = direction
        x = -2.55+min(u,bend)*cos(a)
        y = 11.29+min(u,bend)*sin(a)
        if u > bend:
            a += min((u-bend)/radius,pi-direction+.17)
            x += radius*(sin(a)-sin(direction))
            y += radius*(cos(direction)-cos(a))
            after = max(0,u-bend-radius*(pi-direction+.17))
            x += after*cos(a)
            y += after*sin(a)
        return x,y,a

    def rail(mat, lateral, width, z, depth):
        def shape():
            verts,faces = [],[]
            for i in range(321):
                x,y,a = path(-12+i*.4)
                for side,h in [(-1,0),(1,0),(1,-depth),(-1,-depth)]:
                    shift = side*width/2+lateral
                    verts.append((x+shift*sin(a),y-shift*cos(a),z+h))
                if i:
                    j = 4*(i-1)
                    for k in range(4):
                        m = (k+1)%4
                        faces.append((j+k,j+m,j+m+4,j+k+4))
            return verts, faces, False
        mesh(mat,(0,0,0),("Guide",lateral,width,z),shape,bevel=.013)
    rail(slate,0,2.96,-.23,.85)
    rail(black,0,1.38,-.06,.19)
    rail(coat,-.81,.38,.018,.45)
    rail(mirror,.53,.065,.024,.144)
    rail(metal,.68,.2,-.043,.29)
    rail(black,1.14,.75,-.225,.32)
    rail(coat,1.98,.94,-.15,.75)
    rail(mirror,1.52,.028,-.14,.38)
    for i in range(-60,290):
        x,y,a = path(i*.157)
        box(slate,(x+1.14*sin(a),y-1.14*cos(a),-.215),(.118,.70,.088)).rotation_euler.z = a
    # Secondary lane disappears behind the bend, on the far left.
    centre = (-19.75,39,0)
    turned(coat,centre,[(15,-.88),(15,0),(13,0),(13,-.88)],n=224)
    turned(black,centre,[(14.7,0),(14.7,.04),(13.4,.04),(13.4,0)],n=224)
    for i in range(48):
        a = (i-21)*.075
        p = obj("Return line",(centre[0]+14*cos(a),centre[1]+14*sin(a),0))
        cyl(red,(0,0,.91),.324,1.8,p,n=18)
        cyl(plastic,(0,0,2.05),.36,.28,p,n=18)
    carriers = []
    for i in range(-7,130):
        x,y,a = path(i*pitch)
        p = obj("Transport %03d"%i,(x,y,0))
        p.rotation_euler.z = a
        box(metal,(0,0,-.05),(1.065,.92,.092),p,.025)
        cyl(black,(0,0,0),.394,.023,p,n=36)
        cyl(mirror,(0,0,.018),.349,.031,p,n=36)
        for d in (-1,1):
            cyl(slate,(d*.432,.326,.003),.046,.016,p,n=10)
        carriers.append((p,i))
        if i%32 < 29:
            h=1.58+.036*sin((i%32)*1.31)
            turned(glass,(0,0,0),[(.262,.029),(.301,.046),(.322,.09),(.325,.143),
                (.325,1.99),(.303,2.04),(.289,2.04),(.295,.178),(.282,.135),(.25,.115),(0,.115),(0,.029)],p,64)
            turned(red,(0,0,0),[(.253,.118),(.278,.137),(.294,.183),(.294,h+.014),
                (.273,h),(.24,h-.004),(0,h-.004),(0,.118)],p,56)
            cyl(mirror,(0,0,1.96),.331,.029,p)
            turned(plastic,(0,0,0),[(.337,1.972),(.358,1.99),(.358,2.189),(.348,2.205),
                (.326,2.21),(.255,2.21),(.244,2.2),(.244,2.158),(0,2.158),(0,1.972)],p)
            cyl(slate,(0,0,2.184),.242,.033,p)

    # One full batch advances through the focal plane, including the
    # empty carriers between batches. Adjacent frames follow the rail tangent.
    if not args.proof:
        for f in range(1,73):
            t = (f-1)/71
            travel = 32*t*t*(3-2*t)
            for carrier,index in carriers:
                x,y,a = path((index-travel)*pitch)
                key(carrier,f,(x,y,0))
                carrier.rotation_euler.z = a
                carrier.keyframe_insert(data_path="rotation_euler",frame=f)
    box(slate,(0,86,4),(120,1,36))
    box(slate,(0,35,-5),(100,100,.2))
    for i in range(-7,8):
        box(metal,(i*7.9+1,77,4),(.82,1.1,23))
        box(slate,(i*9.2,81,3),(3.8,3,8))
        box(coat,(i*9.2,79,7),(7,.5,.29))
        if i%3:
            box(warning,(i*5.4+.78,40,5.13),(.31,.19,.29))
        for j in range(3):
            box(strip,(i*4.33-2,24+j*11,6.05+.31*cos(i+j)),(.91,1.75,.16))
    light((-4,10,8),(0,15,1),5,3,1250)
    light((3,21,7),(-.2,15,.6),4,5,1950)
    light((-4,18,3),(0,15,1),.37,5,510,(1,.91,.88))
    light((8,11,4),(1,13,1),.43,7,520)
    light((-9,30,14),(0,35,0),16,10,9500)
    light((3,9,3),(1,15,1),2,3,330,(1,.86,.75))
    light((3,58,16),(3,57,0),28,9,21500)

def line(parent, mat, r, points, loop=False):
    data = bpy.data.curves.new("Conduit", "CURVE")
    data.dimensions = '3D'
    data.bevel_depth = r
    data.bevel_resolution = 3
    spline = data.splines.new('BEZIER')
    spline.bezier_points.add(len(points)-1)
    for point, pos in zip(spline.bezier_points,points):
        point.co = pos
        point.handle_left_type = point.handle_right_type = 'AUTO'
    spline.use_cyclic_u = loop
    data.materials.append(mat)
    obj("Conduit", (0,0,0),data,parent)

def jacket(parent, mat, sections, phase):
    # Vary the compressive folds around each section of the foil sleeve,
    # then trace the sewn binding along the same surface.
    def surface(t,a):
        k = min(int(t),len(sections)-2)
        f = t-k
        x,y,z,r,d = [p*(1-f)+q*f for p,q in zip(sections[k],sections[k+1])]
        u = a+phase
        crease = sin(6*u+2*t)+.44*sin(13*u-t)+.23*sin(28*u+5*t)
        pleat = sin(9*t+4*sin(3*u)+sin(7*u+t))
        scale = 1+.048*crease+.038*pleat+.009*sin(52*u+8*t)
        return x+r*scale*cos(a),y+d*scale*sin(a),z+.065*crease*r
    rings = (len(sections)-1)*20
    def shape():
        vertices = [surface(j/20,tau*i/160) for j in range(rings+1) for i in range(160)]
        faces = []
        for j in range(rings):
            for i in range(160):
                a,b = j*160+i,j*160+(i+1)%160
                faces.append((a,b,b+160,a+160))
        return vertices, faces, True
    mesh(mat,(0,0,0),("Foil",phase),shape,parent)
    for a in (4.11,5.45):
        line(parent,metal,.028,[surface(j/10,a) for j in range(rings//2+1)])
    line(parent,metal,.035,[surface(.1,tau*i/52) for i in range(52)],True)

def claw():
    cam.location=(0,0,4.12)
    cam.rotation_euler.x=pi/2-.1
    cam.data.lens=39
    cam.data.dof.focus_distance=10.03
    cam.data.dof.aperture_fstop=1.42
    foil=material("Quilted aluminized cover",(.33,.45,.59),.67,.49,grain=.96)
    lining=material("Laminated nylon",(.062,.106,.186),.48,.52,grain=.73)
    cable=material("Opaque air line",(.4,.52,.58),.21,.31,grain=.09)
    ice=material("Edge lighting",(.38,.74,1),light=4)
    box(black,(0,25,3),(60,.5,19))
    for j in range(-4,5):
        bay=obj("Cold store bay",(j*3.26-1,22-abs(j)*.78,0))
        bay.rotation_euler.z=-j*.12
        box(slate,(0,.21,3),(3.26,.4,16),bay)
        for k in range(17):
            h=k*.745-2
            box(black,(0,-.28,h),(3.09,.73,.21),bay)
            box(metal,(0,-.7,h+.09),(3.1,.12,.075),bay)
            box(blue,(0,-.71,h+.157),(3.1,.14,.065),bay)
            for col in range(17):
                if (col*17+k*7+j)%31!=0:
                    cyl(metal,((col-8)*.179,-.46,h-.281),.052,.365,bay,8)
        box(metal,(-1.585,-.32,3),(.14,.92,16),bay)
        box(mirror,(1.59,-.37,3),(.047,.95,16),bay)

    # The cap grid is oblique to the camera. The two sockets are five
    # pitches apart, both underneath the travel of the carriage.
    angle = -.46
    step = .315
    home = (-2.31,9.77)
    tray=obj("Cryogenic cassette",(*home,0))
    tray.rotation_euler.z=angle
    box(slate,(-.29,.12,-.53),(9.12,4.71,1.07),tray,.05)
    box(coat,(-.29,.12,-.01),(9.13,4.72,.12),tray,.019)
    box(mirror,(4.27,.12,-.15),(.04,4.71,.28),tray)
    for i in range(-15,14):
        for j in range(-6,8):
            x,y=i*step,j*step
            cyl(black,(x,y,.048),.15,.012,tray,20)
            if (i,j) in ((0,0),(5,0)):
                continue
            cyl(blue,(x,y,.144),.142,.183,tray,26)
            cyl(black,(x,y,.237),.106,.01,tray,22)
    for j in range(8):
        cyl(mirror,(4.301,j*.57-1.85,-.168),.05,.038,tray,6).rotation_euler.y=pi/2
    def point(u,z):
        return home[0]+u*cos(angle),home[1]+u*sin(angle),z
    # The carriage carries the upper sleeve. The telescopic slide underneath
    # has independent vertical travel, with fingers hinged at the cap.
    carriage=obj("Linear stage",point(0,0))
    jacket(carriage,foil,[(0,0,4.78,.9,.89),(.08,.2,5.08,1.52,1.13),
        (.54,.24,5.54,2.12,1.71),(1,.49,6.28,2.83,1.84),
        (1.57,1,7.45,3.68,2.31),(2,1,10,3.7,2.4)],.8)
    jacket(carriage,lining,[(0,0,4.47,.698,.71),(0,0,4.62,.86,.84),
        (-.1,.15,4.95,1.29,1.2),(.11,.32,5.5,1.67,1.36)],2.1)
    jacket(None,foil,[(4.77,10,-1,1.27,1.23),(4.94,10,1.5,1.39,1.1),
        (4.5,10,2.41,1.31,1.14),(4.93,10,3.02,1.26,1),
        (5.9,10,4.33,1.14,1),(5.24,10,5.22,1.5,1.75),
        (3.3,11,6.78,2.17,1.5),(3.31,11,10,2,2)],1.4)
    for r,h,z,m in [(.64,.6,4.28,slate),(.72,.079,4.37,metal),(.685,.13,4.11,mirror),
                    (.53,.17,3.97,black),(.47,.28,3.76,metal),(.41,.07,3.58,slate)]:
        cyl(m,(0,0,z),r,h,carriage,64)
    for i in range(24):
        a=tau*i/24
        cyl(mirror,(.578*cos(a),.578*sin(a),4.02),.048,.11,carriage,6)
    # Supply loops, blue retaining clamps and a crimped side lead.
    services=obj("Manifold",(0,0,.49),parent=carriage)
    for i,m in enumerate((cable,black,mirror)):
        line(services,m,.034+.008*i,[(-.31,-.32,3.89),(-.98,-.41,4.02),
            (-1.19,-.65,3.61),(-.49,-.75,3.39-.1*i),
            (1.7,-.64,2.91-.08*i),(2.65,-.43,3.5-.11*i),
            (3.42,-.31,4.85),(3.93,-.45,6.35),(3.65,0,9)])
    line(services,black,.053,[(.36,-.2,3.01),(.67,-.45,3.7),(1.42,-.62,3.65),
         (2.03,-.62,3.3),(2.75,-.5,3.52),(3,-.4,4.23),(2.88,0,7)])
    for x,z in [(2.56,3.34),(-1.14,3.72)]:
        box(slate,(x,-.55,z),(.135,.26,.181),services,.024)
        cyl(mirror,(x,-.7,z),.034,.04,services,8).rotation_euler.x=pi/2

    head=obj("Z slide",point(0,2.22))
    head.rotation_euler.z=angle+pi/4
    for r,h,z,m in [(.177,3.15,2.2,mirror),(.345,.73,.826,slate),(.37,.065,1.16,mirror),
                    (.353,.065,.522,metal),(.22,.17,.398,black)]:
        cyl(m,(0,0,z),r,h,head)
    for i in range(4):
        a=tau*i/4+.48
        cyl(mirror,(.341*cos(a),.341*sin(a),.8),.025,.648,head,16)
    box(slate,(0,0,.311),(.42,.391,.192),head,.023)
    jaws=[]
    for sign in [-1,1]:
        jaw=obj("Pincer",(sign*.176,0,0),parent=head)
        box(metal,(0,0,.122),(.037,.137,.313),jaw,.009)
        box(black,(-sign*.017,0,.007),(.021,.123,.105),jaw,.005)
        cyl(mirror,(0,-.08,.199),.026,.022,jaw,6).rotation_euler.x=pi/2
        jaws.append((sign,jaw))
    vials=[]
    for i in range(2):
        v=obj("9 mL vial",point(i*step*5,.14 if i else 2.22))
        vials.append(v)
        cyl(blue,(0,0,0),.15,.181,v)
        cyl(black,(0,0,.092),.103,.01,v)
        turned(glass,(0,0,0),[(0,-1.736),(.09,-1.726),(.124,-1.68),(.131,-1.63),
            (.131,-.074),(.111,-.074),(.111,-1.613),(.087,-1.67),(0,-1.68)],v)
        turned(red,(0,0,0),[(0,-1.676),(.086,-1.665),(.11,-1.612),(.11,-.31),(.099,-.323),(0,-.323)],v)

        cyl(material("Red meniscus",(.57,.006,.009),rough=.23,light=.63),(0,0,-.304),.111,.025,v)
    for i in range(9):
        cyl(slate,(0,0,4.14+.022*i),.667,.012,carriage)
    box(slate,(0,12,-2.1),(33,30,.2))
    light((-.35,12,6),(-2.2,9,1),5,2.6,1290,(.56,.8,1))
    light((-5,6,6.8),(-1.7,9,3),2.2,5,470,(.72,.8,1))
    light((2.6,4,5),(-1,10,3),.81,4,335,(.97,.97,1))
    light((3.1,10.8,3.42),(2.1,10,2),1.15,1.25,215)
    light((-2,16,6.35),(-1,20,2),9,2.5,940,(.36,.7,1))
    light((2,12,5),(-.6,9,.2),2.2,3.4,440,(.78,.95,1))
    light((-.15,8,4),(-2,9,2),.095,1.94,42)

    if not args.proof:
        # Open along a diagonal so the tips clear adjacent caps. The mobile
        # sleeve and manifold share the lateral axis, not the telescopic stroke.
        target=step*5
        for f,u,z,w in [(1,0,2.22,.176),(6,0,2.22,.176),(25,0,.14,.176),
                        (30,0,.14,.203),(38,0,.55,.203),(55,target,.55,.203),
                        (62,target,.14,.203),(68,target,.14,.176),
                        (90,target,2.22,.176),(96,target,2.22,.176)]:
            key(head,f,point(u,z))
            key(carriage,f,point(u,0))
            for sign,jaw in jaws:
                key(jaw,f,(sign*w,0,0))
            key(vials[0],f,point(0,z if f<=25 else .14))
            key(vials[1],f,point(target,z if f>=68 else .14))

if vault:
    claw()
else:
    conveyor()
s.frame_set(1)
s.render.filepath = "//frames/"
if not args.proof:
    bpy.ops.wm.save_as_mainfile(filepath=str(out / (args.model+".blend")),compress=True)
for frame in args.frames or ([1] if args.proof else range(1,s.frame_end+1)):
    s.frame_set(frame)
    s.render.filepath = str(out / f"{frame:04d}.png")
    bpy.ops.render.render(write_still=True)
