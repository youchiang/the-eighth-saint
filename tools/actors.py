"""Blender --background --factory-startup -P tools/actors.py
Build the armatures, armour, cloth and weapon meshes for The Eighth Saint.
Art coordinates use Y up, Z forward. The GLB importer sees the same space.
"""
import bpy, os, random, math
from math import sin,cos,pi
from mathutils import Vector as V
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(8219)
Z=(0,0,0)
X=V((1,0,0)); Y=V((0,1,0)); F=V((0,0,1))
# pigment, material index. UV.x is a palette lookup in the Three material.
steel='939fa51'; light='c6c8c21'; mid='5b69721'; dark='30343a1'; iron='3e3e411'; jet='1717191'
brass='78583c2'; gold='ad88532'; shine='d6b9842'; rust='7250361'; chain='3234401'
hide='4528210'; leather='75452f0'; black='12111a0'; void='04070c0'
red='832f294'; blood='6328214'; ruby='9232274'; maroon='370d170'
linen='cfb7920'; ivory='cfbe970'; bone='ae94770'; tooth='f6dbad0'
blue='2147580'; sea='2676790'; deep='1423320'; cyan='77b8a83'; emerald='6184733'
flame='ff53143'; hot='ffe8863'; eye='79daff3'; purple='945cff3'
# Distinct town silhouettes should remain readable under the same cold light.
wardrobe={
    'gear':{gold:'8c714c2',brass:'6a54422',steel:'79858e1',hide:'4b31210',purple:'8268973',cyan:'56a4a03'},
    'npc':{deep:'a498810',blue:'6415280',leather:'8a74570',blood:'6716340',cyan:hot,maroon:'4113220'},
    'daughter':{deep:'312f320',blue:'6f6b600',leather:'524c460',blood:'5d58510',maroon:'3533380',brass:'8477610'},
    'heroine':{mid:'5134260',steel:'7460521',gold:'9c76512',dark:'3329230',ruby:'60462b0'},
    'hero':{steel:'89949b1',gold:'8681781',mid:'5963711',dark:'4137310',ruby:'3e30240'},
    'smith':{deep:'7759400',blue:'8c6e4a0'},
    'pontiff':{deep:'25142e0',blue:'6330440',cyan:flame},
}
def srgb(n):
    f=n/255.
    return f/12.92 if f<.04045 else ((f+.055)/1.055)**2.4
def coord(v):
    return (v[0],-v[2],v[1])
def proportion(p):
    if name not in ('hero','heroine'):return p
    # Taper the shoulders, preserve elbow/hand spacing and moderate the
    # width of greaves. Apply to bind poses and vertices in the same space.
    female=name=='heroine'
    x,y,z=p
    return x*(.784 if female else .874),y*(.958 if female else 1),z*(.882 if female else .966)
def start(id):
    global verts,faces,cols,influence,slots,smooth,bones,name,joint
    verts=[]; faces=[]; cols=[]; influence=[]; slots=[]; smooth=[]; bones={}; name=id; joint='root'
def rig(id,p,parent='root'):
    bones[id]=(proportion(p),parent)
def use(b):
    global joint
    joint=b
def point(p,c,shade=1.):
    c=wardrobe.get('gear' if name.startswith('wp_') else name,{}).get(c,c)
    verts.append(coord(proportion(p)))
    intensity=shade*random.uniform(.89,1.06)
    cols.append([min(1,srgb(int(c[i:i+2],16))*intensity) for i in (0,2,4)]+[1.])
    influence.append({joint:1} if type(joint)==str else joint)
    slots.append(int(c[6:]))
    return len(verts)-1
def face(ids,round=True):
    faces.append(ids); smooth.append(round)
def build():
    global name
    if bones:
        arm=bpy.data.armatures.new(name+'_rig')
        root=bpy.data.objects.new(name,arm); bpy.context.collection.objects.link(root)
        bpy.context.view_layer.objects.active=root
        bpy.ops.object.mode_set(mode='EDIT')
        for n,(p,parent) in bones.items():
            b=arm.edit_bones.new(name+'_'+n); b.head=coord(p); b.tail=b.head+V((0,0,.15))
            b.roll=0.
            if parent: b.parent=arm.edit_bones[name+'_'+parent]
        bpy.ops.object.mode_set(mode='OBJECT')
    m=bpy.data.meshes.new(name+'_geo')
    m.from_pydata(verts,[],faces)
    m.polygons.foreach_set('use_smooth',smooth)
    m.update()
    col=m.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    col.data.foreach_set('color',[x for c in cols for x in c])
    m.color_attributes.active_color=col
    uv=m.uv_layers.new(name='surface')
    uv.data.foreach_set('uv',[x for loop in m.loops for x in ((slots[loop.vertex_index]+.5)/8.,.5)])
    obj=bpy.data.objects.new(name+'_skin' if bones else name,m); bpy.context.collection.objects.link(obj)
    if bones:
        obj.parent=root
        for n in bones:
            g=obj.vertex_groups.new(name=name+'_'+n)
            indices=[i for i,w in enumerate(influence) if w.get(n,0)==1]
            if indices: g.add(indices,1.,'REPLACE')
            for i,w in enumerate(influence):
                if n in w and w[n]!=1: g.add([i],w[n],'REPLACE')
        mod=obj.modifiers.new('skin','ARMATURE'); mod.object=root
    print('BUILT',name,len(verts),'vertices',sum(len(f)-2 for f in faces),'triangles')
# Polygonal lathe. Narrow bands define the armour's bevel and gilt flanges.
def loft(c,rows,n=12,round=True,warp=None,closed=True):
    layers=[]
    for k,row in enumerate(rows):
        h,w,d,*b=row
        x,z=(b+[0,0])[:2]; layer=[]
        tint=c if not isinstance(c,list) else c[k]
        for i in range(n):
            a=2*pi*i/n
            p=(x+w*sin(a),h,z+d*cos(a))
            if warp:p=warp(p,a,k)
            layer.append(point(p,tint,.78+.22*(.5+.5*cos(a))))
        layers.append(layer)
    join(layers,round,closed)
def join(layers,round=True,closed=True):
    n=len(layers[0])
    for r,s in zip(layers,layers[1:]):
        for i in range(n):
            j=(i+1)%n; face((r[i],r[j],s[j],s[i]),round)
    if closed:
        face(layers[0][::-1],False); face(layers[-1],False)
def ball(c,p,r,n=10,m=6):
    if isinstance(r,(int,float)): r=(r,)*3
    x,y,z=p
    rows=[]
    for i in range(m+1):
        a=(i/m-.5)*3.07
        rows.append((y+sin(a)*r[1],cos(a)*r[0],cos(a)*r[2],x,z))
    loft(c,rows,n)
def pipe(c,pts,width,n=7,round=True):
    pts=list(map(V,pts)); rings=[]
    if isinstance(width,(float,int)):width=[width]*len(pts)
    seed=F if abs((pts[-1]-pts[0]).normalized().dot(F))<.85 else X
    for i,p in enumerate(pts):
        up=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        a=up.cross(seed).normalized(); b=a.cross(up).normalized()
        r=width[i]
        u,v=(r,r) if isinstance(r,(float,int)) else r
        rings.append([point(p+a*(u*sin(2*pi*k/n))+b*(v*cos(2*pi*k/n)),c) for k in range(n)])
        seed=b
    join(rings,round)
def rod(c,p,q,r,t=None,n=8,round=True):
    pipe(c,[p,q],[r,r if t is None else t],n,round)
def gem(c,p,w,h,d):
    x,y,z=p
    loft(c,[(y-h,.002,.002,x,z),(y,w,d,x,z),(y+h,.002,.002,x,z)],6,False)
def plate(c,outline,tip):
    ids=[point(p,c) for p in outline]; t=point(tip,c,1.15)
    for i in range(len(ids)):face([ids[i-1],ids[i],t],False)
def band(c,x,y,z,w,d,h,n=12):
    loft(c,[(y-h*.5,w,d,x,z),(y+h*.5,w,d,x,z)],n,False)
def rivet(x,y,z,r=.012,c=gold):
    ball(c,(x,y,z),r,6,3)
def spike(c,p,q,r):
    rod(c,p,q,r,.0015,7,False)
def mantle(female):
    # Both cuts share the same four animated joints. Parameterise the weights
    # by distance down the pattern so a short scarf also bends at all seams.
    if female:
        cloth,shadow='5669715','3745545'
        rows=[(1.693,.201,-.156),(1.626,.277,-.197),(1.543,.325,-.222),
              (1.464,.334,-.226),(1.381,.318,-.223),(1.298,.295,-.215)]
    else:
        cloth,shadow='863a345','5821275'
        rows=[(1.69,.219,-.167),(1.568,.291,-.237),(1.29,.283,-.255),
              (.946,.311,-.281),(.587,.348,-.347),(.227,.387,-.388)]
    for i,(h,w,z) in enumerate(rows[1:-1]):
        rig('cloth'+str(i),(0,h,z),'chest' if i==0 else 'cloth'+str(i-1))
    # The knight's two tails are separate pieces below the gathered yoke.
    # The scout's much lighter mantle tapers to a single point over one hip.
    for side in ([0] if female else [-1,1]):
        layers=[]
        n=32 if female else 21
        for j in range(21):
            t=j/20
            k=min(j//4,4)
            f=j*.25-k
            y,w,z=[a+f*(b-a) for a,b in zip(rows[k],rows[k+1])]
            upper='chest' if k==0 else 'cloth'+str(k-1)
            lower='cloth'+str(min(3,k))
            use(upper if f==0 or upper==lower else {upper:1-f,lower:f})
            line=[]
            for i in range(n+1):
                u=i/n
                if female:
                    v=u*2-1
                    x=w*v+.033*t
                    fold=12*v+3.4*t+.65*sin(7.3*v+t*2)
                    d=z+.078*v*v+(.011+.006*t)*cos(fold)
                    h=y+(.126*abs(v-.59)-.082)*t**1.55-.036*(1-v*v)*sin(pi*t)
                else:
                    v=u if side==1 else 1-u
                    gap=.128*min(1,max(0,(t-.14)*2.3))**1.3+.024*t
                    x=side*(gap+(w-gap)*v)+.018*t*sin(t*5+side)
                    fold=14*v+side*.43+.64*sin(6*v-2*t)+.4*t
                    d=z+(.089-.055*t)*v**2+(.017+.025*t)*cos(fold)
                    h=y+.086*v**3*t**2-.087*(1-v)**2*(1-t)**4
                # Rolled darker border, bleached thread and a worn hem.
                h+=(.012*sin(107*u)+.009*cos(46*u)+.009*sin(69*u))*(.53 if female else 1.42)*t**10
                col=shadow if i in (0,n) or j==20 else runes if i in (1,n-1) or j==19 else cloth
                shade=(.87-.24*cos(fold)-.06*sin(9*u))*(1-.44*t**7)
                line.append(point((x,h,d),col,shade))
            layers.append(line)
        for a,b in zip(layers,layers[1:]):
            for i in range(n):
                face((a[i],a[i+1],b[i+1],b[i]))
    # Lower edge of the hood forms a shallow cowl above the opening.
    if not female:
        use('chest')
        layers=[]
        for i in range(7):
            line=[]
            for j in range(-9,10):
                v=j/9
                line.append(point((.216*v,1.702-.016*i-(.042+.023*i)*(1-v*v),
                                   -.158-(.082+.006*i)*(1-v*v)),shadow))
            layers.append(line)
        for r,s in zip(layers,layers[1:]):
            for j in range(len(r)-1):
                face((r[j],r[j+1],s[j+1],s[j]))
        for i in range(3):
            pts=[(.219*v,1.673-.025*i-(.121+.021*i)*(1-v*v),-.191-.074*(1-v*v)-.007*i)
                 for v in [j/6 for j in range(-6,7)]]
            pipe([cloth,shadow,cloth][i],pts,[(.027,.022)]*len(pts),7)

def cape(boss=False,robe=False):
    if name in ('hero','heroine'):
        return mantle(name=='heroine')
    # Soft multi-joint weights at three horizontal seams.
    sections=[(1.68,.315,-.165),(1.55,.37,-.224),(1.24,.35,-.274),(.92,.39,-.302),(.56,.45,-.365),(.19,.51,-.415)]
    if robe:sections=[(y,w*.89,z*.8) for y,w,z in sections]
    anchors=[(0,y,z) for y,w,z in sections]
    rig('cloth0',anchors[1],'chest');rig('cloth1',anchors[2],'cloth0');rig('cloth2',anchors[3],'cloth1');rig('cloth3',anchors[4],'cloth2')
    fabric=(iron,jet,brass) if boss else (blue,deep,brass) if robe else (red,blood,gold)
    lines=[]
    for i in range(19):
        f=i*.27772; k=int(f); t=f-k
        if i==18:k=4;t=1
        y,w,z=[a*(1-t)+b*t for a,b in zip(sections[k],sections[k+1])]
        a='cloth'+str(max(0,k-1)); b='cloth'+str(min(3,k))
        use(a if a==b or t==0 else {a:1-t,b:t})
        line=[]
        for j in range(31):
            v=j/15-1
            angle=v*5.6*pi+.5*sin(v*4+i*.2)
            depth=(.02+.029*i/18)*cos(angle)
            h=y+(.12*abs(v)**1.8-.048*cos(v*11)-(.13 if boss and j%3==0 else 0))*(i/18)**5
            zz=z+depth+.063*v*v
            x=v*w+.035*sin(i*.37)*i/18
            shade=.62-.31*cos(angle)+.09*sin(v*7)
            color=fabric[2] if j in [1,29] or i==17 else fabric[1] if j in (0,30) or i==18 else fabric[0]
            line.append(point((x,h,zz),color,shade))
        lines.append(line)
    for r,s in zip(lines,lines[1:]):
        for j in range(len(r)-1):
            face((r[j],r[j+1],s[j+1],s[j]))
    # Heirloom sunburst, inlaid into the upper folds.
    if boss:
        use('cloth0')
        for s in (-1,1):
            for i in range(4):
                p=(s*.03,1.442-i*.027,-.288)
                q=(s*(.19-i*.026),1.553-i*.059,-.287)
                plate(brass if boss else gold,[p,q,(q[0]*.9,q[1]-.031,q[2]),(p[0],p[1]-.024,p[2])],(s*.084,q[1]-.031,-.311))
        gem(gold,(0,1.39,-.3),.046,.157,.012)
        gem(purple if boss else red,(0,1.42,-.316),.026,.05,.009)
# Mirrored pieces share one profile. A panel covers only the outside arc
# so the thighs can cross and the inner elbow stays clear in a deep bend.
def guard_panel(s,rows,arc,n=10):
    strips=[]
    for color,profile in rows:
        strip=[]
        for i in range(n+1):
            a=arc[0]+(arc[1]-arc[0])*i/n
            strip.append(point(profile(a),color,.83+.16*cos(a)))
        strips.append(strip if s>0 else strip[::-1])
    for a,b in zip(strips,strips[1:]):
        for i in range(n):
            face((a[i],a[i+1],b[i+1],b[i]))

def traveler_leg(s,side,female):
    hip=(s*(.147 if female else .132),.966,0)
    knee=(s*(.159 if female else .178),.53,.08+s*.058)
    ankle=(s*(.179 if female else .210),.133,s*.102)
    rig('leg'+side,hip)
    rig('shin'+side,knee,'leg'+side)
    rig('foot'+side,ankle,'shin'+side)
    boot='48342b0' if female else '4851571'
    sole='201a170'
    lining='382c260' if female else '3536350'
    trim=seam if female else edge
    buckle='926f492'
    use('leg'+side)
    # Let the cloth narrow above the knee and round into the rear of the hip.
    # Use the same offset line for each guard to follow both staggered legs.
    def thigh(y,w,d,dz=0):
        x,_,z=V(knee).lerp(V(hip),(y-.53)/.436)
        return (y,w,d,x,z+dz)
    loft(lining,[
        thigh(.50,.083,.083),thigh(.574,.096,.1),thigh(.64,.102,.115),
        thigh(.74,.123,.141,.006),thigh(.83,.137,.158,-.003),
        thigh(.893,.145,.174,-.021),thigh(.946,.143,.162,-.024),
        thigh(.992,.115,.12,-.012)],16)
    for y,w,d in [(.659,.114,.13),(.809,.142,.163)]:
        loft([hide,umber,hide],[
            thigh(y-.018,w,d),thigh(y+.006,w+.003,d+.004),
            thigh(y+.023,w+.004,d+.006)],14,True,
            lambda p,a,k:(p[0],p[1]-.022*s*sin(a),p[2]))
    # An open tasset overlaps the buckle straps. The scout's plates cover
    # only the outer thigh, and the knight's guards reach round the front.
    for j in range(2 if female else 3):
        y=(.711 if female else .605)+j*.103
        def rim(offset,extra):
            def profile(a):
                h=y+offset-.049*sin(a+.43)
                _,w,d,x,z=thigh(h,min(.157,.117+(h-.57)*.121)+extra,
                                  min(.185,.135+(h-.57)*.158)+extra)
                return (x+s*w*sin(a),h,z+d*cos(a))
            return profile
        guard_panel(s,[(wool,rim(0,0)),(trim,rim(.009,.008)),(boot,rim(.019,.006)),
                       (boot if female else mid,rim(.116,-.001)),(iron,rim(.139,-.01))],
                       (.55 if female else -.57,2.46))
        rivet(*rim(.032,.008)(.73),.009,buckle)
        rivet(*rim(.032,.008)(2.28),.009,buckle)
    use('shin'+side)
    x,y,z=knee
    a,_,b=ankle
    def calf(h,w,d,dz=0):
        u,_,v=V(ankle).lerp(V(knee),(h-.133)/.397)
        return (h,w,d,u,v+dz)
    # A setback at the Achilles and a fuller calf keep a readable curve
    # in profile, particularly behind the shorter mantle.
    loft(boot,[
        calf(.119,.069,.076),calf(.174,.075,.084),calf(.213,.068,.074),
        calf(.261,.075,.084,-.004),calf(.363,.095,.105,-.014),
        calf(.412,.101,.106,-.007),calf(.469,.096,.097),
        calf(.517,.08,.081)],14)
    cuffs=[(.192,.079,.087),(.43,.106,.112)] if female else [(.192,.085,.102),(.423,.115,.128)]
    for h,w,d in cuffs:
        loft([sole,umber,boot,trim],[
            calf(h-.019,w-.004,d-.005),calf(h-.015,w,d),
            calf(h+.014,w,d),calf(h+.02,w+.003,d+.003)],14)
        _,_,_,u,v=calf(h,w,d)
        rivet(u+s*w,h,v,.011,buckle)
    if female:
        # Lapped leather cuff and two creases where the boot flexes.
        loft([lining,umber,hide],[
            calf(.398,.106,.114),calf(.423,.111,.119),calf(.457,.111,.113)],14,True,
            lambda p,t,i:(p[0],p[1]-.029*cos(t+.33*s),p[2]))
        for k in range(2):
            h=.227+k*.044
            loft([wool,umber,boot],[
                calf(h,.074,.084),calf(h+.017,.083,.093),calf(h+.029,.08,.086)],12,True,
                lambda p,t,i:(p[0],p[1]+.012*sin(2*t+.8*k),p[2]))
    else:
        # The shin ridge belongs to the plate itself, avoiding a floating
        # seam when the trailing foot is bent far behind the knee.
        loft([iron,mid,'69747b1',wrought,edge,'6a737c1'],[
            calf(.157,.076,.09),calf(.196,.081,.096),
            calf(.265,.084,.097),calf(.402,.106,.109,-.007),
            calf(.455,.112,.114),calf(.466,.104,.104)],16,True,
            lambda p,t,i:(p[0],p[1]+.011*cos(t),p[2]+.015*max(0,cos(t))**18))
    ball(lining,knee,(.093,.089,.091))
    # Knee cups keep a rolled, shield-shaped leading edge.
    def knee_rim(h,r):
        return lambda t:(x+s*r*sin(t),y+h*(1-.41*sin(t)**2),z+r*cos(t)+.012)
    guard_panel(s,[(iron,knee_rim(-.105,.092)),(trim,knee_rim(-.092,.106)),
                   (boot,knee_rim(-.082,.108)),(boot if female else wrought,knee_rim(.004,.125)),
                   (boot,knee_rim(.077,.102)),(trim,knee_rim(.088,.097))],(-1.27,1.71))
    rivet(x+s*.123,y,z+.025,.014,buckle)
    use('foot'+side)
    # The outsole is shortened behind the ankle, flattened at the toe and
    # kept on the same ground plane for both rigs.
    def foot_shape(p,t,k):
        return (p[0]*(1+.12*cos(t))-a*.12*cos(t),
                p[1]+.009*max(0,cos(t))**5,p[2])
    loft([black,sole,'654c381' if not female else umber,sole],[
        (.005,.094,.169,a,b+.073),(.019,.101,.173,a,b+.073),
        (.042,.101,.174,a,b+.073),(.052,.096,.17,a,b+.073)],16,True,foot_shape)
    loft([lining,boot,boot,lining,boot],[
        (.041,.096,.169,a,b+.072),(.079,.095,.162,a,b+.069),
        (.111,.084,.112,a,b+.038),(.15,.076,.086,a,b),
        (.18,.069,.079,a,b)],16,True,foot_shape)
    for i in range(2 if female else 3):
        c=b+.166-.048*i
        h=.116+.019*i
        w=.082+.008*i
        pipe(umber if female else mid,[(a-w,.059,c),(a-.84*w,h-.027,c),
             (a-.48*w,h-.006,c),(a,h,c),(a+.48*w,h-.006,c),
             (a+.84*w,h-.027,c),(a+w,.059,c)],[.009]*7,6)

def glove(s,hand,female):
    # The wrist socket is centred on the grip so the wrapped fingers follow
    # the weapon, including when the wrist rolls away from the forearm.
    x,y,z=hand
    scale=.93 if female else 1
    leather='4530280' if female else '39332e0'
    top='6843350' if female else '62696c1'
    ball(leather,(x+s*.026,y,z-.031),(.071,.078*scale,.053))
    ball(top,(x+s*.06,y,z-.014),(.034,.069*scale,.052),9)
    for j in range(4):
        h=y+(.054-.036*j)*scale
        points=[(x+s*.064,h,z+.004),(x+s*.055,h,z+.054),
                (x+s*.007,h-.001,z+.068),(x-s*.046,h+.003,z+.05),
                (x-s*.052,h+.009,z+.016)]
        pipe(leather,points,[.021,.022,.019,.017,.013],7)
        pipe(top,points[:3],[.023,.024,.019],6)
    pipe(top,[(x+s*.023,y+.039,z-.066),(x-s*.043,y+.054,z-.044),
              (x-s*.071,y+.048,z+.003),(x-s*.059,y+.027,z+.046)],
              [.034,.031,.027,.018],8)

def traveler_arm(s,side,female):
    shoulder=(s*(.290 if female else .336),1.592,.014)
    elbow=(s*(.380 if female else .438),1.245,.033)
    hand=(s*(.397 if female else .459),.984,.277)
    rig('arm'+side,shoulder,'chest')
    rig('elbow'+side,elbow,'arm'+side)
    rig('hand'+side,hand,'elbow'+side)
    use('arm'+side)
    x,y,z=shoulder
    scale=.82 if female else 1
    sleeve='4433290' if female else '393d401'
    metal='7475741' if female else '8089901'
    def upper(t):return V(shoulder).lerp(V(elbow),t)
    pipe(sleeve,[upper(t) for t in (-.082,.09,.37,.59,.74,.95,1.03)],
         [r*scale for r in (.102,.123,.105,.11,.092,.083,.076)],12)
    for j in range(3):
        t=.6+j*.119
        rod(umber if female else mid,upper(t),upper(t+.046),(.109-.009*j)*scale,
            (.112-.009*j)*scale,10)
    ball(sleeve,shoulder,(.116*scale,.064*scale,.116*scale))
    if female and s<0:
        # Lighter layered sleeve on the unplated side.
        for j in range(3):
            t=.09+.162*j
            pipe([sleeve,umber,sleeve][j],[upper(t-.063),upper(t+.053),upper(t+.125)],
                 [.096,.105,.087],12)
        use('chest')
        # Spread the shawl from the brooch across the unarmoured shoulder.
        loft(['3848525','586f785','3848525','586f785','586f785'],[
            (1.571,.154,.168,-.29,.019),(1.582,.155,.169,-.29,.019),
            (1.592,.153,.168,-.29,.019),(1.677,.14,.154,-.275,.014),
            (1.709,.098,.117,-.233,.009)],16,True,
            lambda p,a,k:(p[0],p[1]+.029*sin(a)+.012*cos(4*a+.35*k),p[2]))
    else:
        # The upper cap rides on the torso. Attaching it entirely to the
        # upper arm would drive it into the head during overhead attacks.
        for j in range(2 if female else 3):
            t=.46-j*.15 if not female else .335-j*.157
            u=upper(t).x
            h=upper(t).y
            r=(.131+j*.014)*scale
            loft([iron,wrought,mid,metal,iron],[
                (h-.028,r*.97,r*1.06,u,z),(h-.019,r*1.035,r*1.095,u,z),
                (h-.009,r*1.03,r*1.096,u,z),(h+.062,r*.96,r*1.05,u-.018*s,z),
                (h+.084,r*.72,r*.83,u-.031*s,z)],14,True,
                lambda p,t,k:(p[0],p[1]-.029*s*sin(t),p[2]))
        # Let the leather suspension move the cap just enough to keep the
        # sleeve covered, without rotating a rigid plate into the helmet.
        use({'chest':.78,'arm'+side:.22})
        r=.154 if female else .19
        u=x+.019*s
        h=1.589 if female else 1.603
        loft([iron,mid,edge,metal,metal,wrought,metal,mid],[
            (h-.043,.92*r,.97*r,u,z),(h-.036,r,r*1.045,u,z),
            (h-.023,1.013*r,r*1.06,u,z),(h-.014,r,r*1.047,u,z),
            (h+.053,.93*r,.951*r,u-.013*s,z),(h+.092,.742*r,.801*r,u-.024*s,z),
            (h+.12,.456*r,.533*r,u-.038*s,z),(h+.13,.18*r,.233*r,u-.048*s,z)],
            22,True,lambda p,t,k:(p[0],p[1]-.043*s*sin(t)*(1 if k<=4 else .72 if k==5 else .29 if k==6 else .1),p[2]))
        for a in (.23,1.57,2.91):
            rivet(u+s*r*sin(a),h+.002-.047*sin(a),z+r*1.038*cos(a),.013,brass)
        # A small votive inlay remains visible under the game camera.
        for j in range(-1,2):
            pipe(mark,[(u+s*r,h-.047,z+.023*j),(u+s*.935*r,h-.015,z+.023*j),
                       (u+s*.834*r,h+.018,z+.023*j),(u+s*.678*r,h+.059,z+.023*j)],.0045,5)
    use('elbow'+side)
    def at(t):return V(elbow).lerp(V(hand),t)
    ball(sleeve,elbow,(.094*scale,.086*scale,.087*scale))
    ball(umber if female else mid,at(.016)+X*(s*.061*scale),
         (.046*scale,.083*scale,.083*scale))
    pipe(sleeve,[at(t) for t in (0,.21,.58,.81,1)],
         [r*scale for r in (.076,.092,.077,.065,.054)],12)
    pipe('6043330' if female else metal,
         [at(t) for t in (.163,.224,.365,.638,.8,.836)],
         [r*scale for r in (.101,.106,.098,.078,.069,.074)],12)
    for j,(t,r) in enumerate([(.183,.107),(.41,.098),(.774,.075)]):
        pipe(hide if female else mid,[at(t-.023),at(t),at(t+.065),at(t+.074)],
             [v*scale for v in (r-.004,r+.004,r+.003,r-.004)],10)
        rivet(*(at(t+.021)+X*(s*scale*(r+.003))),.01,brass)
    pipe(wrought if female else edge,[at(.215)+X*(s*.096*scale),
         at(.432)+X*(s*.094*scale),at(.822)+X*(s*.069*scale)], [.009,.008,.004],6)
    use('hand'+side)
    glove(s,hand,female)
    return hand

def leg(s,id,armored,dead,boss):
    suffix='L' if s>0 else 'R'
    if id in ('hero','heroine'):return traveler_leg(s,suffix,id=='heroine')
    hip=(s*.121,.966,0)
    robed = not (armored or dead or id=='smith')
    knee=(s*.127,.53,.024) if robed else (s*.186,.53,.08+s*.058)
    ankle=(s*.143,.133,.008) if robed else (s*.22,.133,s*.102)
    rig('leg'+suffix,hip);rig('shin'+suffix,knee,'leg'+suffix);rig('foot'+suffix,ankle,'shin'+suffix)
    use('leg'+suffix)
    shell,lightplate,trim=(iron,mid,brass) if boss else (mid,steel,gold)
    x,y,z=knee
    a,h,b=ankle
    if dead:
        rod(bone,hip,knee,.048,.032)
        for i in (-1,1):ball(ivory,(x+i*.025,y,z),.042,7,4)
    else:
        pipe(hide,[hip,((x+hip[0])*.5,.805,z*.5),knee],[.122,.129,.088],10)
        if armored:
            loft(shell,[(.555,.088,.091,x,z),(.59,.105,.109,x,z),(.72,.124,.13,s*.151,z*.67),(.91,.12,.129,s*.138,.017)])
            for k in range(3):
                l=.771+k*.083
                u=s*(.18-.014*k);v=z*.48-k*.023
                loft(lightplate if k==2 else shell,[(l,.144,.142,u,v), (l+.075,.135,.14,u-.011*s,v-.012), (l+.1,.121,.12,u-.012*s,v-.013)],10,False,lambda p,t,i:(p[0],p[1]-.038*abs(sin(t)),p[2]))
                band(trim if k==0 else dark,u,l+.007,v,.147,.148,.017)
        else:
            rod(black,(x,y+.09,z),knee,.095,.077)
    use('shin'+suffix)
    if dead:
        for i in (-1,1):rod(ivory,(x+i*.023,y,z),(a+i*.021,h,b),.021,.017)
        band(hide,x,.446,z-.018,.062,.063,.056)
    else:
        pipe(dark if armored else leather,[ankle,(a,.245,b+.014),(x,.397,z-.021),knee],[.067,.076,.095,.072],10)
        if armored:
            loft(lightplate,[(.163,.077,.089,a,b),(.331,.09,.098,a,b+.02),(.456,.108,.119,x,z-.017),(.481,.097,.103,x,z-.01)],10,False)
            pipe(trim,[(a,.168,b+.09),(a,.335,b+.12),(x,.485,z+.104)],[.008,.014,.02],5)
            for t in (-1,1):
                pipe(shell,[(a+.075*t,.186,b+.014),(a+.065*t,.33,b+.081),(x+.08*t,.441,z+.074)],.012,5)
            ball(shell,knee,(.111,.107,.11))
            gem(lightplate,(x,y,z+.09),.106,.111,.057)
            band(trim,a,.17,b,.08,.094,.026)
        else:
            for i in range(3):band(hide,a,.212+i*.075,b+i*.02,.091,.096,.029)
    use('foot'+suffix)
    loft(black,[(.008,.095,.175,a,b+.073),(.052,.098,.172,a,b+.074)],10)
    loft(shell if armored else rust if dead else hide,[(.043,.097,.172,a,b+.069),(.082,.093,.163,a,b+.064),(.141,.083,.104,a,b),(.185,.076,.09,a,b)],10,False)
    if armored:
        for i in range(3):band(trim if i==0 else lightplate,a,.084+i*.021,b+.166-.048*i,.091,.077,.037,10)
def arm(s,id,armored,dead,boss):
    suffix='L' if s>0 else 'R'
    if id in ('hero','heroine'):return traveler_arm(s,suffix,id=='heroine')
    shoulder=(s*.326,1.592,.014)
    elbow=(s*.462,1.274,.048)
    hand=(s*.47,1.008,.276)
    rig('arm'+suffix,shoulder,'chest');rig('elbow'+suffix,elbow,'arm'+suffix);rig('hand'+suffix,hand,'elbow'+suffix)
    use('arm'+suffix)
    plateC,edge,trim=(iron,dark,brass) if boss else (steel,mid,gold) if armored else (rust,iron,brass)
    x,y,z=shoulder
    if dead:rod(ivory,shoulder,elbow,.04,.027)
    else:
        pipe(dark if armored else blue if id=='mage' else hide,[shoulder,(s*.41,1.43,.035),elbow],[.119,.114,.085],10)
        if not armored:
            loft(deep,[(1.276,.135,.144,s*.459,.05),(1.453,.123,.118,s*.399,0),(1.623,.143,.159,x,0)],10)
            band(brass,s*.457,1.299,.05,.139,.15,.025)
    if armored or dead:
        scale=1.19 if boss else .84
        for i in range(3):
            u=x+s*(.112-i*.046); k=y-.213+.112*i
            r=(.147+.03*i)*scale
            loft(plateC if i!=1 else edge,[(k,r,r*1.07,u,z),(k+.041,r,r*1.06,u,z),(k+.136,r*.8,r*.89,u-.016*s,z),(k+.179,r*.49,r*.53,u-.041*s,z)],10,False,lambda p,t,j:(p[0],p[1]-.057*sin(t)*s,p[2]))
            loft([brass,trim],[(k,r+.007,r*1.07+.007,u,z),(k+.03,r+.009,r*1.07+.008,u,z)],10,False,lambda p,t,j:(p[0],p[1]-.057*sin(t)*s,p[2]))
            if i==2:
                for d in (-1,1):
                    if boss:gem(trim,(u,k+.051,z+r*1.083*d),.041,.06,.016)
                    rivet(u,k+.055,z+(r*1.08+.004)*d,.015,flame if boss else brass)
                if boss:
                    for d in range(-1,2):
                        spike(brass,(u+s*.09,k+.071,d*.127),(u+s*(.3-.06*abs(d)),k+.31-.068*abs(d),d*.22),.066)
    use('elbow'+suffix)
    xe,ye,ze=elbow
    if dead:
        for j in (-1,1):rod(bone,(xe+j*.022,ye,ze),(hand[0]+j*.021,hand[1],hand[2]),.024,.018)
    else:rod(leather,elbow,hand,.087,.06)
    ball(edge if armored else hide,elbow,.098 if armored else .067)
    q=V(hand)-V(elbow)
    def at(t):return V(elbow)+q*t
    if armored or dead:
        pipe(plateC,[at(.12),at(.22),at(.54),at(.91)],[.102,.11,.092,.067] if not dead else [.074,.081,.078,.05],12,False)
        for i in range(3):
            r=(.109-i*.019)*(.72 if dead else 1)
            rod(trim if i!=1 else edge,at(.16+i*.323),at(.25+i*.323),r,r+.005,9,False)
        if boss:spike(brass,at(.36),at(.36)+V((s*.206,.135,-.041)),.083)
    else:
        pipe(blue if id=='mage' else leather,[at(.09),at(.63),at(.84)],[.139,.108,.117],10)
        rod(brass,at(.77),at(.827),.124)
    use('hand'+suffix)
    x,y,z=hand
    ball(dark if armored else bone if dead else hide,hand,(.074,.091,.076),9)
    for i in range(4):
        u=y-.05+.036*i
        rod(plateC if armored else ivory if dead else leather,(x+.03*s,u,z+.06),(x-.056*s,u,z+.044),.02,.017,6)
    return hand
def torso(id,armored,dead,boss):
    use('root')
    hue=dark if boss else mid if armored else hide
    ball(hue if not dead else bone,(0,1.,0),(.264,.146,.172))
    if armored:
        loft(dark,[(.898,.265,.177),(1.03,.253,.177),(1.241,.212,.142)])
        # Split tabard with spear-shaped hem.
        for s in (-1,1):
            p=[(0,1.047,.19),(s*.111,1.05,.178),(s*.098,.759,.223),(s*.04,.655,.236),(.014*s,.741,.219)]
            plate(blood if boss else red,p,(s*.05,.944,.224));pipe(brass,p[1:4],.009,5)
    elif not dead and id!='smith':
        loft(blue if id=='mage' else deep,[(.073,.428,.313,0,-.03),(.43,.337,.274),(.8,.302,.213),(1.067,.248,.189)],18,True,lambda p,t,i:(p[0]+.014*sin(t*6),p[1]+.038*cos(7*t) if i==0 else p[1],p[2]+.021*cos(t*6)))
        for s in (-1,1):pipe(brass,[(s*.181,.111,.287),(s*.125,.552,.255),(s*.095,1.062,.175)],.008)
    band(hide,0,1.046,0,.266,.198,.13)
    for off in (-.059,.059):band(brass,0,1.046+off,0,.268,.198,.013)
    gem(gold,(0,1.045,.208),.106,.099,.037)
    gem(black,(0,1.045,.24),.066,.06,.019)
    gem(flame if boss else ruby,(0,1.045,.262),.029,.044,.013)
    for s in (-1,1):
        band(leather,s*.223,1.009,.124,.078,.072,.132,8)
        band(hide,s*.223,1.035,.124,.081,.076,.05,8)
        rivet(s*.223,1.037,.201,.015)
    use('chest')
    if dead:
        for i in range(10):
            ball(bone,(0,1.119+.063*i,-.021),(.064,.051,.073),8,4)
        for s in (-1,1):
            for i in range(6):
                h=1.249+i*.066
                w=.213+.048*sin(i*.65)
                pipe(ivory,[(0,h+.031,-.052),(w*s*.65,h-.021,-.106),(w*s,h-.05,-.001),(w*s*.75,h-.061,.115),(s*.019,h-.007,.16)],[.026,.024,.019,.021,.017],6)
        rod(bone,(0,1.282,.142),(0,1.614,.155),.039,.046)
        loft(rust,[(1.468,.271,.184), (1.58,.306,.211),(1.654,.288,.153),(1.676,.186,.13)],10,False)
        band(brass,0,1.474,0,.276,.188,.027)
    elif armored:
        shade,facet,trim=(dark,iron,brass) if boss else (mid,light,gold)
        loft(shade,[(1.04,.208,.142),(1.213,.212,.17),(1.49,.318,.208),(1.616,.303,.18),(1.712,.127,.115)])
        for i in range(3):
            h=1.123+.084*i
            r=.224+.013*i
            loft(shade if i==1 else dark,[(h,r,.19),(h+.099,r+.012,.191)],10,False,lambda p,t,k:(p[0],p[1]-.052*cos(t),p[2]))
            loft(trim if i==2 else facet,[(h,r+.004,.194),(h+.012,r+.006,.197)],10,False,lambda p,t,k:(p[0],p[1]-.052*cos(t),p[2]))
        loft(iron if boss else steel,[(1.338,.26,.195),(1.427,.308,.224),(1.559,.342,.234),(1.659,.262,.162),(1.707,.154,.14)],14,False,lambda p,t,k:(p[0],p[1]-.077*cos(t) if k==0 else p[1],p[2]))
        for s in (-1,1):
            p=[(0,1.262,.198),(s*.23,1.343,.116),(s*.324,1.599,.081),(s*.105,1.632,.184),(0,1.552,.232)]
            plate(shade if boss else steel,p,(s*.124,1.509,.252))
            pipe(trim,p[:3],[.011,.017,.009])
            for i in range(3):
                pipe(trim,[(0,1.409+.036*i,.237),(s*.119,1.471+.038*i,.254),(s*.259,1.514+.049*i,.178)],[.017,.014,.004],6)
            ball(trim,(s*.199,1.644,.16),.049,8,5)
        gem(trim,(0,1.49,.251),.059,.148,.033)
        gem(flame if boss else red,(0,1.503,.278),.031,.069,.018)
        band(trim,0,1.675,0,.206,.166,.046)
    else:
        loft(deep if id=='mage' else leather,[(1.064,.245,.176),(1.222,.216,.143),(1.502,.301,.182),(1.613,.318,.181),(1.687,.135,.13)])
        for i in range(3):
            pipe(brass,[(-.212,1.647,.114),(0,1.373+i*.053,.196),(.212,1.647,.114)],.01)
        band(blue,0,1.606,0,.344,.222,.116)
        gem(gold,(0,1.57,.229),.054,.09,.03)
        gem(cyan if id=='mage' else red,(0,1.57,.26),.026,.052,.018)
    rod(black if not dead else bone,(0,1.61,0),(0,1.86,.02),.099 if not dead else .056)
def head(id,dead,boss):
    rig('head',(0,1.722,.024),'chest');use('head')
    if dead or boss:
        skull=iron if boss else ivory
        jaw=brass if boss else bone
        ball(skull,(0,1.912,.05),(.156,.157,.164),14,9)
        for s in (-1,1):
            ball(skull,(s*.083,1.845,.163),(.056,.046,.045))
            ball(void,(s*.066,1.894,.189),(.058,.047,.036))
            gem(flame if boss else eye,(s*.064,1.885,.223),.036,.018,.009)
            rod(jaw,(s*.008,1.921,.218),(s*.129,1.959,.174),.023,.015)
            rod(jaw,(s*.099,1.819,.108),(s*.064,1.748,.202),.029,.022)
        gem(void,(0,1.836,.219),.017,.034,.01)
        ball(skull,(0,1.748,.188),(.084,.023,.033))
        ball(void,(0,1.786,.194),(.078,.038,.019))
        for i in range(-3,4):
            z=.222-.002*i*i
            spike(tooth,(i*.019,1.817,z),(i*.019,1.791-.023*(abs(i)==3),z),.011)
            spike(tooth,(i*.017,1.754,z),(i*.017,1.775,z),.01)
        if boss:
            for s in (-1,1):
                pipe(jet,[(s*.102,1.968,.047),(s*.239,2.024,.015),(s*.308,2.145,-.052),(s*.303,2.25,-.084),(s*.26,2.366,-.108)],[.09,.083,.056,.03,.002],10,False)
                for i in range(3):
                    p=V((s*(.168+i*.036),1.997+i*.028,.027-i*.018))
                    rod(brass,p,p+V((.016*s,.011,-.009)),.097-i*.007)
                spike(brass,(s*.114,1.898,.004),(s*.16,2.186,-.12),.071)
            gem(brass,(0,1.972,.204),.074,.158,.044)
            gem(flame,(0,2.009,.241),.039,.065,.009)
    else:
        mage=id=='mage'
        ball(void if mage else 'bf87620',(0,1.863,.07),(.132,.163,.127),12)
        if not mage:
            gem('b873590',(0,1.859,.193),.026,.043,.023)
            if id!='daughter':pipe(dark,[(0,1.839,.15),(0,1.774,.158),(0,1.683,.167)],[.102,.076,.032])
        for s in (-1,1):
            gem(cyan if mage else dark,(s*.052,1.878,.181),.034,.013,.01)
        loft(deep if mage else maroon,[(1.675,.188,.153,0,-.051),(1.897,.188,.189,0,-.046),(2.013,.161,.198,0,-.031),(2.096,.043,.065,0,-.112)],12,False)
        for s in (-1,1):
            paths=[(s*.135,1.695,.172),(s*.157,1.84,.173),(s*.134,1.949,.191),(0,2.01,.229)]
            pipe(blue if mage else blood,paths,[.087,.069,.068,.054])
            pipe(brass,[(x,y,z+.059) for x,y,z in paths],.011)
def blade(p,short=False,obsidian=False):
    # Templates are placed in a grip-local coordinate system along +Z.
    x,y,z=p
    r=.72 if short else 1
    rod(hide,(x,y,z-.238*r),(x,y,z+.183),.029)
    for i in range(6):
        rod(brass,(x,y,z-.154+i*.048),(x,y,z-.14+i*.048),.032)
    gem(gold,(x,y,z-.217*r),.046,.05,.059)
    for s in (-1,1):
        pipe(gold,[(x,y,z+.165),(x+s*.119*r,y,z+.141),(x+s*.196*r,y,z+.208)],[.051,.033,.009],6,False)
    gem(brass,(x,y,z+.176),.084,.054,.12)
    gem(flame if obsidian else runes,(x,y+.059,z+.182),.037,.011,.061)
    length=.61 if short else 1.35 if obsidian else 1.179
    rings=[]
    for k,(h,w,d) in enumerate([(.211,.067,.031),(.263,.08,.033),(.355,.061,.027),(length*.859,.041,.018),(length,.001,.002)]):
        if obsidian:w*=1.65
        rings.append([point((x+w*a*r,y+d*b,z+h),hue) for a,b,hue in [(-1,0,gold if obsidian else light),(-.54,-.75,dark if obsidian else steel),(0,-1,flame if obsidian else mid),(.54,-.75,dark if obsidian else steel),(1,0,gold if obsidian else light),(.54,.75,dark if obsidian else steel),(0,1,flame if obsidian else mid),(-.54,.75,dark if obsidian else steel)]])
    join(rings,False)
    if not short:
        for i in range(6):
            gem(flame if obsidian else runes,(x,y+.031-.001*i,z+.32+.095*i),.01,.004,.036)
def pole(p,id):
    x,y,z=p
    height=1.16 if id in ('staff','spear') else .82
    rod(hide,(x,y-.821,z),(x,y+height,z),.039,.031,9)
    for a,r in [(-.78,.053),(-.234,.043),(.236,.042),(height-.115,.056),(height-.048,.063)]:
        band(brass,x,y+a,z,r,r,.053,8)
    if name.startswith('wp_'):
        for i in range(5):
            band(runes,x,y+height-.17-i*.047,z,.043,.043,.021)
    if id=='spear':
        gem(light,(x,y+height+.126,z),.105,.313,.051)
        gem(gold,(x,y+height+.09,z+.046),.037,.205,.012)
        for s in (-1,1):
            spike(gold,(x,y+height-.09,z),(x+.142*s,y+height+.205,z),.043)
    if id=='staff':
        for s in (-1,1):
            pipe(gold,[(x,y+height-.087,z),(x+s*.126,y+height+.053,z),(x+s*.092,y+height+.201,z),(x,y+height+.293,z)],[.04,.032,.019,.004],6)
        gem(cyan,(x,y+height+.128,z),.074,.148,.076)
    if id=='hammer':
        for s in (-1,1):
            rod(mid,(x,y+height,z),(x,y+height,z+.238*s),.157,.207,8,False)
            rod(gold,(x,y+height,z+.181*s),(x,y+height,z+.203*s),.208,.206,8,False)
        gem(gold,(x-.189,y+height,z),.016,.139,.135)
        gem(runes,(x-.208,y+height,z),.013,.081,.083)
    if id=='axe':
        for s in (-1,1):
            def arc(v,w):return (x+v,y+height+w[0],z+w[1]*s)
            curve=[(-.137,0),(-.114,.122),(-.186,.238),(-.303,.321),(-.181,.386),(.039,.409),(.246,.344),(.142,.211),(.123,.105),(.128,0)]
            for faceSide in (-1,1):
                plate(steel,[arc(0,w) for w in curve],arc(.056*faceSide,(0,.163)))
                pipe(brass,[arc(.053*faceSide,w) for w in [(-.11,.045),(-.119,.185),(-.163,.268),(.021,.29),(.157,.245),(.111,.126)]],.013,5)
            pipe(light,[arc(0,w) for w in curve[3:7]],.011)
        gem(brass,(x,y+height,z),.074,.204,.089)
def bow(p):
    x,y,z=p
    # Endpoints are shared with the animated string in heroMotion.ts.
    for s in (-1,1):
        path=[(x,y+s*h,z+d) for h,d in [(0,0),(.13,.005),(.23,.026),(.326,.041),(.395,.032),
            (.467,.006),(.535,-.037),(.602,-.089),(.676,-.155),(.746,-.197),(.798,-.209),(.839,-.204),(.86,-.188)]]
        widths=[.031,.036,.041,.038,.034,.031,.027,.024,.022,.018,.014,.009,.003]
        pipe('6645340',path,widths,10)
        for side in (-1,1):
            pipe('9381632',[(a+side*r*.86,b,c+.009) for (a,b,c),r in zip(path,widths)],[r*.18 for r in widths],6)
        for i in [1,3,8,10]:
            p0=V(path[i]); d=(V(path[i+1])-V(path[i-1])).normalized()
            rod(gold,p0-d*.018,p0+d*.018,widths[i]+.006,widths[i]+.005,10)
            rod(iron,p0-d*.005,p0+d*.005,widths[i]+.009,n=10)
        gem(brass,(x,y+s*.235,z+.037),.047,.107,.051)
        for side in [-1,1]:
            gem(runes,(x+side*.045,y+s*.235,z+.037),.007,.05,.021)
    rod(hide,(x,y-.132,z),(x,y+.132,z),.036)
    for j in range(-5,6):band('291e180',x,y+j*.021,z,.037,.037,.004,10)
def tome(p):
    x,y,z=p
    for s in (-1,1):
        for c,v in [(brass,0),(linen,.017),(ivory,.037)]:
            a=y+.023+v
            plate(c,[(x,a,z-.158),(x,a,z+.158),(x+s*.188,a+.063,z+.158),(x+s*.188,a+.063,z-.158)],(x+s*.095,a+.054,z))
        for i in range(5):rod(runes,(x+s*.034,y+.093,z+.092-i*.041),(x+s*.156,y+.122,z+.092-i*.041),.005)
    gem(purple,(x,y+.27,z),.063,.146,.051)
def fiend():
    for s in (-1,1):
        ws='wingL' if s>0 else 'wingR'
        rig(ws,(s*.202,1.58,-.187),'chest'); use(ws)
        path=[(s*.189,1.546,-.133),(s*.439,1.709,-.33),(s*.616,2.141,-.542),(s*1.047,2.474,-.695),(s*1.45,2.274,-.637),(s*1.796,1.828,-.527)]
        pipe(jet,path,[.099,.119,.101,.071,.069,.016],9)
        pipe(brass,[(x,y+.018,z+.066) for x,y,z in path[1:]],[.034,.022,.016,.011,.002],7)
        spike(ivory,path[3],(s*1.35,2.658,-.586),.09)
        spike(brass,path[4],(s*1.772,2.386,-.612),.056)
        ends=[path[0],(s*.536,.788,-.662),(s*1.029,.902,-.943),(s*1.474,1.188,-.883),(s*1.908,1.291,-.59),path[5],path[4]]
        for i,tip in enumerate(ends):
            mid=tuple((V(tip)+V(path[3]))*.5+V((.089*s,.021,-.044)))
            pipe(iron,[path[3],mid,tip],[.055,.037,.005])
            if i:
                prev=ends[i-1]
                midprev=tuple((V(prev)+V(path[3]))*.5+V((.089*s,.021,-.044)))
                notch=tuple((V(prev)+V(tip))*.5+V((0,.221 if i<=4 else 0,-.044)))
                plate(maroon if i%2 else blood,[path[3],mid,tip,notch,prev,midprev],tuple((V(mid)+V(midprev))*.5+V((0,.044,-.133))))
        use('handL' if s>0 else 'handR')
        for i in range(4):
            x=s*.47+(i-1.5)*.049
            pipe(iron,[(x,1.034,.319),(x,1.016,.431),(x,.932,.525)],[.035,.024,.002])
        gem(flame,(s*.501,.927,.401),.053,.109,.056)
    use('chest')
    for i in range(6):
        h=1.312+.058*i
        for s in (-1,1):spike(jet,(s*.145,h,-.181),(s*.264,h+.125,-.48),.054)
def artisan():
    # Bare head, iron-grey beard and heat-stained leather apron.
    rig('head',(0,1.722,.024),'chest');use('head')
    skin='ba79540'
    ball(skin,(0,1.871,.063),(.166,.208,.163),12)
    ball(hide,(0,1.941,-.008),(.178,.145,.17),12)
    for s in (-1,1):
        rod(void,(s*.03,1.898,.217),(s*.105,1.908,.197),.013)
        rod(hide,(s*.009,1.92,.23),(s*.107,1.94,.188),.021)
        ball(skin,(s*.166,1.865,.045),(.02,.046,.029))
        pipe(dark,[(s*.139,1.89,.117),(s*.131,1.784,.165),(s*.045,1.723,.223)],[.031,.055,.065])
    ball(dark,(0,1.749,.202),(.13,.109,.079))
    gem(skin,(0,1.859,.226),.041,.056,.05)
    use('chest')
    for s in (-1,1):pipe(hide,[(s*.201,1.69,.022),(s*.14,1.63,.202),(s*.104,1.38,.223)],.029)
    plate(hide,[(-.188,1.588,.232),(.188,1.588,.232),(.219,.764,.253),(-.219,.764,.253)],(0,1.187,.276))
    for s in (-1,1):rivet(s*.157,1.551,.249,.021)
def pontiff():
    use('head')
    band(brass,0,2.049,-.031,.176,.206,.088,14)
    for i in range(12):
        a=i*pi/6
        x=sin(a);z=cos(a)
        spike(gold,(.144*x,2.061,.173*z-.033),(.248*x,2.28+.12*(i%2==0),.279*z-.033),.046)
    gem(flame,(0,2.101,.177),.052,.107,.018)
    use('chest')
    for s in (-1,1):
        for i in range(5):
            spike(brass,(s*.261,1.592,-.111+i*.06),(s*(.432+.04*i),1.958-i*.062,-.152+i*.046),.072)
        pipe(blood,[(s*.186,1.646,.213),(s*.145,1.262,.215),(s*.154,.533,.284),(s*.196,.143,.319)],[(.084,.016),(.064,.024),(.069,.034),(.088,.031)],8)
        pipe(gold,[(s*.186,1.646,.231),(s*.145,1.262,.244),(s*.154,.533,.317),(s*.196,.143,.355)],.012,6)
def oldWoman():
    use('head')
    for s in (-1,1):
        pipe(linen,[(s*.132,1.958,.197),(s*.161,1.813,.202),(s*.185,1.636,.21),(s*.129,1.519,.229)],[.069,.062,.049,.005])
    pipe(linen,[(-.154,1.916,.211),(0,2.001,.26),(.154,1.916,.211)],.037)
    ball('b884680',(0,1.775,.173),(.081,.072,.032))
    gem(maroon,(0,1.797,.209),.037,.006,.005)
    pipe('8476680',[(-.128,1.87,.141),(-.064,1.879,.182),(0,1.876,.201),(.064,1.869,.183),(.129,1.863,.142)],[(.042,.014)]*5,9)
# Palette 5 is the dye channel, 6 is the votive mark and 7 is the high tier border.
# Keep the cloth animated by the spine, not the head, to avoid cape stretching.
wrought='7d84851'
edge='afb3ae1'
umber='6242310'
seam='9068480'
stitch='aa91670'
mail='5556581'
wool='2e25200'
mark='b1a07b6'
runes='7363487'
# Radius, depth and center of each cross section are independent.
# Panel seams and hardware sample the shell itself, including its curvature.
def shell_section(rows,y):
    for a,b in zip(rows,rows[1:]):
        if y<=b[0]:
            f=max(0,(y-a[0])/(b[0]-a[0]))
            return [p+f*(q-p) for p,q in zip(a[1:],b[1:])]
    return rows[-1][1:]

def shell_point(rows,y,angle,pad=0):
    w,d,z,relief=shell_section(rows,y)
    c=cos(angle); s=sin(angle)
    # The breastplate has a forged medial keel. Leather is instead cut
    # with two shaped panels over the ribs, continuous across the sternum.
    if relief>0:
        z+=relief*max(0,c)**3*(1-abs(s))**4
    elif relief<0:
        z-=relief*max(0,c)**2*(.73+1.53*s*s-1.8*s**4)
    return ((w+pad)*s,y,z+(d+pad)*c)

def shell_mesh(rows,colors,steps=32):
    layers=[]
    for k,(y,*_) in enumerate(rows):
        layer=[]
        for i in range(steps):
            a=i*2*pi/steps
            layer.append(point(shell_point(rows,y,a),colors[k],.87+.13*cos(a)))
        layers.append(layer)
    join(layers)

def welt(rows,c,y,pad,radius,tilt=0):
    pts=[shell_point(rows,y+tilt*sin(a),a,pad) for a in [k*pi/14 for k in range(29)]]
    pipe(c,pts,radius,5)

def belt(rows,y,female):
    # A shaped leather strap, with its own bevels, masks the waist pivot.
    leatherwork='55362a0' if female else '4831280'
    layers=[]
    for dy,pad,c in [(-.04,.008,wool),(-.035,.019,leatherwork),(.034,.019,leatherwork),(.04,.008,wool)]:
        layers.append([point(shell_point(rows,y+dy,k*pi/16,pad),c) for k in range(32)])
    join(layers,True,False)
    for dy in (-.028,.027):welt(rows,seam,y+dy,.019,.0028)
    # Small keeper loops spaced around the sides and back.
    for a in [-2.59,-1.35,-.84,.53,1.38,2.63]:
        pipe(wool,[shell_point(rows,y+dy,a,.024) for dy in [-.044,0,.044]],[(.017,.008)]*3,6)
        rivet(*shell_point(rows,y+.017,a,.031),.006,brass)
    z=shell_point(rows,y,0,.03)[2]
    w=.044 if female else .056
    pipe(gold,[(-w,y-.033,z),(w,y-.033,z),(w,y+.033,z),(-w,y+.033,z),(-w,y-.033,z)],.0075,6)
    rod(gold,(-w,y,z+.004),(.014,y,z+.006),.005)
    for a in [-.62,-.48,-.34]:rivet(*shell_point(rows,y,a,.02),.0055,jet)
    for a in [-.91,.92]:
        rivet(*shell_point(rows,y,a,.019),.008,brass)

def pelvis(female):
    use('root')
    if female:
        rows=[(.831,.155,.087,-.009,0),(.866,.246,.139,-.027,0),
              (.913,.289,.16,-.029,0),(.959,.291,.166,-.016,0),
              (1.026,.257,.155,-.011,0),(1.096,.208,.14,0,0),
              (1.143,.181,.132,0,0)]
        shell_mesh(rows,['392e2a0']*4+[wool,umber,wool])
        for a in [0,pi]:
            pipe(wool,[shell_point(rows,h,a,.004) for h,*_ in rows[:6]],.0035,5)
    else:
        rows=[(.807,.19,.122,0,0),(.848,.248,.162,0,0),
              (.945,.274,.185,0,0),(1.072,.25,.179,0,0),(1.14,.232,.164,0,0)]
        shell_mesh(rows,[wool,iron,mail,mail,wool])
        # Mail showing between the tassets stays short above the leg swing.
        for rear in [0,pi]:
            layers=[]
            for j in range(12):
                line=[]
                for i in range(17):
                    a=(i-8)*.066+rear
                    y=.809+j*.023+.051*abs(sin(a))+.012*cos(a*10)
                    p=shell_point(rows,max(.93,y),a,.015+.01*(1-j/11))
                    c=jet if j==0 else '41454a1'
                    line.append(point((p[0],y,p[2]),c,.73 if (i+j)%2 else 1.17))
                layers.append(line)
            for row,nxt in zip(layers,layers[1:]):
                for i in range(16):
                    face((row[i],row[i+1],nxt[i+1],nxt[i]),False)
    # Two short hip guards. Leave space on the inseam for the leg swing.
    for side in (-1,1):
        turns=[side*(.46+i*1.95/12) for i in range(13)]
        for k in range(2):
            layers=[]
            for dy,extra,col in [(0,.012,brass if female else mid),
                                 (.008,.017,seam if female else edge),
                                 (.018,.016,umber if female else wrought),
                                 (.076,.003,hide if female else mid)]:
                row=[]
                for a in turns:
                    y=(.985 if female else .938)+.059*k+dy-.048*sin(a)*side
                    row.append(point(shell_point(rows,y,a,extra+.004*k),col))
                layers.append(row)
            for v,u in zip(layers,layers[1:]):
                for j in range(len(turns)-1):
                    ids=(v[j],v[j+1],u[j+1],u[j])
                    face(ids if side>0 else ids[::-1])
            for a in [turns[1],turns[-2]]:
                y=(1.008 if female else .962)+.059*k-.048*sin(a)*side
                rivet(*shell_point(rows,y,a,.017+.004*k),.008,brass)
    if female:
        # Diagonal travel strap follows the widening hip rather than
        # projecting a pair of bulky pouches above the waist.
        for off,c,r in [(0,hide,.015),(.012,seam,.003),(-.012,seam,.003)]:
            pts=[shell_point(rows,1.019+.043*sin(a)+off,a,.026) for a in [j*pi/20 for j in range(41)]]
            pipe(c,pts,r,6)
    belt(rows,1.102 if female else 1.071,female)

def cuirass(female):
    use('chest')
    if female:
        rows=[(1.064,.193,.132,0,0),(1.115,.185,.134,0,0),
              (1.153,.18,.133,0,0),(1.217,.189,.14,0,0),
              (1.282,.213,.155,.002,0),(1.328,.23,.166,.004,-.008),
              (1.357,.239,.172,.007,-.031),(1.405,.251,.188,.011,-.049),
              (1.454,.264,.195,.013,-.046),(1.498,.271,.19,.009,-.035),
              (1.556,.27,.177,.005,-.013),(1.611,.256,.152,.003,0),
              (1.657,.19,.127,0,0),(1.68,.13,.105,0,0)]
        shell_mesh(rows,[wool,hide,hide,'54382a0','6141300',hide,umber,'73503a0',
                        '7956410','6847340','5135260',wool,wool,mail])
        # Shaped darts, back seams and narrow inset piping on worn leather.
        for s in (-1,1):
            for a in [.72,2.47]:
                pts=[shell_point(rows,y,s*(a+.077*sin((y-1.19)*13)),.004)
                     for y,*_ in rows[1:-1]]
                pipe(hide,pts,.008,5)
                pipe(seam,[(x+s*.007,y,z) for x,y,z in pts],.003,4)
            for i in range(2):
                path=[shell_point(rows,1.297+.022*i+.068*(j/10)**2,s*.116*j,.007) for j in range(11)]
                pipe([hide,seam][i],path,.007 if i==0 else .0035,5)
            for i in range(4):
                y=1.165+.044*i
                rivet(*shell_point(rows,y,s*.105,.005),.006,brass)
                rod(umber,shell_point(rows,y,s*.105,.009),shell_point(rows,y+.041,-s*.105,.009),.003)
        for y in (1.149,1.181):welt(rows,hide,y,.005,.006)
        # Burnished central fastener connects the upper leather panels.
        pipe(hide,[shell_point(rows,y,0,.004) for y,*_ in rows[5:12]],.007,5)
        for y in [1.366,1.425,1.484]:rivet(*shell_point(rows,y,0,.011),.007,brass)
        for s in (-1,1):
            # Two overlapping shoulder tabs follow the cuirass itself.
            for k in range(2):
                pts=[shell_point(rows,1.472+.061*(j/12)+.031*k,s*(.041+j*.074),.004)
                     for j in range(13)]
                pipe([hide,seam][k],pts,.005,5)
                for j in (1,6,11):
                    rivet(*list(V(pts[j])+F*.006),.006,brass)
        # Side fastening below each arm, no loose straps to clip the elbow.
        for s in (-1,1):
            for y in (1.214,1.264):
                pipe(hide,[shell_point(rows,y,s*(.84+j*.127),.005) for j in range(12)],.008,5)
                rivet(*shell_point(rows,y,s*.91,.011),.006,brass)
    else:
        rows=[(1.049,.232,.16,0,.004),(1.127,.244,.178,0,.006),
              (1.192,.243,.18,0,.008),(1.258,.261,.188,0,.013),
              (1.289,.275,.198,0,.021),(1.352,.302,.213,0,.026),
              (1.436,.327,.224,0,.027),(1.506,.337,.22,0,.025),
              (1.568,.328,.206,0,.018),(1.622,.283,.171,0,.01),
              (1.681,.173,.135,0,0)]
        shell_mesh(rows,[iron,mid,mid,mid,wrought,wrought,wrought,'8892961',wrought,mid,iron])
        # Overlapping fauld plates below the breastplate. A rising edge
        # and paired bevels catch a slim strip of light on either flank.
        for y in [1.138,1.207,1.276]:
            layers=[]
            for dy,pad,col in [(0,.003,iron),(.008,.012,edge),(.017,.013,wrought),(.079,.001,mid)]:
                ring=[]
                for j in range(32):
                    a=j*pi/16
                    ring.append(point(shell_point(rows,y+dy-.023*cos(a),a,pad),col))
                layers.append(ring)
            join(layers,True,False)
            for s in (-1,1):rivet(*shell_point(rows,y+.007,s*.752,.015),.009,brass)
        pipe(edge,[shell_point(rows,y,0,.004) for y,*_ in rows[5:8]],.005,6)
        # A scalloped rim and two rows of small rivets finish the neckline.
        def collar(a,dy,pad):
            return shell_point(rows,1.515+.063*abs(sin(a))**1.2+dy,a,pad)
        for dy,pad,c,r in [(0,.004,iron,.009),(-.006,.009,edge,.0035),(.01,.006,mail,.007)]:
            pipe(c,[collar(j*.065,dy,pad) for j in range(-15,16)],r,6)
        for i in range(-5,6):
            a=i*.143
            rivet(*collar(a,-.028,.003),.0065,brass)
            rivet(*collar(a+.061,.013,.01),.0065,mid)
        for s in (-1,1):
            # Forged edge beside the armpit, with three dull brass studs.
            pts=[shell_point(rows,1.351+.029*j,s*(1.406-.07*j),.005) for j in range(10)]
            pipe(iron,pts,.013,6)
            pipe(wrought,[V(p)+F*.009 for p in pts],.008,5)
            for j in (1,4,7):
                rivet(*shell_point(rows,1.351+.029*j,s*(1.291-.07*j),.003),.009,brass)

def gorget(female):
    use('chest')
    dye='586f785' if female else '84352e5'
    low='3848525' if female else '5e24225'
    w=.247 if female else .274
    # Neck, mail and separate shoulder wraps meet behind the clasp.
    rod('54362b0' if female else iron,(0,1.614,.01),(0,1.823,.017),.084 if female else .102)
    loft(mail,[(1.565,w,.166),(1.615,w,.146),(1.694,.137,.111),(1.727,.112,.103)],24)
    for i in range(3):
        h=1.598+.033*i
        width=w+.049-.042*i
        d=(.196 if female else .233)-.024*i
        def drape(p,a,k):
            x,y,z=p
            fall=(.045+.035*sin(a+.42*i) if female else .034)*max(0,cos(a))
            return (x,y-fall+.014*sin(2*a+i*.38),z-.005)
        loft([low,dye,dye,low],[(h,width,d),(h+.013,width+.006,d+.007),
             (h+.047,width-.009,d),(h+.055,width-.028,d-.017)],28,True,drape)
    # Radial gathers carry the weight of the hem over both shoulders.
    for s in (-1,1):
        for j in range(2):
            x=(w-.051+.034*j)*s
            pts=[(x*.91,1.606,.148),(x,1.65,.119),(x,1.677,.044),
                 (x,1.683,-.062),(x,1.657,-.129),(x*.95,1.618,-.176)]
            pipe([low,dye][j],pts,[(.028,.019)]*len(pts),7)
    for s in ([1] if female else [-1,1]):
        p=V((s*(.193 if female else .224),1.604,.158 if female else .171))
        axis=V((s*.45,.16,1)).normalized()
        rod(brass,p-axis*.019,p+axis*.012,.05,.051,16)
        rod(gold,p+axis*.012,p+axis*.016,.05,.046,16)
        rod(iron,p+axis*.016,p+axis*.019,.041,.039,16)
        for i in [-1,0,1]:
            q=p+axis*.02+V((.012*i,0,-s*.0054*i))
            rod(mark,q-Y*(.029-.008*abs(i)),q+Y*(.029-.008*abs(i)),.0035, n=5)

def traveler(female):
    pelvis(female)
    cuirass(female)
    gorget(female)

def bascinet():
    rig('head',(0,1.724,.018),'chest');use('head')
    pewter='72797d1'; tin='a8a7991'; patina='8165422'
    # Raised central comb and low rear lames make the helmet legible in the
    # steep gameplay view. Keep the highest contrast across the eye slit.
    dome=[(1.735,.134,.126,0,-.007),(1.785,.145,.149,0,-.008),
          (1.855,.154,.161,0,-.008),(1.93,.155,.163,0,-.009),
          (1.961,.151,.155,0,-.009),(1.991,.138,.144,0,-.012),
          (2.019,.115,.126,0,-.016),(2.042,.084,.096,0,-.021),
          (2.059,.048,.061,0,-.026),(2.069,.014,.021,0,-.029)]
    loft([iron,pewter,mid,mid,wrought,wrought,pewter,pewter,pewter,mid],dome,32)
    for h,w,d in [(1.748,.146,.141),(1.788,.154,.151),(1.829,.159,.159)]:
        loft([iron,pewter,mid],[(h,w,d,0,-.017),(h+.006,w+.002,d+.002,0,-.017),
                               (h+.051,w-.007,d-.01,0,-.017)],24,True,
             lambda p,a,k:(p[0],p[1]+.018*cos(a),p[2]),False)
    comb=[(0,h,z+d) for h,w,d,x,z in dome[3:]]+[(0,2.073,-.029)]
    comb+=[(0,h,z-d) for h,w,d,x,z in dome[3:][::-1]]
    pipe(mid,comb,[(.012,.009)]*len(comb),6,False)
    pipe(tin,[(x,y+.006,z+.006*(1 if z>0 else -1)) for x,y,z in comb],.0035,5)
    loft([iron,tin,mid],[(1.932,.157,.166,0,-.009),(1.94,.159,.168,0,-.009),
                        (1.947,.154,.161,0,-.009)],32,True,closed=False)

    # Every cheek panel follows the same curved meridians. Cut the flutes out
    # of the grille and recess an inner layer to give the vents real depth.
    for s in (-1,1):
        def v(a,h,inset=0):
            d=1-abs(h-1.88)*1.51
            return (s*(.161-inset)*sin(a)*(.94+.06*d),
                    h+(1-cos(a))*(1.902-h)*.51,
                    (.21*d+.021*max(0,1-a*1.6)-inset)*cos(a)+.006)
        def sheet(rows,holes=False):
            layers=[]
            for y,c,depth in rows:
                layers.append([point(v(i*pi/40,y,depth),c) for i in range(21)])
            for j,(p,q) in enumerate(zip(layers,layers[1:])):
                for i in range(20):
                    if holes and j==2 and i in (2,4,6,8,10,12):continue
                    f=[p[i],p[i+1],q[i+1],q[i]]
                    face(f if s>0 else f[::-1])
        sheet([(1.768,void,.006),(1.86,void,.006),(1.92,void,.006)])
        sheet([(1.744,iron,.01),(1.762,pewter,.002),(1.783,wrought,0),
               (1.85,wrought,0),(1.874,pewter,0),(1.881,tin,-.004),(1.885,iron,-.001)],True)
        sheet([(1.908,iron,-.003),(1.915,edge,-.008),(1.923,wrought,-.002),
               (1.947,pewter,.031),(1.954,mid,.046)])
        for i in (2,4,6,8,10,12):
            a=pi*i/40
            rod(mid,v(a,1.782),v(a,1.851),.0021,n=4)
            rod(tin,v(a+pi/40,1.782),v(a+pi/40,1.851),.0017,n=4)
        pipe(iron,[v(i*pi/40,1.758) for i in range(21)],.005,6)
        pipe(tin,[v(i*pi/40,1.763) for i in range(21)],.0026,5)
        rod(iron,(s*.154,1.899,.009),(s*.168,1.899,.009),.036,.032,16)
        rod(patina,(s*.168,1.899,.009),(s*.172,1.899,.009),.025,.021,14)
        rod(mid,(s*.172,1.899,.009),(s*.177,1.899,.009),.016,.012,12)
        for i in range(8):
            a=.262+i*pi/8
            rivet(.152*s*sin(a),1.958,.156*cos(a)-.009,.0053,patina)
        for i in range(3):
            rivet(*v(1.185,1.793+i*.024,-.003),.005,patina)
    rod(iron,(0,1.855,.224),(0,1.93,.224),.008,n=10)
    pipe(mid,[(0,1.749,.194),(0,1.78,.205),(0,1.881,.24),
              (0,1.916,.236),(0,1.942,.186),(0,1.956,.15)],
         [.007,.009,.011,.011,.008,.006],6,False)

def elena():
    skin='d09b7c0';shade='b87e650';lip='92534a0';cheek='cc90730'
    hair='5442370';lock='8975680';base='3729210';strand='6b55460'
    rig('head',(0,1.73,.024),'chest');use('head')
    # One continuous surface from chin to forehead. Each row traces the
    # bridge, nostril, orbital ridge, cheek and temple in profile.
    xs=(0,.009,.018,.026,.038,.052,.067,.083,.099,.112,.119)
    rows=[
        (1.754,.26,shade,[.124,.124,.123,.123,.122,.12,.119,.116,.11,.103,.094]),
        (1.762,.41,skin, [.151,.151,.151,.15,.148,.145,.14,.133,.122,.111,.085]),
        (1.772,.59,skin, [.158,.158,.156,.155,.152,.149,.142,.132,.12,.096,.064]),
        (1.784,.72,skin, [.154,.154,.153,.152,.151,.147,.139,.128,.111,.09,.045]),
        (1.798,.81,skin, [.159,.159,.158,.156,.151,.144,.137,.128,.115,.091,.032]),
        (1.813,.86,skin, [.163,.165,.162,.16,.153,.146,.139,.129,.114,.087,.029]),
        (1.822,.88,cheek,[.17,.172,.167,.159,.153,.148,.141,.131,.116,.092,.029]),
        (1.83,.91,skin,  [.19,.188,.176,.163,.156,.15,.145,.136,.12,.094,.029]),
        (1.837,.93,skin, [.195,.192,.175,.162,.157,.154,.148,.14,.128,.096,.029]),
        (1.851,.97,cheek,[.183,.18,.166,.158,.157,.156,.151,.144,.13,.096,.028]),
        (1.863,1.,skin,  [.176,.172,.161,.154,.152,.151,.147,.142,.125,.091,.026]),
        (1.876,1.,shade, [.17,.165,.154,.148,.144,.143,.14,.137,.122,.088,.023]),
        (1.882,1.,shade, [.17,.166,.155,.151,.149,.147,.144,.139,.125,.09,.021]),
        (1.896,.99,skin, [.171,.171,.17,.169,.167,.164,.16,.145,.122,.092,.02]),
        (1.91,.98,skin,  [.17,.17,.17,.169,.167,.163,.156,.145,.122,.091,.02]),
        (1.941,.97,skin, [.166,.166,.165,.164,.161,.156,.148,.135,.12,.093,.02]),
        (1.972,.92,skin, [.153,.153,.152,.151,.147,.142,.135,.124,.108,.082,.019]),
        (2.005,.72,skin, [.111,.111,.11,.109,.106,.103,.098,.091,.079,.065,.015])]
    rings=[]
    for y,w,c,depth in rows:
        half=[(w*x,y,z) for x,z in zip(xs,depth)]
        back=[(.119*w*cos(a*pi/14),y,depth[-1]-.139*w*sin(a*pi/14)) for a in range(1,14)]
        rings.append([point(p,c) for p in half+back+[(-x,y,z) for x,y,z in half[:0:-1]]])
    join(rings)
    for s in (-1,1):
        ball(shade,(s*.119,1.852,.019),(.018,.034,.016),8,5)
        pipe(skin,[(s*.12,1.827,.03),(s*.134,1.857,.033),(s*.128,1.88,.019),
                   (s*.119,1.863,.012)],[.004,.006,.005,.002],5)
        # Lids and brows both follow the eye socket, avoiding bulging eyes.
        upper=[(s*.024,1.874,.156),(s*.038,1.88,.156),(s*.054,1.881,.155),
               (s*.068,1.88,.151),(s*.081,1.877,.143)]
        lower=[upper[0],(s*.038,1.87,.156),(s*.054,1.869,.155),
               (s*.068,1.871,.15),upper[-1]]
        plate('c9b8a90',lower+upper[-2:0:-1],(s*.051,1.875,.157))
        ball('2c261e0',(s*.053,1.876,.156),(.01,.0068,.0038),10,5)
        rivet(s*.05,1.878,.16,.0013,ivory)
        pipe(base,upper,[.001,.002,.0028,.0025,.001],5)
        pipe('b079600',lower,[.0008,.0018,.002,.0015,.001],4)
        pipe(base,[(s*.018,1.892,.167),(s*.034,1.896,.17),(s*.065,1.902,.162),
                   (s*.083,1.899,.146),(s*.094,1.893,.131)],[.002,.005,.0045,.003,.0006],6)
        rod('7349370',(s*.009,1.825,.182),(s*.018,1.827,.175),.002,.001,6)
        pipe(lip,[(0,1.805,.166),(s*.011,1.806,.166),(s*.024,1.803,.161),
                  (s*.034,1.801,.153)],[.003,.004,.003,.001],6)
        pipe('ae63570',[(0,1.798,.165),(s*.015,1.799,.163),(s*.034,1.801,.153)],[.004,.003,.001],6)
        pipe('6338310',[(0,1.802,.168),(s*.014,1.802,.167),(s*.033,1.801,.154)],.0015,5)
        pipe(brass,[(s*.126,1.825,.026),(s*.13,1.81,.027),(s*.124,1.803,.02),
                    (s*.121,1.814,.014),(s*.122,1.826,.015)],.0024,5)
    # Swept-back locks part just off-centre and converge at the nape.
    ball(hair,(0,1.94,-.012),(.138,.106,.166),22,11)
    ball(base,(0,1.876,-.051),(.135,.108,.13),18,10)
    pipe(base,[(-.016,1.963,.145),(-.016,1.977,.138),(-.019,2.007,.107),
               (-.022,2.029,.07),(-.022,2.033,.018)],
         [.01,.013,.013,.013,.01],8)
    # At the crown, fan the hair down toward the tie. This fills the
    # part on the back of the head seen from the gameplay camera.
    for i in range(11):
        f=(i-5)/5.
        pts=[(-.021+.058*f,2.034-.01*f*f,-.043),
             (-.016+.095*f,2.016-.036*f*f,-.122+.039*f*f),
             (-.006+.109*f,1.972-.035*f*f,-.164+.045*f*f),
             (.006+.102*f,1.916-.022*f*f,-.183+.04*f*f),
             (.015+.079*f,1.859,-.181+.029*f*f),
             (.021+.041*f,1.817,-.168)]
        pipe([hair,strand,hair,base,hair][i%5],pts,[.01,.016,.019,.018,.018,.014],7)
        pipe(lock if i%4==0 else strand,[(x+.005,y+.014-max(0,j-1)*.004,z-.006-.003*j)
                                        for j,(x,y,z) in enumerate(pts)],[.001,.002,.003,.002,.002,.001],4)
    for s in (-1,1):
        for i in range(13):
            f=i/12
            a=1.35*f-.47
            part=-.029+.014*f+s*.006
            pts=[(part,2.034-.118*a*a,.017+.159*a),
                 (s*.063-.019,2.031-.086*a*a+.004*sin(14*f+s),.006+.156*a),
                 (s*.104,1.999-.104*a*a,-.024+.172*a),
                 (s*.129,1.955-.074*a*a,-.058+.143*a),
                 (s*.132,1.907-.038*a,-.086+.08*a),
                 (s*.103,1.873-.036*a,-.124+.03*a),
                 (s*.045+.013,1.829-.023*a,-.156)]
            pipe([strand,hair,base,hair,hair][i%5],pts,[.016,.021,.021,.019,.018,.018,.016],7)
            pipe(lock if i%3 else strand,[(x+s*.015*sin(j*.46),y+.018*cos(j*.46),z+.006)
                                         for j,(x,y,z) in enumerate(pts)],[.001,.002,.003,.002,.002,.002,.001],4)
        lockpath=[(-.022,1.97,.148),(s*.051,1.959+s*.009,.157),
                  (s*.097,1.941+s*.008,.134),(s*.116,1.905,.093),
                  (s*.111,1.863,.074),(s*.124,1.814,.092),(s*.109,1.772+s*.021,.099)]
        pipe(strand,lockpath,[.012,.018,.019,.014,.012,.006,.001],7)
        pipe(lock,[(x,y+.005,z+.014) for x,y,z in lockpath],[.001,.002,.002,.002,.001,.001,.0003],4)
    ball(hair,(.019,1.829,-.158),(.071,.057,.058),12,8)
    # Three strands cross twice per turn rather than spiralling like rope.
    # Keep the braid root head-bound so the parting cannot pull apart in motion.
    path=[(.022,1.844,-.166),(.057,1.793,-.214),(.087,1.72,-.238),(.119,1.628,-.286),
          (.144,1.541,-.304),(.159,1.435,-.308),(.155,1.346,-.306),(.138,1.263,-.302)]
    rig('plait',path[2],'head')
    for i in range(3):
        pts=[];width=[]
        for j in range(57):
            k=min(6,j//8)
            a=2*pi*i/3+j*pi/9
            p=V(path[k]).lerp(V(path[k+1]),j/8-k)
            r=.038-.022*j/56
            pts.append(p+V((r*sin(a),0,r*.46*sin(2*a))))
            width.append(.027-.014*j/56)
        use('head')
        pipe([strand,hair,'7763510'][i],pts[:17],width[:17],6)
        use('plait')
        pipe([strand,hair,'7763510'][i],pts[15:],width[15:],6)
    band(brass,.138,1.26,-.302,.033,.028,.031)
    for i in range(5):
        spike(hair if i%2 else strand,(.138,1.253,-.302),(.119+.02*(i-2),1.166-.015*(i%3),-.316+.024*(i%2)),.017)

def humanoid(id):
    start(id)
    dead=id=='skeleton';boss=id in ('boss','demon');armored=boss or id in ('hero','heroine')
    role='mage' if id=='pontiff' else id
    rig('root',(0,.974,0),None)
    rig('chest',(0,1.099,0))
    if id in ('hero','heroine'):traveler(id=='heroine')
    else:torso(role,armored,dead,boss)
    for s in (-1,1):
        leg(s,id,armored,dead,boss)
        hand=arm(s,role,armored,dead,boss)
        if s<0:
            if id=='boss' or dead:blade(hand,False,boss)
            if role in ('mage','npc'):pole(hand,'staff')
            if id=='smith':pole(hand,'hammer')
    if id=='hero':bascinet()
    elif id=='heroine':elena()
    elif id=='smith':artisan()
    else:head(role,dead,boss)
    if id=='pontiff':pontiff()
    if id=='daughter':oldWoman()
    if id=='demon':fiend()
    if id not in ('skeleton','smith','demon'): cape(boss,not armored)
    build()
for id in ['hero','heroine','skeleton','mage','boss','npc','demon','pontiff','daughter','smith']: humanoid(id)
for id in ['sword','daggers','staff','axe','hammer','spear','bow','tome']:
    start('wp_'+id)
    if id in ('sword','daggers'):blade(Z,id=='daggers')
    elif id=='tome':tome(Z)
    elif id=='bow':bow(Z)
    else:pole(Z,id)
    build()
def ghoul():
    start('ghoul')
    fur='40303a0'; mane='271d290'; under='7946440'
    rig('root',(0,.662,-.35),None); rig('chest',(0,.715,-.109)); rig('head',(0,.855,.473),'chest')
    use('root');ball(fur,(0,.667,-.373),(.236,.254,.342),12,7)
    pipe(mane,[(0,.711,-.513),(0,.632,-.833),(0,.418,-1.053),(0,.415,-1.297),(0,.527,-1.452)],[.084,.109,.078,.108,.004],9)
    use('chest')
    pipe(fur,[(0,.661,-.409),(0,.716,-.061),(0,.794,.27),(0,.767,.48),(0,.829,.656)],[.18,.212,.289,.215,.182],13)
    for i in range(6):
        z=.43-.158*i
        y=.968-.037*i
        spike(bone,(0,y,z),(0,y+.338-i*.018,z-.203),.082-i*.005)
        for s in (-1,1):
            spike(mane,(s*.104,y-.1,z),(s*.241,y+.152,z-.18),.112)
    use('head')
    ball(mane,(0,.806,.674),(.237,.244,.269),12)
    ball(fur,(0,.75,.859),(.157,.129,.211),12)
    ball(black,(0,.764,1.029),(.115,.072,.081))
    ball(under,(0,.592,.835),(.113,.053,.152))
    ball(black,(0,.651,.847),(.107,.052,.152))
    for s in (-1,1):
        for i in range(6):
            z=.774+.047*i
            spike(tooth,(s*.103,.691,z),(s*.106,.639-.058*(i==4),z+.008),.021)
        spike(tooth,(s*.089,.577,.966),(s*.115,.663,.994),.021)
        pipe(bone,[(s*.141,.953,.613),(s*.226,1.013,.549),(s*.268,1.072,.395),(s*.244,1.173,.253)],[.082,.059,.042,.004])
        ball(black,(s*.124,.856,.879),(.069,.044,.069))
        rod(flame,(s*.092,.848,.95),(s*.173,.884,.926),.024,.004)
        rod(ivory,(s*.053,.899,.914),(s*.219,.983,.763),.037,.019)
        for i in range(4):
            spike(fur,(s*.144,.853-i*.051,.667),(s*(.284+.022*i),.88-i*.104,.43),.097)
        side='L' if s>0 else 'R'
        for fore in (True,False):
            up=('arm' if fore else 'leg')+side; lower=('elbow' if fore else 'shin')+side
            h=(s*.178,.759,.345 if fore else -.436); k=(s*.267,.373,.266 if fore else -.241); a=(s*.269,.109,.531 if fore else -.618)
            rig(up,h,'chest' if fore else 'root');rig(lower,k,up)
            use(up)
            pipe(fur,[h,V(h)*.47+V(k)*.53,k],[.177,.139,.097],10)
            ball(mane,h,(.177,.233,.21))
            use(lower)
            pipe(fur,[k,(a[0],.244,.361 if fore else -.614),a],[.087,.07,.067])
            ball(mane,(a[0],.083,a[2]+.037),(.11,.082,.139))
            for j in (-1,0,1):spike(ivory,(a[0]+j*.06,.081,a[2]+.119),(a[0]+j*.078,.022,a[2]+.224),.029)
    build()
ghoul()
folder=os.path.abspath(os.path.join(os.path.dirname(__file__),'../public/models'))
bpy.ops.export_scene.gltf(filepath=os.path.join(folder,'actors.glb'),export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_texcoords=True,export_skins=True,export_animations=False,export_yup=True)
