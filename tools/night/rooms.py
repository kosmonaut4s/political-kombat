"""The offices behind the round window of the chancellery: blender -b --factory-startup --python raeume.py -- <work> <samples> [rooms]
Each is 4 m wide, 3.56 m high and 5 m deep and is seen from 6 m before its window. Written are its walls (with the shadows of everything), what stands in the middle of it at three times of the night, and what stands near the glass."""
import bpy,sys,math,random,os
from mathutils import Vector,Matrix,Euler
W=sys.argv[sys.argv.index('--')+1]; N=int(sys.argv[sys.argv.index('--')+2]); ONLY=[int(x) for x in sys.argv[sys.argv.index('--')+3:]] or list(range(9)); OUT=W+'/work/'
MEN={'a':'Business_Male_01','b':'Business_Male_02','c':'Business_Male_04','d':'Business_Male_06','x':'Business_Female_01','y':'Business_Female_02','z':'Business_Female_03'}
X,H,D,EYE=4.0,3.56,5.0,6.0
LAYER={}
def put(o,layer): LAYER[o.name]=layer; return o
def mat(name,col,rough=.6,metal=0,emit=0,noise=0,deep=(.55,1.2)):
    m=bpy.data.materials.get(name)
    if m: return m
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; p=t.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(*col,1); p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    if emit: p.inputs['Emission Color'].default_value=(*col,1); p.inputs['Emission Strength'].default_value=emit
    if noise:
        tx=t.nodes.new('ShaderNodeTexCoord'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=noise; n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=6; n.inputs['Detail'].default_value=8; r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.72
        r.color_ramp.elements[0].color=(*[c*deep[0] for c in col],1); r.color_ramp.elements[1].color=(*[min(1,c*deep[1]) for c in col],1); t.links.new(tx.outputs['Object'],mp.inputs[0]); t.links.new(mp.outputs[0],n.inputs['Vector']); t.links.new(n.outputs[0],r.inputs[0]); t.links.new(r.outputs[0],p.inputs['Base Color'])
    return m
def box(x0,y0,z0,x1,y1,z1,m,layer,bevel=0,turn=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)); o=bpy.context.object; o.scale=(x1-x0,y1-y0,z1-z0); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); o.rotation_euler.z=turn; o.data.materials.append(m)
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=2
    return put(o,layer)
def thing(name,x,y,z,turn=0,size=1,layer='mid',only=None,without=()):
    """a model of Poly Haven: its front looks to the window"""
    was=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{W}/moebel/{name}/{name}.gltf'); new=[o for o in bpy.data.objects if o not in was]; s=(size,)*3 if isinstance(size,(int,float)) else size
    M=Matrix.Translation((x,y,z))@Matrix.Rotation(turn,4,'Z')@Matrix.Diagonal((*s,1))
    for o in new:
        if o.parent is None: o.matrix_world=M@o.matrix_world
    bpy.context.view_layer.update()
    for o in new:
        if o.type=='MESH':
            if (only and not any(k in o.name for k in only)) or any(k in o.name for k in without): bpy.data.objects.remove(o); continue
            put(o,layer)
    return new
def person(who,move,at,x,y,turn=0,lean=(0,0),head=0,z=0,layer='mid',hands=0,cup=False):
    """a figure of Rocketbox in one moment of a movement; lean bends it forward and to its side, in degrees, and head the head alone"""
    w=MEN[who]; was=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=f"{W}/leute/bewegungen/{'f' if who in 'xyz' else 'm'}_{move}.max.fbx"); lead=next(o for o in bpy.data.objects if o not in was and o.type=='ARMATURE')
    S=bpy.context.scene; a,b=lead.animation_data.action.frame_range; S.frame_set(int(a+(b-a)*at)); bpy.context.view_layer.update(); keep={p.name:p.matrix_basis.copy() for p in lead.pose.bones}; lead.animation_data_clear()
    for p in lead.pose.bones: p.matrix_basis=keep[p.name]
    bpy.context.view_layer.update(); A=lead.matrix_world; Ai=A.inverted(); R=A.to_quaternion().to_matrix().to_4x4()
    def bend(n,f,s):
        p=lead.pose.bones['Bip01 '+n]; h=(A@p.matrix).translation; q=Matrix.Translation(h)@Matrix.Rotation(math.radians(f),4,'X')@Matrix.Rotation(math.radians(s),4,'Y')@Matrix.Translation(-h); p.matrix=Ai@q@A@p.matrix; bpy.context.view_layer.update()
    if lean!=(0,0):
        for n in ('Spine','Spine1','Spine2'): bend(n,lean[0]/3,lean[1]/3)
    if head: bend('Neck',head*.5,0); bend('Head',head*.5,0)
    if hands:
        for s in 'LR': bend(s+' UpperArm',hands,0)
    was2=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=f'{W}/leute/{w}/{w}.fbx'); new=[o for o in bpy.data.objects if o not in was2]; arm=next(o for o in new if o.type=='ARMATURE'); mesh=next(o for o in new if o.type=='MESH')
    if arm.animation_data: arm.animation_data_clear()
    for p in arm.pose.bones:
        if p.name in lead.pose.bones: c=p.constraints.new('COPY_TRANSFORMS'); c.target=lead; c.subtarget=p.name
    dg=bpy.context.evaluated_depsgraph_get(); e=mesh.evaluated_get(dg); me=bpy.data.meshes.new_from_object(e); o=bpy.data.objects.new('p_'+who,me); S.collection.objects.link(o); o.matrix_world=Matrix.Translation((x,y,z))@Matrix.Rotation(turn,4,'Z')@mesh.matrix_world
    for m in me.materials:
        t=m.node_tree; p=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); p.inputs['Roughness'].default_value=.62; p.inputs['Metallic'].default_value=0
        for l in list(p.inputs['Metallic'].links)+list(p.inputs['Roughness'].links)+list(p.inputs['Specular IOR Level'].links): t.links.remove(l)
        p.inputs['Specular IOR Level'].default_value=.3
        im=next((n for n in t.nodes if n.type=='TEX_IMAGE' and n.image and 'color' in n.image.name),None)
        if im:
            t.links.new(im.outputs[0],p.inputs['Base Color'])
            if 'opacity' in m.name or 'glasses' in m.name: t.links.new(im.outputs[1],p.inputs['Alpha'])
            else:
                for l in list(p.inputs['Alpha'].links): t.links.remove(l)
                p.inputs['Alpha'].default_value=1
    if cup:
        h=Matrix.Translation((x,y,z))@Matrix.Rotation(turn,4,'Z')@(A@(lead.pose.bones['Bip01 R Finger1'].head*.5+lead.pose.bones['Bip01 R Finger0'].head*.5)); bpy.ops.mesh.primitive_cylinder_add(radius=.038,depth=.095,location=h+Vector((0,-.02,.02))); g=bpy.context.object; g.data.materials.append(mat('tasse',(.85,.84,.8),.3)); put(g,layer); was.add(g)
    for q in [q for q in bpy.data.objects if q not in was and q is not o]: bpy.data.objects.remove(q)
    for p in me.polygons: p.use_smooth=True
    return put(o,layer)
def lamp(x,y,z,sx,sy,power,col,rot=(0,0,0)):
    l=bpy.data.lights.new('l','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=power; l.color=col; o=bpy.data.objects.new('l',l); o.location=(x,y,z); o.rotation_euler=rot; o.visible_camera=False; bpy.context.scene.collection.objects.link(o); return o
def paper(x,y,z,high,layer,rng,w=.22,d=.31):
    """a pile of files, each put down a little askew"""
    cols=[mat('pap0',(.86,.84,.78),.9),mat('pap1',(.74,.7,.6),.9),mat('map0',(.55,.16,.12),.7),mat('map1',(.1,.24,.42),.7),mat('map2',(.62,.5,.2),.7),mat('map3',(.16,.34,.24),.7)]
    t=z
    while t<z+high:
        h=rng.choice([.012,.02,.03,.045,.06]); o=box(x-w/2,y-d/2,t,x+w/2,y+d/2,t+h,rng.choice(cols[:2]+cols),layer); o.rotation_euler.z=rng.uniform(-.22,.22); o.location.x+=rng.uniform(-.015,.015)*(1+t); t+=h+.001
def pizza(x,y,z,n,layer,rng):
    for i in range(n): o=box(x-.17,y-.17,z+i*.042,x+.17,y+.17,z+i*.042+.038,mat('karton',(.56,.4,.24),.85,noise=(1,1,1)),layer); o.rotation_euler.z=rng.uniform(-.3,.3)
def lid(x,y,z,layer,turn=0):
    """an open laptop: the picture of its screen lights up the face before it"""
    m=mat('alu',(.55,.57,.6),.35,.9); g=bpy.data.objects.new('g',None); bpy.context.scene.collection.objects.link(g); g.location=(x,y,z); g.rotation_euler.z=turn
    for o in (box(-.17,-.12,0,.17,.12,.014,m,layer),box(-.17,-.128,.014,.17,-.12,.235,m,layer),box(-.158,-.1195,.024,.158,-.118,.225,mat('bild',(.45,.7,1),.5,0,3),layer)): o.parent=g
def room(i,rng):
    wall=['slats','white','green','white','shelf','slats','white','slats'][i]; pale=mat('putz',(.6,.59,.56),.9,noise=(.5,.5,.5),deep=(.93,1.04)); oak=mat('eiche',(.42,.25,.12),.5,noise=(9,9,.6)); dark=mat('fuge',(.05,.035,.025),.8); green=mat('gruen',(.2,.36,.33),.85); beton=mat('beton',(.4,.4,.39),.8,noise=(.35,.35,.35),deep=(.8,1.1)); steel=mat('stahl',(.1,.11,.13),.35,.8)
    # floor: long boards
    for k in range(20): box(-2+k*.2+.002,-.1,-.06,-2+(k+1)*.2-.002,D,0,mat(f'diele{k%5}',[(.36,.22,.12),(.31,.185,.1),(.4,.25,.14),(.34,.2,.1),(.28,.17,.095)][k%5],.38,noise=(8,.5,8)),'back')
    box(-2,-.1,-.2,2,D,-.061,dark,'back'); box(-2,-.1,H,2,D,H+.1,mat('decke',(.74,.74,.73),.9),'back'); box(-2.1,-.1,0,-2,D,H,pale if wall!='green' else beton,'back'); box(2,-.1,0,2.1,D,H,pale if wall!='green' else beton,'back')
    back={'white':pale,'green':green,'shelf':pale,'slats':dark}[wall]; box(-2,D,0,2,D+.1,H,back,'back')
    if wall=='slats':
        for k in range(44): box(-2+k/11+.012,D-.045,.1,-2+(k+1)/11-.03,D,H,oak,'back')
    box(-2,D-.03,0,2,D,.1,steel,'back')
    for s in (-1,1): box(s*2-.02 if s>0 else -2,0,0,2 if s>0 else -1.98,D,.1,steel,'back')
    # door with its frame, and light from the corridor in its narrow window
    dx=[1.35,1.4,-1.4,-1.35,None,1.35,None,-1.35][i]
    if dx is not None: box(dx-.5,D-.09,0,dx+.5,D,2.3,steel,'back'); box(dx-.45,D-.12,.02,dx+.45,D-.05,2.25,oak if wall!='slats' else pale,'back'); box(dx+.2,D-.125,.5,dx+.32,D-.11,2.0,mat('flur',(1,.86,.62),.5,0,1.6),'back'); box(dx-.38,D-.17,1.0,dx-.24,D-.12,1.03,mat('griff',(.7,.7,.72),.25,1),'back')
    # light: two lines in the ceiling
    for x in (-1.0,1.0): box(x-.04,.5,H-.015,x+.04,D-.5,H-.005,mat('leuchte',(1,.9,.74),.5,0,9),'back'); lamp(x,D/2,H-.06,.1,D-1,58 if i!=7 else 14,(1,.86,.68))
    lamp(0,-.3,1.9,3.6,3,10,(.45,.5,1),(math.radians(90),0,0))
    if i!=4 and i!=1: thing('fancy_picture_frame_01',{0:-.55,2:.7,3:.75,5:-.5,6:0,7:.7}[i],D-.06,1.95,0,1.9,'back')
def foyer(rng):
    """what is behind the glass of the entrance"""
    stone=mat('marmor',(.62,.6,.56),.12,noise=(.9,.9,.9),deep=(.82,1.12)); oak=mat('eiche',(.42,.25,.12),.5,noise=(9,9,.6)); dark=mat('fuge',(.05,.035,.025),.8); pale=mat('putz',(.66,.65,.62),.85,noise=(.5,.5,.5),deep=(.93,1.04)); steel=mat('stahl',(.1,.11,.13),.3,.9); red=mat('laeufer',(.36,.02,.03),.95,noise=(20,20,20),deep=(.8,1.15))
    box(-2,-.1,-.3,2,D,-.02,dark,'back')
    for a in range(4):
        for b in range(6): box(-2+a+.003,-.1+b*.86+.003,-.02,-1+a-.003,-.1+(b+1)*.86-.003,0,stone,'back')
    box(-2,-.1,H,2,D,H+.1,mat('decke',(.74,.74,.73),.9),'back'); box(-2.1,-.1,0,-2,D,H,pale,'back'); box(2,-.1,0,2.1,D,H,pale,'back'); box(-2,D,0,2,D+.1,H,dark,'back')
    for k in range(44): box(-2+k/11+.012,D-.045,0,-2+(k+1)/11-.03,D,H,oak,'back')
    box(-.72,-.1,0,.72,D-1.3,.012,red,'back')
    for x in (-1.9,1.9): box(x-.03,.1,.02,x+.03,D-.1,.05,mat('sockel',(1,.86,.66),.5,0,2.2),'back')
    # a ring of light, without beginning and without end
    for r_,z in ((1.15,H-.42),(.72,H-.62)): bpy.ops.mesh.primitive_torus_add(major_radius=r_,minor_radius=.03,major_segments=96,location=(0,2.5,z)); o=bpy.context.object; o.data.materials.append(mat('ring',(1,.88,.7),.5,0,5)); put(o,'back'); [setattr(p,'use_smooth',True) for p in o.data.polygons]
    lamp(0,2.3,H-.75,2.4,2.4,92,(1,.88,.7)); lamp(0,-.3,1.9,3.6,3,8,(.45,.5,1),(math.radians(90),0,0))
    box(-1.0,D-1.15,0,1.0,D-.45,1.02,dark,'back'); box(-1.08,D-1.22,1.02,1.08,D-.4,1.08,stone,'back',.008); box(-1.0,D-1.19,.1,1.0,D-1.17,.13,mat('leuchte',(1,.9,.74),.5,0,9),'back')
    for k in range(25): box(-1+k*.08+.01,D-1.19,.16,-1+(k+1)*.08-.018,D-1.15,1.0,oak,'back')
    thing('tea_set_01',.45,D-.8,1.08,0,1,'back'); paper(-.72,D-.8,1.08,.2,'back',rng); lid(-.1,D-.75,1.08,'back')
    for x in (-1.45,1.45): thing('potted_plant_02',x*1.08,D-1.5,0,x,1.35,'back')
    for x,t_ in ((-1.45,math.pi/2),(1.45,-math.pi/2)): thing('modern_arm_chair_01',x,1.9,0,t_,.95,'back')
    for x in (-1,1): thing('fancy_picture_frame_01',x*1.98,3.3,1.9,x*math.pi/2*-1,2.2,'back')
def scene(i,t):
    global BACK; BACK=[.75,.3,.9,.9,.55,.75,.5,.75,0][i]
    bpy.ops.wm.read_factory_settings(use_empty=True); LAYER.clear(); rng=random.Random(100+i)
    if i==8: foyer(rng); return
    room(i,rng); rng=random.Random(200+i)
    def table(x,y,wide,deep=1.0,layer='mid'): thing('WoodenTable_01',x,y,0,0,(wide/1.8,deep/.66,.76/.55),layer)
    def pendant(x,y,power,layer='mid'): thing('modern_ceiling_lamp_01',x,y,H-1.17*1.1,0,1.1,layer); l=bpy.data.lights.new('p','POINT'); l.energy=power; l.color=(1,.8,.56); l.shadow_soft_size=.2; o=bpy.data.objects.new('p',l); o.location=(x,y,H-1.3); bpy.context.scene.collection.objects.link(o)
    sit,top='sit_table_',.762
    if i==0:
        table(0,2.5,3.0); pendant(-.6,2.5,15); pendant(.6,2.5,15)
        for k,(who,mv,at,lean,hd) in enumerate([[('a',sit+'idle_neutral_01',.3,(0,0),0),('y',sit+'gestic_thoughtful',.45,(0,0),0),('c',sit+'idle_touch_face',.5,(4,0),0)],[('a',sit+'idle_yawn',.5,(0,0),-8),('y',sit+'idle_touch_face',.5,(12,0),12),('c',sit+'idle_neutral_01',.7,(10,6),16)],[('a',sit+'idle_neutral_01',.5,(62,0),22),('y',sit+'idle_neutral_01',.2,(58,8),26),('c','sit_chair_idle_relaxed_01',.5,(-14,0),-34)]][t]):
            x=(-.98,0,.98)[k]; thing('dining_chair_02',x,3.32,0,0,1.02); person(who,mv,at,x,3.22,0,lean,hd)
        thing('tea_set_01',-.1,2.6,top,0,1); lid(-.72,2.72,top,'mid'); [paper(x,y,top,h*(1+t*.8),'mid',rng) for x,y,h in ((.45,2.62,.05),(1.25,2.5,.12),(-1.3,2.45,.1))]
        if t: pizza(.72,2.35,top,2*t,'mid',rng)
        if t==0:
            for x in (-.75,.85): thing('modern_arm_chair_01',x,.72,0,math.pi+(.18 if x>0 else -.1),1.0,'near')
    if i==1:
        b=box(-1.35,D-.06,1.0,.65,D-.02,2.2,mat('alu2',(.6,.62,.64),.3,.9),'back'); bpy.ops.mesh.primitive_plane_add(size=1,location=(-.35,D-.064,1.6),rotation=(math.pi/2,0,0)); o=bpy.context.object; o.scale=(1.92,1.12,1); m=bpy.data.materials.new('tafel'); m.use_nodes=True; n=m.node_tree; im=n.nodes.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(OUT+'tafel.png'); p=n.nodes['Principled BSDF']; n.links.new(im.outputs[0],p.inputs['Base Color']); p.inputs['Roughness'].default_value=.25; o.data.materials.append(m); put(o,'back')
        if t==0: person('b','gestic_talk_angry_01',.42,-1.05,3.3,.5); person('z','gestic_listen_angry_01',.5,.75,3.0,-.5)
        if t==1: person('b','idle_yawn_01',.5,-.9,3.2,.15); person('z','cell_phone_talk_01',.5,.95,3.1,-.3)
        if t==2: thing('dining_chair_02',.2,3.1,0,.1,1.02); person('b','sit_chair_idle_relaxed_01',.4,.2,3.0,.1,(-10,0),-30)
        if t==0: thing('potted_plant_02',-1.45,1.0,0,.6,1.25,'near'); thing('dining_chair_02',1.2,1.2,0,math.pi-.5,1.02,'near')
    if i==2:
        thing('sofa_02',0,3.5,0,0,1.28); thing('industrial_coffee_table',0,2.3,0,0,(1.2,1,.62)); thing('tea_set_01',0,2.3,.4,0,.9); pizza(-.28,2.25,.4,1+t,'mid',rng)
        for k,(who,mv,at,lean,hd,ln) in enumerate([[('d','sit_chair_idle_relaxed_01',.3,(0,0),0,0),('x','sit_chair_idle_waiting_01',.3,(0,0),0,0)],[('d','sit_chair_idle_waiting_01',.6,(14,0),14,0),('x','sit_chair_idle_relaxed_01',.6,(-6,0),-6,0)],[('d','sit_chair_idle_relaxed_01',.5,(-8,16),-20,0),('x','sit_chair_idle_relaxed_01',.2,(-4,24),8,0)]][t]): person(who,mv,at,(-.42,.4)[k],3.3,0,lean,hd)
        thing('potted_plant_02',-1.55,4.2,0,0,1.5)
        if t==0: thing('modern_arm_chair_01',1.2,.8,0,math.pi+.5,1.0,'near')
    if i==3:
        thing('CoffeeCart_01',.5,4.1,0,0,1.05); paper(-1.6,4.6,0,.5,'mid',rng)
        if t==0: person('a','drink_idle',.3,-.75,3.2,.7,cup=True); person('y','drink_idle',.5,.35,3.0,-.6,cup=True)
        if t==1: person('a','idle_yawn_01',.5,-.5,3.1,.3); person('y','drink_idle',.8,.55,3.2,-.3,cup=True)
        if t==2: person('a','drink_idle',.1,.1,3.1,.1,(8,0),16,cup=True)
        if t==0: thing('potted_plant_02',1.5,1.0,0,2,1.2,'near')
    if i==4:
        for x in (-1.2,0,1.2):
            thing('wooden_display_shelves_01',x,D-.28,0,-math.pi/2,(1.2,1.08,1.45),'back')
            for lv in range(4):
                for c in (-.33,0,.33):
                    if rng.random()<.8 and lv: thing('book_encyclopedia_set_01',x+c-.13,D-.3,.06+lv*.545,0,(.5,1,1.25),'back') if rng.random()<.5 else paper(x+c,D-.3,.07+lv*.545,rng.uniform(.1,.4),'back',rng)
        table(.55,2.9,1.7,.8); lid(.5,3.0,top,'mid'); paper(1.15,2.9,top,.16+t*.2,'mid',rng); thing('dining_chair_02',.5,3.55,0,0,1.02)
        if t==0: person('d','cell_phone_talk_01',.3,-.95,3.1,.5)
        if t==1: person('d','cell_phone_talk_01',.7,-.8,3.3,-.7)
        if t==2: person('d',sit+'idle_neutral_01',.3,.5,3.45,0,(60,0),22)
        if t==0: thing('potted_plant_02',-1.5,.9,0,1,1.2,'near')
    if i==5:
        table(0,2.7,1.9,.85); pendant(-.55,2.7,34); thing('dining_chair_02',0,3.35,0,0,1.02); lid(-.05,2.72,top,'mid'); paper(.7,2.75,top,.1+.22*t,'mid',rng); paper(-.72,2.6,top,.06+.1*t,'mid',rng)
        person('z',[sit+'idle_neutral_01',sit+'idle_touch_face',sit+'idle_neutral_01'][t],.5,0,3.28+(.1 if t==2 else 0),0,[(0,0),(10,0),(62,0)][t],[0,10,24][t])
        if t: pizza(.3,2.55,top,t,'mid',rng)
        if t==0: thing('potted_plant_02',1.5,1.1,0,0,1.3,'near'); thing('dining_chair_02',-1.25,.8,0,math.pi+.4,1.02,'near')
    if i==6:
        table(0,2.9,1.5,.8); thing('dining_chair_02',0,3.5,0,0,1.02)
        person('c',[sit+'gestic_thoughtful',sit+'idle_touch_face',sit+'idle_neutral_01'][t],.5,0,3.42,0,[(0,0),(8,0),(60,0)][t],[0,8,20][t])
        for k in range(11): x=-1.75+k*.35; paper(x,3.9+rng.uniform(-.1,.5),0,rng.uniform(.7,1.3)*(1+t*.55),'mid',rng)
        for x in (-.6,.58): paper(x,2.85,top,.18+.3*t,'mid',rng)
        for x in (-1.5,-1.1,1.15,1.55): paper(x,2.6+rng.uniform(-.2,.2),0,.4+rng.uniform(0,.3)+.5*t,'mid',rng)
        if t==0:
            for x in (-1.7,-1.35,1.4,1.75): paper(x,1.0+rng.uniform(-.2,.2),0,rng.uniform(.5,1.1),'near',rng)
    if i==7:
        table(0,2.7,1.7,.85); pendant(.1,2.7,60); thing('dining_chair_02',-.05+(.45 if t==2 else 0),3.35+(.25 if t==2 else 0),0,-.7 if t==2 else 0,1.02); paper(.55,2.75,top,.14,'mid',rng); thing('tea_set_01',-.35,2.75,top,0,.9,only=('cup_small_01','saucer_circular_04')); thing('binder_notebook',-.05,2.6,top,math.pi,1.3,without=('closed',))
        if t<2: person('b',[sit+'gestic_thoughtful',sit+'idle_touch_face'][t],.5,-.05,3.28,0,[(6,0),(14,0)][t],[8,14][t])
        if t==0: thing('modern_arm_chair_01',-1.15,.8,0,math.pi-.4,1.0,'near')
def setup():
    S=bpy.context.scene; w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.3,.34,.6,1); w.node_tree.nodes['Background'].inputs[1].default_value=.05
    c=bpy.data.cameras.new('c'); c.sensor_width=36; c.lens=36*EYE/X; c.clip_start=.5; o=bpy.data.objects.new('c',c); o.location=(0,-EYE,H/2); o.rotation_euler=(math.pi/2,0,0); S.collection.objects.link(o); S.camera=o
    S.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices(); [setattr(d,'use',d.type!='CPU') for d in p.devices]; S.cycles.device='GPU'; S.cycles.samples=N; S.cycles.use_denoising=True; S.cycles.denoiser='OPENIMAGEDENOISE'; S.cycles.max_bounces=6; S.cycles.sample_clamp_indirect=4
    S.render.resolution_x=1024; S.render.resolution_y=round(1024*H/X); S.view_settings.view_transform='Standard'; S.view_settings.exposure=0; S.render.film_transparent=True; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
def shoot(layer,name):
    for o in bpy.data.objects:
        if o.type!='MESH' or o.name not in LAYER: continue
        board=layer=='mid' and o.data.materials and o.data.materials[0].name.startswith('diele')
        o.visible_camera=board or LAYER[o.name]==layer; o.hide_render=layer=='back' and (LAYER[o.name]=='mid' or (i==6 and LAYER[o.name]=='near')); o.is_shadow_catcher=bool(board)
    bpy.context.scene.render.filepath=OUT+name+'.png'; bpy.ops.render.render(write_still=True); print('LOOK',name,flush=True)
def nearer():
    for o in bpy.context.scene.objects:
        if (LAYER.get(o.name)=='mid' or (o.type=='LIGHT' and o.data.type=='POINT')) and o.parent is None: o.location.y-=BACK
    bpy.context.view_layer.update()
for i in ONLY:
    for t in range(3 if i<8 else 1):
        scene(i,t); nearer(); setup()
        if t==0: shoot('back',f'r{i}-back'); i<8 and shoot('near',f'r{i}-near')
        i<8 and shoot('mid',f'r{i}-mid{t}')
