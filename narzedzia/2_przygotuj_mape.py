# Składa mapa.json z plików pobranych przez 1_pobierz.py. Wymaga: pip install pyarrow shapely numpy pillow
import math,json,io,urllib.request,ssl,os,collections as C
import numpy as np,pyarrow.parquet as pq,shapely,shapely.wkb as W
from shapely.geometry import box,Point,LineString
from shapely.ops import transform,substring,unary_union
from shapely.strtree import STRtree
from PIL import Image
LON0,LAT0=22.7384,52.5836
KX=111320*math.cos(math.radians(LAT0)); KY=111250
def pr(x,y,z=None): return ((np.asarray(x)-LON0)*KX, -(np.asarray(y)-LAT0)*KY)
R=lambda t:pq.read_table(t+'.parquet').to_pylist()
G=lambda x:transform(pr,W.loads(x['geometry']))
X0,Z0,NX,NZ,CELL=-5100,-5100,271,271,40   # siatka wysokosci
B=box(X0,Z0,X0+(NX-1)*CELL,Z0+(NZ-1)*CELL)
print(B.bounds,pr(22.66,52.63),pr(22.83,52.53))
def pts(co): return [int(round(v*10)) for p in co for v in p[:2]]
def nm(x): return (x['names'] or {}).get('primary') if x['names'] else None
# --- wysokosci
z=12;n=2**z;tiles={}
ctx=ssl.create_default_context()
def tile(a,b):
    if (a,b) not in tiles:
        im=Image.open(io.BytesIO(urllib.request.urlopen(f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{a}/{b}.png',context=ctx).read())).convert('RGB')
        q=np.asarray(im).astype(float); tiles[a,b]=q[...,0]*256+q[...,1]+q[...,2]/256-32768
    return tiles[a,b]
def px(lon,lat):
    return (lon+180)/360*n*256,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n*256
H=np.zeros((NZ,NX))
def el(i,j): return tile(i//256,j//256)[j%256,i%256]
for r in range(NZ):
    for c in range(NX):
        lon=LON0+(X0+c*CELL)/KX; lat=LAT0-(Z0+r*CELL)/KY
        u,v=px(lon,lat);u-=.5;v-=.5;i,j=int(u),int(v);f,g=u-i,v-j
        H[r,c]=(el(i,j)*(1-f)+el(i+1,j)*f)*(1-g)+(el(i,j+1)*(1-f)+el(i+1,j+1)*f)*g
k=np.exp(-np.arange(-4,5)**2/(2*1.6**2));k/=k.sum()
P=np.pad(H,4,'edge');P=np.apply_along_axis(lambda a:np.convolve(a,k,'valid'),1,P);H=np.apply_along_axis(lambda a:np.convolve(a,k,'valid'),0,P)
print('wys',H.min(),H.max())
flat=np.round((H-100)*10).astype(int).ravel(); 
# --- drogi
nodes={};roads=[];deg=C.Counter()
def node(key,p):
    if key not in nodes: nodes[key]=[len(nodes),p]
    return nodes[key][0]
DIRT={'dirt','unpaved','gravel'}
for s in R('segment'):
    if s['subtype']!='road': continue
    l=G(s);c=s['class'];L=l.length
    cs=sorted([(k['at'],k['connector_id']) for k in s['connectors']])
    surf=(s['road_surface'] or [{}])[0].get('value')
    t={'secondary':0,'tertiary':1,'unclassified':2,'residential':3,'service':4,'track':5,'footway':6,'path':6,'unknown':5}[c]
    pv=1 if surf in('paved','paving_stones') or (surf is None and t in(0,1,3,4)) else 0
    if t==5: pv=1 if surf=='paved' else 0
    for (a,i),(b,j) in zip(cs,cs[1:]):
        if (b-a)*L<.5: continue
        g=substring(l,a,b,normalized=True)
        if not B.contains(g):
            g2=g.intersection(B)
            for q in (g2.geoms if hasattr(g2,'geoms') else [g2]):
                if q.geom_type!='LineString' or q.length<1: continue
                co=list(q.coords)
                ka=i if Point(co[0]).distance(Point(g.coords[0]))<.1 else ('x',round(co[0][0]),round(co[0][1]))
                kb=j if Point(co[-1]).distance(Point(g.coords[-1]))<.1 else ('x',round(co[-1][0]),round(co[-1][1]))
                roads.append([t,pv,nm(s),node(ka,co[0]),node(kb,co[-1]),q])
        else: roads.append([t,pv,nm(s),node(i,g.coords[0]),node(j,g.coords[-1]),g])
print('drogi',len(roads),'wezly',len(nodes),C.Counter((r[0],r[1]) for r in roads),sum(r[5].length for r in roads)/1000)
road_out=[[t,p,n or 0,a,b,pts(g.simplify(.15).coords)] for t,p,n,a,b,g in roads]
# --- poligony
def polys(g,minA=30):
    g=g.intersection(B) if not B.contains(g) else g
    if not g.is_valid: g=g.buffer(0)
    for q in (g.geoms if hasattr(g,'geoms') else [g]):
        if q.geom_type=='Polygon' and q.area>=minA: yield q
area=[]
def add(k,g,tol=1):
    for q in polys(g):
        q=q.simplify(tol)
        if q.is_empty or q.geom_type!='Polygon':continue
        area.append([k,[pts(r.coords[:-1]) for r in [q.exterior,*q.interiors]]])
res=[]
KU={'farmland':'f','residential':'r','farmyard':'y','religious':'g','grass':'g','orchard':'o','pitch':'p','cemetery':'c','park':'g','meadow':'m','school':'g','retail':'k','playground':'p'}
for x in R('land_use'):
    if x['class'] in KU and 'Poly' in (g:=G(x)).geom_type:
        add(KU[x['class']],g)
        if x['class']=='residential': res.append(g)
lines=[];trees=[]
for x in R('land'):
    g=G(x);c=x['class']
    if c in('forest','wood'): add('l',g)
    elif c=='wetland': add('w',g)
    elif c=='scrub': add('s',g)
    elif c=='grassland': add('m',g)
    elif c=='tree' and B.contains(g): trees.append((g.x,g.y))
    elif c=='tree_row':
        d=0
        while d<g.length:
            p=g.interpolate(d);d+=9
            if B.contains(p): trees.append((p.x,p.y))
for x in R('water'):
    g=G(x)
    if 'Poly' in g.geom_type: add('W',g,.5)
    else:
        g=g.intersection(B)
        for q in (g.geoms if hasattr(g,'geoms') else [g]):
            if q.geom_type=='LineString' and q.length>5: lines.append([{'river':50,'stream':25}.get(x['class'],15),pts(q.simplify(.7).coords)])
order='rgmfoycwskplW'
area.sort(key=lambda a:order.index(a[0]))
print('poligony',C.Counter(a[0] for a in area))
# --- budynki
from shapely import affinity
def dachy(g,ang):
    # rozklada obrys na prostokaty (moga na siebie zachodzic), kazdy dostanie wlasny dach dwuspadowy
    o=g.centroid;q=affinity.rotate(g,-ang,origin=o,use_radians=True)
    def osie(v):
        r=[]
        for t in sorted(v):
            if not r or t-r[-1]>.8: r.append(t)
        return r
    xs=osie(p[0] for p in q.exterior.coords);ys=osie(p[1] for p in q.exterior.coords);n,m=len(xs)-1,len(ys)-1
    if n<1 or m<1 or n*m>400: return []
    A=np.array([[(b:=box(xs[i],ys[j],xs[i+1],ys[j+1])).intersection(q).area/b.area>.55 for j in range(m)] for i in range(n)])
    P=np.outer(np.diff(xs),np.diff(ys));wolne=A.copy();out=[];R4=[(a,b,c,d) for a in range(n) for b in range(a+1,n+1) for c in range(m) for d in range(c+1,m+1) if A[a:b,c:d].all()] if n*m<=80 else []
    while wolne.any() and len(out)<5 and R4:
        a,b,c,d=max(R4,key=lambda r:((P*wolne)[r[0]:r[1],r[2]:r[3]].sum(),P[r[0]:r[1],r[2]:r[3]].sum()))
        if (P*wolne)[a:b,c:d].sum()<5: break
        wolne[a:b,c:d]=False;L,w=xs[b]-xs[a],ys[d]-ys[c];p=affinity.rotate(Point((xs[a]+xs[b])/2,(ys[c]+ys[d])/2),ang,origin=o,use_radians=True)
        out.append([round(p.x,1),round(p.y,1),round(max(L,w),1),round(min(L,w),1),round(ang+(0 if L>=w else math.pi/2),3)])
    return out
AD=[G(x) for x in R('address')];AT=STRtree(AD);bl=[];rat=[];fp=[]
BK={'house':'h','barn':'b','cowshed':'b','sty':'b','farm_auxiliary':'b','outbuilding':'b','shed':'b','garage':'g','industrial':'i','warehouse':'i','church':'K','chapel':'K','school':'s','retail':'s','supermarket':'s','presbytery':'h'}
for x in R('building'):
    g=G(x)
    if g.geom_type!='Polygon': g=max(g.geoms,key=lambda q:q.area)
    if not B.buffer(-20).contains(g) or g.area<8: continue
    g=shapely.Polygon(g.exterior).simplify(.25); 
    k=BK.get(x['class'] or '', '')
    if not k: k='s' if nm(x) else ('g' if g.area<32 else 'h' if g.area<260 and len(AT.query(g,predicate='dwithin',distance=4)) else 'b')
    m=g.minimum_rotated_rectangle; ratio=g.area/m.area
    c=list(m.exterior.coords);e1=math.dist(c[0],c[1]);e2=math.dist(c[1],c[2])
    if e1>=e2: L,w,(dx,dy)=e1,e2,(c[1][0]-c[0][0],c[1][1]-c[0][1])
    else: L,w,(dx,dy)=e2,e1,(c[2][0]-c[1][0],c[2][1]-c[1][1])
    ang=math.atan2(dy,dx);o=m.centroid
    rat.append(ratio);fp.append(g)
    name=nm(x) or 0
    # rozpoznanie wyznania po nazwie
    if k=='K': k='C' if name and 'Cerkiew' in name else 'K'
    fl=x['num_floors'] or 0
    bl.append([k,fl,name,[round(o.x,1),round(o.y,1),round(L,1),round(w,1),round(ang,3)], 0 if ratio>.86 and len(g.exterior.coords)<=7 or k in 'KC' else pts(shapely.geometry.polygon.orient(g,1).exterior.coords[:-1])])
    if bl[-1][4]: bl[-1].append(dachy(g,ang) or [bl[-1][3]])
print('dachy',C.Counter(len(b[5]) for b in bl if len(b)>5));print('budynki',len(bl),'prostokatne',sum(1 for b in bl if b[4]==0),C.Counter(b[0] for b in bl))
for b in bl:
    if b[2]: print(b[:4])
# --- miejscowosci i tablice
vil=[]
for d in R('division'):
    g=G(d); n=nm(d)
    if B.contains(g) and d['subtype']=='locality': vil.append([n,round(g.x),round(g.y),1 if d['class']=='village' else 0])
V=[v for v in vil if v[3]]
signs=[];U=unary_union([r.buffer(15) for r in res]).buffer(-10)
for t,p,n,a,b,g in roads:
    if t>2: continue
    I=g.intersection(U.boundary)
    for q in (I.geoms if hasattr(I,'geoms') else [I]):
        if q.geom_type!='Point' or q.is_empty: continue
        d=g.project(q);p0=g.interpolate(max(0,d-4));p1=g.interpolate(min(g.length,d+4))
        ins=U.contains(p1)
        dx,dy=p1.x-p0.x,p1.y-p0.y;h=math.hypot(dx,dy) or 1;dx/=h;dy/=h
        if not ins:dx,dy=-dx,-dy
        v=min(V,key=lambda v:math.hypot(v[1]-q.x,v[2]-q.y))
        if math.hypot(v[1]-q.x,v[2]-q.y)>1300: continue
        if any(s[0]==v[0] and math.hypot(s[1]-q.x,s[2]-q.y)<200 for s in signs): continue
        signs.append([v[0],round(q.x,1),round(q.y,1),round(dx,2),round(dy,2),t])
print('tablice',len(signs),C.Counter(s[0] for s in signs).most_common(8),'wsie',len(vil))
o={'x0':X0,'z0':Z0,'nx':NX,'nz':NZ,'cell':CELL}
L=lambda a:'[\n'+',\n'.join(json.dumps(i,ensure_ascii=False,separators=(',',':')) for i in a)+'\n]'
rows=[[int(q) for q in flat[r*NX:(r+1)*NX]] for r in range(NZ)]
nl=[None]*len(nodes)
for i,p in nodes.values(): nl[i]=[round(p[0],1),round(p[1],1)]
s='{"siatka":'+json.dumps(o)
for k,v in [('wysokosci',rows),('wezly',nl),('drogi',road_out),('obszary',area),('cieki',lines),('drzewa',[[round(a,1),round(b,1)] for a,b in trees]),('budynki',bl),('miejscowosci',vil),('tablice',signs),('adresy',[[a['street'],a['number'],round(g.x,1),round(g.y,1)] for a in R('address') if a['street'] and B.contains(g:=G(a))])]: s+=',\n"'+k+'":'+L(v)
open('mapa.json','w').write(s+'}');print(len(s)); json.loads(s+'}')
