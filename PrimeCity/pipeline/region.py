"""Build 400m streamed regions. Input OSM PBF from BBBike or OSM France.
Map data © OpenStreetMap contributors, ODbL 1.0. See docs/PRIME-WORLD.md.
"""
import sys,math,json,gzip,time
from pathlib import Path
from collections import defaultdict
sys.path.insert(0,'tools/osm')
import osmium as osm
sys.stdout.reconfigure(encoding="utf-8")

# Projected bounds relative to the existing landmark survey. East and south positive.
cities={
 'Tokyo':(139.70056,35.65950,[-7200,-13600,22000,10800], [('Shinjuku',139.7005,35.6906),('Ginza',139.765,35.671),('Asakusa',139.797,35.712),('Akihabara',139.773,35.699),('Ikebukuro',139.711,35.729)]),
 'Paris':(2.29448,48.85833,[-8800,-8000,14400,8000],[('Montmartre',2.342,48.886),('Le Marais',2.36,48.858),('Bastille',2.369,48.853),('La Défense',2.24,48.89),('Champs-Élysées',2.306,48.87)]),
 'Dubai':(55.27437,25.1972,[-25600,-18400,17600,22400],[('Dubai Marina',55.14,25.08),('Deira',55.325,25.268),('Jumeirah',55.229,25.196),('Al Barsha',55.202,25.114),('Business Bay',55.265,25.182)])
}
name=sys.argv[1]
lon,lat,bounds,places=cities[name]
west,north,east,south=bounds
base=Path('terrain/regions')/name.lower()
base.mkdir(exist_ok=True,parents=True)
sx=111320*math.cos(math.radians(lat))
def project(u,v):return (round((u-lon)*sx,1),round((lat-v)*111100,1))
targets={k:project(u,v) for k,u,v in places}
best={}
widths=dict(motorway=14,trunk=13,primary=11,secondary=10,tertiary=8,residential=7,unclassified=7,living_street=6,service=5)
tiles=defaultdict(bytearray)
counts=[0,0]
def dump(v):return json.dumps(v,separators=(',',':'),ensure_ascii=False).encode()
def add(x,z,item):
    if west<=x<east and north<=z<south and max(abs(x),abs(z))>=800:
        k=(math.floor(x/400),math.floor(z/400))
        tiles[k].extend(dump(item)+b',')
        counts[int(item[0]<0)]+=1
overview=[]
start=time.time()
source=Path('analysis/world-osm')/(name+'.osm.pbf')
if len(sys.argv)>2:source=Path(sys.argv[2])
print(source,flush=True)
ways=osm.FileProcessor(str(source)).with_locations('sparse_mem_array').with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.KeyFilter('building','highway','natural','leisure','landuse'))
for way in ways:
    tags=way.tags
    typ=tags.get('highway','').split('_link')[0]
    width=widths.get(typ)
    building=tags.get('building')
    park=tags.get('leisure') in ('park','garden') or tags.get('landuse') in ('grass','forest')
    water=tags.get('natural')=='water'
    if not width and not building and not park and not water:continue
    nodes=way.nodes
    if len(nodes)<2 or not nodes[0].location.valid():continue
    x,z=project(nodes[0].lon,nodes[0].lat)
    if not (west-1000<x<east+1000 and north-1000<z<south+1000):continue
    pts=[project(p.lon,p.lat) for p in nodes if p.location.valid()]
    if width:
        label=tags.get('name:en') or tags.get('name') or typ.title()
        if width>=11:
            overview.append([round(v) for p in pts[::3]+[pts[-1]] for v in p])
        for (a,b),(c,d) in zip(pts,pts[1:]):
            l=math.hypot(a-c,b-d)
            if l<.5:continue
            n=math.ceil(l/150)
            for i in range(n):
                u,v=round(a+(c-a)*i/n,1),round(b+(d-b)*i/n,1)
                r,s=round(a+(c-a)*(i+1)/n,1),round(b+(d-b)*(i+1)/n,1)
                x,z=(u+r)/2,(v+s)/2
                add(x,z,[width,label,u,v,r,s])
            if width>=8 and l>16 and west<x<east and north<z<south and max(abs(x),abs(z))>875:
                for k,(px,pz) in targets.items():
                    dist=(px-x)**2+(pz-z)**2
                    if k not in best or dist<best[k][0]:best[k]=[dist,x,z,math.atan2(a-c,b-d),label]
    elif len(pts)>=4 and pts[0]==pts[-1]:
        pts.pop()
        if len(pts)>300:continue
        area=sum(a*d-b*c for (a,b),(c,d) in zip(pts,pts[1:]+pts[:1]))
        if abs(area)<18:continue
        if area<0:pts.reverse()
        if building:
            if any(abs(a)<12 and b>=800 for a,b in pts) or (min(p[0] for p in pts)<0<max(p[0] for p in pts) and z>800):continue
            try:h=float(tags.get('height','0').split(' ')[0]) or float(tags.get('building:levels','0'))*3.3
            except ValueError:h=0
            if h<=0:h={'Paris':14,'Tokyo':6,'Dubai':7}[name]+(way.id%5)*3.1
            value=-round(min(500,max(3,h)),1)
        else:value=0 if park else -1
        add(x,z,[value,pts])
print('Parsed',counts,len(tiles),time.time()-start,flush=True)
index={}
for (i,j),rows in tiles.items():
    key=f'{i}_{j}'
    (base/(key+'.gz')).write_bytes(gzip.compress(b'['+rows[:-1]+b']',compresslevel=1))
    index[key]=len(rows)
(base/'index.json').write_bytes(dump(dict(bounds=bounds,places=best,tiles=index,counts=counts)))
(base/'roads.gz').write_bytes(gzip.compress(dump(overview),compresslevel=1))
print('OK',name,best,time.time()-start,flush=True)
