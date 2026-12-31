# python -I tools/site/load.py <folder>: loads the free models that build.py takes, each into its place (all CC0)
import json,sys,urllib.request,os,concurrent.futures as cf
R=sys.argv[1]; H={'User-Agent':'asset-download'}
get=lambda u: urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=60).read()
def save(p,b): os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'wb').write(b); return len(b)
def mint(slug):
    d=json.loads(get('https://mint.gg/free-3d-models/search.json?q='+slug.replace('-','+'))); m=[x for x in d['models'] if x['pageUrl'].endswith('/'+slug)]
    if not m: return slug,'NOT FOUND',[x['name'] for x in d['models']][:6]
    m=m[0]; b=get(m['glbUrl']); assert b[:4]==b'glTF'; save(f'{R}/mint/{slug}.glb',b); return slug,d['license']['name'],m['triangles'],m['dimensionsMeters'],len(b)
def poly(id):
    f=json.loads(get(f'https://api.polyhaven.com/files/{id}'))['gltf']['1k']['gltf']; n=save(f'{R}/poly/{id}/{id}.gltf',get(f['url']))
    for k,v in f['include'].items():
        assert '..' not in k and not k.startswith('/'); n+=save(f'{R}/poly/{id}/{k}',get(v['url']))
    return id,'CC0 (Poly Haven)',n
M='mini-excavator portable-cement-mixer steel-wheelbarrow plate-compactor portable-light-tower jackhammer steel-rebar-bundle lumber-stack stack-of-bricks gravel-pile wooden-cable-spool orange-traffic-cone construction-skip-bin'.split()
P='concrete_road_barrier_02 portable_generator metal_toolbox cement_bag portable_welding_cart'.split()
def safe(f,x):
    try: return f(x)
    except Exception as e: return x,'ERROR',repr(e)[:200]
with cf.ThreadPoolExecutor(6) as ex:
    for r in list(ex.map(lambda x:safe(mint,x),M))+list(ex.map(lambda x:safe(poly,x),P)): print(*r)
