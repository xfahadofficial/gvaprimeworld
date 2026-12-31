"""Build ocean polygons from directional OSM coastline ways."""
import sys,json
sys.path[:0]=['tools/osm','tools/mapbuild']
import osmium as osm, math
from pathlib import Path
from shapely import box,LineString,union_all,get_parts,polygonize,orient_polygons,constrained_delaunay_triangles
for city,file,lon,lat,bounds in [('Dubai','UAE',55.27437,25.1972,[-25600,-18400,17600,22400]),('Tokyo','Tokyo',139.70056,35.6595,[-7200,-13600,22000,10800])]:
 region=box(*bounds)
 sx=111320*math.cos(math.radians(lat))
 lines=[]
 for way in osm.FileProcessor('analysis/world-osm/'+file+'.osm.pbf').with_locations('sparse_mem_array').with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.TagFilter(('natural','coastline'))):
    pts=[((p.lon-lon)*sx,(lat-p.lat)*111100) for p in way.nodes if p.location.valid()]
    if len(pts)>1:
        line=LineString(pts).intersection(region)
        if not line.is_empty:lines.extend(g for g in get_parts(line) if g.geom_type=='LineString')
 # Land lies to the left in lon/lat, so on the negative side in world XZ.
 faces=get_parts(polygonize([union_all([*lines,region.boundary])]))
 from shapely import STRtree
 tree=STRtree(lines)
 sea=[]
 for face in faces:
    if face.area<100:continue
    p=face.representative_point()
    line=lines[tree.nearest(p)]
    u=line.project(p)
    a=line.interpolate(max(0,u-.1));b=line.interpolate(u+.1)
    if (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)>0:sea.append(face)
 ocean=union_all(sea).simplify(4)
 print(city,len(lines),len(faces),ocean.area/1e6,region.area/1e6,flush=True)
 land=region.difference(ocean).difference(box(-800,-800,800,800))
 def points(p):return [[round(a,2),round(b,2)] for a,b in list(p.coords)[:-1]]
 data={'land':[v for t in get_parts(constrained_delaunay_triangles(land)) for v in points(orient_polygons(t,exterior_cw=True).exterior)],'water':[points(r) for poly in get_parts(ocean) for r in [poly.exterior,*poly.interiors]]}
 Path('terrain/regions/'+city.lower()+'/coast.json').write_text(json.dumps(data,separators=(',',':')))
