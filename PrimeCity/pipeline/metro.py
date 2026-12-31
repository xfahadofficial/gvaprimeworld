"""Build offline neighbourhood extracts from OpenStreetMap. Run from PrimeCity.
Data © OpenStreetMap contributors https://www.openstreetmap.org/copyright .
Requires Shapely 2.1 or later. Raw XML stays in analysis, never shipped.
"""
import sys, json, math, re, pathlib, time, subprocess, xml.etree.ElementTree as ET
from pathlib import Path
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, 'tools/mapbuild')
from shapely import Polygon, LineString, box, union_all, get_parts, orient_polygons
from shapely.ops import polygonize

sites = {'dubai': (55.27437,25.1972),'paris':(2.29448,48.85833),'tokyo':(139.70056,35.65950)}
cache = Path('analysis/world-osm')
cache.mkdir(exist_ok=True)
half = 800

def fetch(name, center, a=-810,b=-810,c=810,d=810):
    lon,lat=center
    zx,zy=111320*math.cos(math.radians(lat)),111100
    query=','.join(f'{v:.7f}' for v in (lon+a/zx,lat+b/zy,lon+c/zx,lat+d/zy))
    loc=cache/f'{name}-{a}-{b}-{c}-{d}.osm'
    if not loc.exists():
        url='https://api.openstreetmap.org/api/0.6/map?bbox='+query
        print('OSM',name,query,flush=True)
        tmp=loc.with_suffix('.download')
        subprocess.run(['curl.exe','-sSL','--compressed','--max-time','55','--retry','1','-A','GVAWorld-OfflineMapBuilder/1.0',url,'-o',str(tmp)],check=True)
        with tmp.open('rb') as f: head=f.read(500)
        if b'<osm ' in head:
            tmp.replace(loc)
        elif (b'too many nodes' in head.lower() or b'maximum' in head.lower()) and c-a>300:
            print('subdividing',name,flush=True)
            x,y=(a+c)//2,(b+d)//2
            return sum([fetch(name,center,*bounds) for bounds in [(a,b,x,y),(x,b,c,y),(a,y,x,d),(x,y,c,d)]],[])
        else: raise ValueError(head)
    return [loc]

if '--fetch' in sys.argv:
    for name,center in sites.items():
        try:
            out=fetch(name,center)
            (cache/f'{name}.txt').write_text('\n'.join(map(str,out)))
            print(name,sum(p.stat().st_size for p in out),flush=True)
        except Exception as err: print(name,err)
    sys.exit()

from shapely import Point, prepare
REGION=box(-half,-half,half,half)
widths={'motorway':13,'trunk':12,'primary':11,'secondary':10,'tertiary':8,
        'unclassified':7,'residential':7,'living_street':6,'service':5.5}
radius={'paris':65,'dubai':48,'tokyo':0}

def number(val, fallback=0):
    match=re.match(r'[0-9]+(?:\.[0-9]+)?',str(val or ''))
    return float(match[0]) if match else fallback

def polygons(area):
    return [p for p in get_parts(area) if p.geom_type=='Polygon' and not p.is_empty]

def coords(g):
    return [[round(x,2),round(z,2)] for x,z in g.coords]

def ring(p):
    return coords(orient_polygons(p).exterior)[:-1]

def read(name,center):
    points,ways,relations={},{},{}
    lon,lat=center
    sx=111320*math.cos(math.radians(lat))
    for path in (cache/f'{name}.txt').read_text().splitlines():
        for _,el in ET.iterparse(path):
            if el.tag not in ('node','way','relation'):continue
            k=int(el.get('id'))
            if el.tag=='node':
                points[k]=((float(el.get('lon'))-lon)*sx,(lat-float(el.get('lat')))*111100)
            else:
                tags={e.get('k'):e.get('v') for e in el.findall('tag')}
                if el.tag=='way':
                    ways[k]=(tags,[int(v.get('ref')) for v in el.findall('nd')])
                elif tags.get('water')=='river':
                    relations[k]=[int(v.get('ref')) for v in el.findall('member') if v.get('role')=='outer']
            el.clear()
    return {k:(t,[points[n] for n in seq if n in points]) for k,(t,seq) in ways.items()},relations

def bake(name, center):
    ways,relations=read(name,center)
    roads,raw,water,rivers,parks=[],[],[],[],[]
    for k,(tag,xy) in ways.items():
        if len(xy)<2:continue
        if len(xy)>3 and xy[0]==xy[-1] and (tag.get('leisure') in ('park','garden') or tag.get('landuse') in ('grass','forest') or tag.get('natural')=='wood'):
            parks.append(Polygon(xy).buffer(0).intersection(REGION))
        hw=tag.get('highway','').replace('_link','')
        label=tag.get('name:en') or tag.get('name') or tag.get('ref')
        if hw in widths and tag.get('tunnel')!='yes' and tag.get('area')!='yes' and not tag.get('indoor'):
            if hw=='service' and tag.get('service') not in ('alley',None):continue
            if tag.get('access') in ('private','no'):continue
            width=min(20,max(widths[hw],3.25*number(tag.get('lanes')),number(tag.get('width'))))
            for g in get_parts(LineString(xy).intersection(REGION)):
                if g.geom_type=='LineString' and g.length>1.8:
                    roads.append([label or hw.title(),round(width,1),g.simplify(.5)])
        elif tag.get('waterway')=='river' and not tag.get('tunnel'):
            rivers.append(LineString(xy))
        elif len(xy)>3 and xy[0]==xy[-1]:
            if tag.get('building') and tag.get('building') not in ['no','roof','carport','shed','garage','construction']:
                if number(tag.get('min_height'))>3:continue
                p=Polygon(xy).buffer(0).intersection(REGION)
                if p.area<45:continue
                floors=number(tag.get('building:levels'))
                h=number(tag.get('height')) or 3.3*floors
                if not h:
                    h={'dubai':22,'paris':12,'tokyo':8}[name]+(k%7)*2.9
                raw.append((min(360,max(3,h)),p))
            elif tag.get('natural')=='water' or tag.get('water'):
                water.append(Polygon(xy).buffer(0).intersection(REGION))

    # The Seine shoreline arrives as split open ways. Close at our district
    # limits and keep the polygon traversed by the river centre line.
    if name=='paris':
        river=union_all(rivers)
        shore=[LineString(ways[k][1]).intersection(REGION) for members in relations.values() for k in members if k in ways and len(ways[k][1])>1]
        candidates=list(polygonize(union_all([REGION.boundary]+shore)))
        channel=[p for p in candidates if p.area<400000 and p.intersection(river).length>5]
        water.extend(channel or [river.buffer(62).intersection(REGION)])
    # Connect the south gate to a nearby arterial, extending a short distance
    # along its centreline to avoid leaving a gap in the collision clearance.
    gate=Point(0,half)
    candidates=[]
    for label,w,g in roads:
        if w<7:continue
        spot=g.interpolate(g.project(gate))
        if spot.y<half-38 and abs(spot.x)<340:
            candidates.append((spot.distance(gate)-w*3,label,spot))
    _,entry,spot=min(candidates,key=lambda x:x[0])
    roads.append(['Airport Link',18,LineString([(0,800),(0,776),spot.coords[0]])])
    roads=[[label,w,LineString(coords(g))] for label,w,g in roads]
    buffers=[g.buffer(w/2+1.8,quad_segs=2) for _,w,g in roads]
    reserved=Point(0,0).buffer(radius[name])
    surface=union_all(buffers+[reserved])
    prepare(surface)
    buildings=[]
    for h,p in raw:
        for footprint in polygons(p.simplify(.95)):
            body=Polygon(footprint.exterior).buffer(0)
            if body.intersects(surface):body=body.difference(surface)
            for b in polygons(body):
                if b.area<45 or b.area/b.length<1.1:continue
                b=Polygon(b.exterior).simplify(.72)
                if b.intersects(reserved) or not b.is_valid:continue
                poly=ring(b)
                if Polygon(poly).is_valid:
                    buildings.append([round(h,1),poly])
    pools=[ring(p.simplify(.9)) for p in polygons(union_all(water).difference(surface)) if p.area>130]
    # Prefer a long, straight named road with a clear forward view.
    choices=[]
    for label,w,g in roads:
        if g.length<14 or w<7:continue
        mid=g.interpolate(.5,normalized=True)
        ahead=g.interpolate(g.length/2+6)
        score=mid.distance(Point(0,0))+max(0,105-g.length)*1.5-w*6
        if label in ['Residential','Service','Unclassified']:score+=100
        choices.append((score,label,mid,ahead,w))
    choices.sort(key=lambda v:v[0])
    _,label,p,q,w=choices[0]
    yaw=math.atan2(p.x-q.x,p.y-q.y)
    spawn=[round(p.x,2),round(p.y,2),round(yaw,5)]
    from shapely import constrained_delaunay_triangles
    def triangles(g):
        return [v for p in get_parts(constrained_delaunay_triangles(g)) if p.area>0.001 for v in coords(orient_polygons(p,exterior_cw=True).exterior)[:-1]]
    dry=REGION.difference(union_all([Polygon(p).buffer(0) for p in pools]))
    green=union_all(parks).simplify(1.4).intersection(dry).difference(surface)
    data=dict(land=triangles(dry),park=triangles(green),roads=[[label,w,coords(path)] for label,w,path in roads],buildings=buildings,water=pools,center=center,
              spawn=spawn,street=label,source='© OpenStreetMap contributors https://www.openstreetmap.org/copyright',license='ODbL 1.0')
    file=Path('terrain')/(name+'.json')
    file.write_text(json.dumps(data,separators=(',',':')),encoding='utf-8')
    print(name,file.stat().st_size,len(roads),'roads',len(buildings),'buildings',sum(len(p) for h,p in buildings),'points',len(pools),'water',round(sum(Polygon(p).area for p in pools)),spawn,'nearest roads',list(dict.fromkeys(s[1] for s in choices))[:6],'gate',entry,spot,flush=True)

for name,center in sites.items():
    bake(name,center)
