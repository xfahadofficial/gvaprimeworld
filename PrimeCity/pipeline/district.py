"""Bake city GIS layers into local X/Z metres. Run from PrimeCity after beach.py."""
import json, sys, math, pathlib
sys.path.insert(0,'tools/mapbuild')
from shapely import Polygon, LineString, box, union_all, get_parts, constrained_delaunay_triangles, orient_polygons
from shapely.ops import transform

def xy(x,y): return (round(800+(x+80.1478)*100260,2),round(-216-(y-25.77229)*110780,2))
def rows(k):return json.load(open('analysis/miami/'+k+'.json'))
def poly(points):return Polygon([xy(*p) for p in points]).buffer(0)
def coords(path):return [[round(x,2),round(z,2)] for x,z in path.coords]
def triangles(area):
 out=[]
 for t in get_parts(constrained_delaunay_triangles(area)):
  out.extend(coords(orient_polygons(t,exterior_cw=True).exterior)[:3])
 return out
region=box(800,-3440,3300,820)
areas=[poly(r["geometry"]["rings"][0]) for r in rows('hood') if r['attributes']['OBJECTID'] in (1,3,4,5,6,8)]
land=union_all(areas).intersection(region).buffer(7).buffer(-6).simplify(3)
roads=[]
for r in rows('streets'):
 a=r['attributes']
 name=a['SNAME'] or 'Access'
 if 'FERRY' in name or 'VENETIAN' in name or 'DADE BLVD' in name and 'CSWY' in name:continue
 for path in r['geometry']['paths']:
  g=LineString([xy(*p) for p in path]).intersection(region)
  for line in get_parts(g):
   if line.length<2 or line.distance(land)>20 and name!='MACARTHUR CSWY':continue
   w=min(17,max(6.8,(a['ST_WIDTH'] or 22)*.305,(a['LANES'] or 2)*3.46))
   roads.append([name,round(w,1),coords(line.simplify(.38))])
surface=union_all([LineString(line).buffer(w/2+3,quad_segs=2) for name,w,line in roads])
land=union_all([land,surface,box(797,-228,855,-204)]).buffer(5).buffer(-4).simplify(1.75)
land=union_all([Polygon(g.exterior) for g in get_parts(land) if g.area>50])
structures=[]
for r in rows('buildings'):
 for b in get_parts(poly(r['geometry']['rings'][0]).simplify(.85)):
  if b.area<32 or not land.covers(b):continue
  if b.intersects(surface):
   b=b.difference(surface)
   b=max(get_parts(b),key=lambda p:p.area)
   if b.area<32 or b.geom_type!='Polygon':continue
  b=orient_polygons(Polygon(b.exterior).simplify(.65))
  if b.is_empty or b.area<32:continue
  structures.append([min(45,max(1,r['attributes']['FLOORS'] or 2)),coords(b.exterior)[:-1]])
data=dict(roads=roads,buildings=structures,land=triangles(land),coast=[coords(p.exterior) for p in get_parts(land)])
print(len(roads),'roads',len(structures),'buildings',len(data['land'])//3,'land triangles',land.area/1e6,'sq km')
for name in ['OCEAN DR','COLLINS AVE','MACARTHUR CSWY','WASHINGTON AVE','LINCOLN RD']:
 print(name,[r for r in roads if r[0]==name][:2])
pathlib.Path('terrain/south-beach.json').write_text(json.dumps(data,separators=(',',':')))

