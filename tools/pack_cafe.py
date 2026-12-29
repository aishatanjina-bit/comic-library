"""Pack the baked café for the web: python3 tools/pack_cafe.py -> public/cafe/cafe.bin
Order of work: cafe_textures.py, then cafe_build.ts (esbuild + node), export.ts, bake.c with the café, pack_light.py, this."""
import json, struct, numpy as np
h=np.fromfile('/tmp/cafe.bin',np.int32,4); nv,nt,nl=h[:3]; o=16+nl*16; v=np.fromfile('/tmp/cafe.bin',np.float32,nv*11,offset=o).reshape(-1,11); o+=nv*44; t=np.fromfile('/tmp/cafe.bin',np.int32,nt*3,offset=o); L=np.fromfile('/tmp/cafe_light.bin',np.float32).reshape(-1,6); meta=json.load(open('/tmp/cafe.json'))
M=20.; E=np.sqrt(np.clip(L[:,:3]/M,0,1)); lo=v[:,:3].min(0); hi=v[:,:3].max(0); print('light mean',L[:,:3].mean(0),'p99',np.percentile(L[:,:3],99,axis=0)); print('uv range',v[:,6:8].min(0),v[:,6:8].max(0))
out=[]; at=0; parts=[]
def put(a):
    global at
    b=a.tobytes(); p=(-at)%4; out.append(b'\0'*p); at+=p; s=at; out.append(b); at+=len(b); return s
for m in meta:
    a,b=m['vstart'],m['vstart']+m['vcount']; q=v[a:b]; ix=t[m['start']:m['start']+m['count']]-a; big=m['vcount']>65535; keep=m['mat'] in('print','street')
    uv=q[:,6:8]; us=32767. if keep else 1000.; r={'mat':m['mat'],'n':m['vcount'],'i':m['count'],'big':big,'us':us}
    # vertices in the order they are drawn, which also packs better
    seen=np.full(len(q),-1); u,first=np.unique(ix,return_index=True); order=u[np.argsort(first)]; seen[order]=np.arange(len(order)); q=q[order]; uv=uv[order]; l=E[a:b][order]; d=L[a:b,3:][order]; ix=seen[ix]; r['n']=len(q)
    def planes(x): # each number next to the same number of the corner before it: that squeezes well
        x=x.astype(np.int32); w=np.diff(x,axis=0,prepend=0); return w
    def enc(x,bits): w=planes(x); return put((w.T&(2**bits-1)).astype(np.uint16 if bits==16 else np.uint8)) if bits==8 else put(np.concatenate([(w.T&255).astype(np.uint8).ravel(),(w.T>>8&255).astype(np.uint8).ravel()]))
    r['p']=enc(np.round((q[:,:3]-lo)/(hi-lo)*65535),16); r['t']=enc(np.round(np.clip(uv*us,-32767,32767)),16); r['s']=enc(np.round(q[:,3:6]*127),8); r['e']=enc(np.round(l*255),8); r['d']=enc(np.round(np.clip(d,-1,1)*63),8); r['c']=enc(np.round(np.sqrt(np.clip(q[:,8:11]/2.5,0,1))*255),8); w=np.diff(ix.astype(np.int64),prepend=0); w=np.where(w>=0,w*2,-w*2-1); r['x']=put(np.concatenate([(w>>(8*b)&255).astype(np.uint8) for b in range(3)])); parts.append(r)
hd=json.dumps({'lo':lo.tolist(),'hi':hi.tolist(),'m':M,'parts':parts},separators=(',',':')).encode(); hd+=b' '*((-len(hd))%4); import gzip; open('public/cafe/cafe.bin','wb').write(gzip.compress(struct.pack('<I',len(hd))+hd+b''.join(out),9,mtime=0)); import os; print('MB',os.path.getsize('public/cafe/cafe.bin')/1e6)
