"""Mesh construction helpers shared by the independent Cycles studies."""
from math import sin, cos, tau
import bpy
from mathutils import Vector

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

def obj(name, xyz, data=None, parent=None):
    ob = bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(ob)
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
