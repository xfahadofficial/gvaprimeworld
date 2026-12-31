"""Rebuild the local South Beach survey extracts from City of Miami Beach GIS."""
import json,urllib.parse,urllib.request,time,pathlib
out = pathlib.Path("analysis/miami")
out.mkdir(parents=True,exist_ok=True)
base = 'https://gis.miamibeachfl.gov/public/rest/services/gc/gc_'
for name,layer,fields in [('streets','StreetMaintenance/MapServer/0','OBJECTID,SNAME,CLASS,LANES,ST_WIDTH,ONEWAY'),('hood','Cadastral/MapServer/12','OBJECTID,NAME'),('buildings','Buildings/MapServer/0','OBJECTID,FLOORS')]:
 rows=[]
 for i in range(8):
  args=dict(where='1=1',geometry='-80.147,25.765,-80.123,25.802',geometryType='esriGeometryEnvelope',inSR=4326,outSR=4326,geometryPrecision=6,outFields=fields,orderByFields='OBJECTID',resultRecordCount=950,resultOffset=i*950,f='json')
  url=base+layer+'/query?'+urllib.parse.urlencode(args)
  for attempt in range(3):
   try:
    page=json.load(urllib.request.urlopen(url,timeout=30))
    break
   except Exception as e:
    print(e,flush=True);time.sleep(1)
  else:raise RuntimeError(url)
  if 'features' not in page:print(page);break
  rows+=page['features']
  print(name,len(rows),page.get('exceededTransferLimit'),flush=True)
  if not page.get("exceededTransferLimit"):break
 if rows:(out/(name+'.json')).write_text(json.dumps(rows,separators=(',',':'))) 
