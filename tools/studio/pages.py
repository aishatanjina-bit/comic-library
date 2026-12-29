# Every panel again, staged like a film: lit from behind, speakers in three-quarter view, listeners from over the shoulder.
import json,sys,os,math,base64,time,zlib
import numpy as np,cv2
from playwright.sync_api import sync_playwright
import panels as Q
from finish import finish
from covers import STYLE,ONE,C,dec
OUT='/home/claude/comic-pages2'; os.makedirs(OUT,exist_ok=True)
lay=json.load(open('/tmp/layout.json')); [Q.HALF.__setitem__(i,h) for i,h in enumerate(lay)]
def style(b): c=C[b]; return 'manga' if c.get('fmt')=='Manga' else ONE.get(b) or STYLE[c['dept']]
def droid(b,i,P):
    t=b['beats'][i]; r=np.random.RandomState(zlib.crc32((b['id']+'d'+str(i)).encode()))
    for k,a in enumerate(P['actors']):
        if a.get('thing')!='robot': continue
        talk=t.get('who')==a['name'] and bool(t['line']); C_=Q.CLIPS['talk' if talk else 'idle']; C_=[c for c in C_ if c[0]=='m']
        P['actors'][k]=dict(name=a['name'],avatar='Male_Adult_13',tint=None,grey=False,ghost=False,droid={'rust-radio':'#8a5636','clockwork-sky':'#a5793c'}.get(b['id'],'#8b9299'),x=a['x'],scale=1.02,lift=a['lift'] if a['lift']>.05 else 0,clip=C_[r.randint(len(C_))],u=.3+.4*r.rand(),talk=talk,turn=0,back=.03)
def stage(b,i):
    P,G=Q.spec(b,i); droid(b,i,P); r=np.random.RandomState(zlib.crc32((b['id']+'p'+str(i)).encode())); ppl=[a for a in P['actors'] if 'avatar' in a]; n=G['tm']=='night'; xs=[a['x'] for a in P['actors']]
    for a in ppl:
        o=[x for x in xs if x!=a['x']]; to=float(np.sign(np.mean(o)-a['x'])) if o else (1 if r.rand()<.5 else -1)
        if a['talk']: a['turn']=to*(.62+r.rand()*.25)
        elif o: a['turn']=to*(math.pi-(.75+r.rand()*.35)) if i%4!=2 else to*1.15
        else: a['turn']=math.pi+to*.3 if i%3!=1 else to*1.2
        if not a['talk'] and a['clip'].split('_')[1]!='cheer' and not o: a['clip']=a['clip'][0]+'_idle_neutral_01'
    P['key']['i']*=.62; P['env']*=.8; P['rim']['i']*=1.25; return P,G
def comp(bg,fg,al,G,close,out,seed):
    H,W=al.shape; n=G['tm']=='night'; inn=G['kind'] in('room','library','palace','train','cave','market','station'); f=np.array([.3,.59,.11],np.float32)
    b=cv2.bilateralFilter(bg,9,.10,6); b=Q.kuwahara(b,5)*.7+b*.3
    if close: b=cv2.GaussianBlur(b,(0,0),5.5)
    l=b@f
    if n and not inn: b=(b*.6+l[...,None]*.4)*np.array([.68,.84,1.12],np.float32)*(.72 if G['own'] else .5)
    if G['tm']=='storm': b=(b*.5+l[...,None]*.5)*np.array([.84,.92,1.],np.float32)*.86
    g=np.clip(fg,0,1); hp=float(np.percentile((fg@f)[al>.9],90)) if (al>.9).sum()>500 else .5; g=g*min(1.7,max(.75,(.5 if n else .62)/max(hp,.12))); g=g*.82+Q.kuwahara(g,2)*.18
    wrap=cv2.GaussianBlur(b,(0,0),13)*(cv2.GaussianBlur(1-al,(0,0),7)*al)[...,None]; o=g+b*(1-al[...,None])+wrap*.5; yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    for q in out:
        if q.get('moon'): d=np.hypot(xx-q['x']*W,yy-q['y']*H)/(q['s']*W); o=o+(np.exp(-np.clip(d-.48,0,9)*3)*(d>.48)*.18)[...,None]*np.array([.86,.92,1.],np.float32)
        if q.get('star'): d=np.hypot(xx-q['x']*W,yy-q['y']*H)/(q['s']*W); o=o+(np.exp(-(d/.05)**2)*1.1+np.exp(-d*7)*.5)[...,None]*np.array([1.,.9,.66],np.float32)
    u,v=np.mgrid[-1:1:H*1j,-1:1:W*1j]; return np.clip(o*(1-.42*np.clip(u*u*.6+v*v*.7-.32,0,1))[...,None],0,1)
if __name__=='__main__':
    want=sys.argv[1]; beats=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else range(12)
    with sync_playwright() as p:
        br=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        def page():
            g=br.new_page(); g.on('pageerror',lambda e:print('ERR',str(e)[:300])); g.goto('http://127.0.0.1:5181/'); g.wait_for_function("document.title=='ok'",timeout=60000); return g
        g=page(); done=0
        for j,b in enumerate(Q.B):
            part=want.startswith('part')
            if part:
                a,m=want[4:].split('/')
                if j%int(m)!=int(a): continue
            elif b['id'] not in want.split(','): continue
            mf=f'{OUT}/meta-{b["id"]}.json'; meta=json.load(open(mf)) if os.path.exists(mf) else {}
            for i in beats:
                o_=f'{OUT}/{b["id"]}-{i}.png'
                if part and str(i) in meta and os.path.exists(o_): continue
                t0=time.time(); P,G=stage(b,i)
                try: R=g.evaluate('p=>shoot(p)',P)
                except Exception as e: print('FAIL',b['id'],i,str(e)[:200]); g.close(); g=page(); continue
                bg=dec(R['bg'])[...,2::-1]; fg=dec(R['fg']); al=fg[...,3]; fg=fg[...,2::-1]*al[...,None]; o=comp(bg.copy(),fg,al,G,P['close'],R['out'],i); s=style(b['id']); n=G['tm']=='night'
                if s=='manga': o=cv2.resize(o,(884,G['h']),interpolation=cv2.INTER_AREA)
                o=finish(o,s,j*20+i,mid=(.27 if G['kind'] not in('room','library','palace','train','cave','market','station') else .34) if n else .42 if s!='manga' else .5)
                if s!='manga': o=cv2.resize(o,(884,G['h']),interpolation=cv2.INTER_AREA)
                cv2.imwrite(o_,(o[...,::-1]*255+.5).astype(np.uint8)); meta[str(i)]=[[q['name'],round(q['x'],3),round(q['top'],3),round(q['r'],3)] for q in R['out']]; json.dump(meta,open(mf,'w')); done+=1; print(b['id'],i,s,f'{time.time()-t0:.1f}s',flush=True)
                if done%18==0: g.close(); g=page()
