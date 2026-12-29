import json,sys,os,math,base64,io,time,zlib
import numpy as np,cv2
from PIL import Image
from playwright.sync_api import sync_playwright
from cast import CAST,CLIPS,base
B=json.load(open('/tmp/books.json')); OUT='/home/claude/comic-pages'; os.makedirs(OUT,exist_ok=True)
# where: a photographed place, direction to look, how bright it is by itself
SKY={
'room.day':['lythwood_room','comfy_cafe','small_empty_house'],'room.night':['lythwood_lounge','fireplace','wooden_lounge'],'room.dusk':['lythwood_lounge','warm_bar'],'room.storm':['lythwood_room'],
'library.day':['hall0','hall1'],'library.night':['hall1','hall2'],'library.dusk':['hall2','hall0'],
'city.day':['urban_street_01','potsdamer_platz'],'city.dusk':['wide_street_01','quattro_canti'],'city.night':['modern_evening_street','hansaplatz'],'city.storm':['potsdamer_platz'],'city.snow':['winter_evening'],
'field.day':['wildflower_field','farm_field'],'field.dusk':['sunset_meadow_path','evening_meadow'],'field.night':['rogland_moonlit_night','moonlit_golf'],
'cave.day':['forest_cave','hikers_cave'],'cave.night':['small_cave','castle_zavelstein_cellar'],
'garden.day':['symmetrical_garden','sunny_rose_garden'],'garden.dusk':['autumn_park'],'garden.night':['pond_bridge_night'],'garden.snow':['snowy_park_01','snowy_cemetery'],'garden.storm':['garden_nook'],
'sky.day':['kloofendal_48d_partly_cloudy_puresky'],'sky.dusk':['qwantani_sunset_puresky','rosendal_park_sunset_puresky'],'sky.night':['kloppenheim_02_puresky','qwantani_night_puresky'],
'savanna.day':['mpumalanga_veld','waterbuck_trail'],'savanna.dusk':['safari_sunset'],'savanna.night':['satara_night'],
'forest.day':['forest_grove','phalzer_forest_01'],'forest.dusk':['autumn_forest_01','sunset_forest'],'forest.night':['monks_forest','misty_pines'],'forest.storm':['spooky_bamboo_morning'],
'tokyo.day':['ninomaru_teien','nagoya_wall_path'],'tokyo.dusk':['xiequ_yuan','zhengyang_gate'],'tokyo.night':['shanghai_bund','stone_alley_02'],'tokyo.storm':['urban_alley_01'],'tokyo.snow':['nagoya_wall_path'],
'palace.day':['vestibule','ballroom'],'palace.dusk':['ballroom','hall_of_finfish'],'palace.night':['hall_of_finfish'],
'village.day':['belfast_farmhouse','lapa'],'village.dusk':['boma'],'village.night':['boma','narrow_moonlit_road'],
'mountain.day':['alps_field','champagne_castle_1'],'mountain.dusk':['golden_gate_hills','signal_hill_sunrise'],'mountain.night':['bergen','dalkey_view'],'mountain.storm':['cloudy_cliffside_road','fouriesburg_mountain_cloudy'],'mountain.snow':['snowy_hillside'],
'river.day':['river_walk_1','near_the_river_01'],'river.dusk':['lakeside_sunrise','spruit_sunrise'],'river.night':['lakeside_night'],'river.storm':['river_rocks'],
'train.night':['cabin'],'train.dusk':['aft_lounge'],'station.night':['dresden_station_night'],'station.dusk':['hamburg_hbf'],
'paris.day':['little_paris_eiffel_tower','little_paris_under_tower'],'paris.dusk':['medieval_cafe','quattro_canti'],'paris.night':['cobblestone_street_night'],'paris.storm':['vatican_road'],
'market.day':['leadenhall_market','outdoor_umbrellas'],'market.night':['leadenhall_market'],'jungle.day':['rainforest_trail','lush_dirt_path'],'jungle.dusk':['rainforest_trail'],'jungle.night':['bamboo_tunnel'],
'sea.day':['golden_bay','fish_hoek_beach'],'sea.dusk':['umhlanga_sunrise','the_sky_is_on_fire'],'sea.storm':['gray_pier','tucker_wreck'],'castle.day':['neurathen_rock_castle'],'lighthouse.night':['simons_town_rocks'],'lighthouse.storm':['gray_pier'],'lighthouse.dusk':['umhlanga_sunrise']}
OVER={('dust-devil','city'):['pretville_street'],('dust-devil','room'):['cowboy_town_saloon'],('bakery-seven','room'):['abandoned_bakery'],('extra-time','field'):['suburban_football_field'],('why-sky','room'):['school_hall'],('ada-engine','room'):['machine_shop_01'],('yesterday-key','room'):['artist_workshop'],('clockwork-sky','room'):['machine_shop_01'],('wrong-wedding','palace'):['ballroom'],('yesterday-key','train'):['dresden_station_night'],('comet-club','room'):['school_hall'],('ink-spill','room'):['artist_workshop'],('spare-parts','room'):['carpentry_shop_01']}
GLOW={'fireplace','modern_evening_street','hansaplatz','winter_evening','moonlit_golf','kloppenheim_02_puresky','qwantani_night_puresky','satara_night','shanghai_bund','stone_alley_02','narrow_moonlit_road','lakeside_night','dresden_station_night','cobblestone_street_night','rogland_moonlit_night','pond_bridge_night','lythwood_lounge','wooden_lounge','boma','castle_zavelstein_cellar','hall1','hall2','cabin','hall_of_finfish','bergen','dalkey_view'}
SIZE={'fox':.62,'tiger':.9,'lion':.95,'mouse':.42,'hare':.62,'cat':.5,'elephant':1.35,'moonface':.8,'star':.34,'bird':.34,'merle':.4,'letter':.34,'coin':.34,'pot':.45,'radio':.42,'lantern':.4,'book':.42,'books':.55,'kite':.62,'spider':.75,'dragon':1.15,'robot':.98,'airship':.9,'baobab':1.7,'tree':1.3,'boat':1.1,'raft':1.0,'tub':.62,'croc':1.05,'tortoise':.55,'gate':1.5,'train':1.2}
MEAN={}; AMEAN={}
HY={'hall0':[1.25,1.57,2.3,4.5,4.95],'hall1':[1.6,1.95,4.35,4.71,.85],'hall2':[1.2,1.57,1.9,4.75,3.85]}
def mean(n):
    if n not in MEAN:
        if (len(n)==5 and n[:4]=='hall'): MEAN[n]=.35
        else: h=cv2.imread(f'/tmp/ph/a/{n}/{n}_2k.hdr',cv2.IMREAD_UNCHANGED); l=h@np.array([.11,.59,.3],np.float32); w=np.cos(np.linspace(-math.pi/2,math.pi/2,l.shape[0]))[:,None]; MEAN[n]=float(np.exp((np.log(np.clip(l,1e-4,20))*w).sum()/(w.sum()*l.shape[1]))); AMEAN[n]=float((np.clip(l,0,60)*w).sum()/(w.sum()*l.shape[1]))
    return MEAN[n]
def spec(b,i):
    t=b['beats'][i]; bid=b['id']; r=np.random.RandomState(zlib.crc32((bid+str(i)).encode())); kind,tm=(t['bg'].split('.')+['day'])[:2]; full=i in FULL; w,h=884,FULLH if full else HALF[i]; k=1200/w
    L=OVER.get((bid,kind)) or SKY.get(t['bg']) or SKY[kind+'.day']; seen=[j for j in range(i) if b['beats'][j]['bg'].split('.')[0]==kind]; n=L[(len({b['beats'][j]['bg'] for j in seen})+zlib.crc32(bid.encode()))%len(L)]
    acts=[a.split(':')+['']*6 for a in t['actors'].split() if not a.startswith('train')]; ppl=[a for a in acts if a[0] in CAST.get(bid,{})]; H=min(h*.52,w*.62)
    zoom=1.12 if len(acts)>2 or kind in('sky',) else [1.18,1.55,1.3][i%3]; close=False
    if len(acts)==1 and ppl and t['line'] and i%2==1: zoom=2.35; close=True
    elif len(ppl)==len(acts)==2 and t['line'] and i%3==1: zoom=1.95; close=True
    if ppl and len(ppl)==len(acts) and kind in('room','library','palace','train','market','station'): zoom=max(zoom,[1.75,2.3,1.95][i%3] if len(acts)==1 else [1.6,1.9,1.7][i%3]); close=True
    if any(float(a[5] or 0)>.05 for a in acts): zoom=1.08; close=False
    capn=math.ceil(len(t['caption'])/42) if t['caption'] else 0; clear=(26+capn*44+(150 if t['line'] else 20))/h
    foot=.94; head=max(clear+.02,.36 if close else 0)
    if not close: zoom=min(zoom,max(.95,(foot-clear)*h/H)) 
    night=tm=='night'; own=n in GLOW; m=mean(n); inn=kind in('room','library','palace','train','cave','market','station'); target={'day':.42,'dusk':.34,'night':(.2 if inn else .12) if own else .26,'storm':.26,'snow':.45}[tm]; am=AMEAN.get(n,.5); e=min(6,target/max(m,.02),2.1*target/am)
    side=1 if r.rand()<.5 else -1; yaw=(zlib.crc32((bid+t['bg']).encode())%628)/100+(i%3-1)*.7
    if (len(n)==5 and n[:4]=='hall'): yaw=HY[n][(i+zlib.crc32(bid.encode()))%len(HY[n])]
    P=dict(w=1200,h=round(h*k),sky=n,yaw=yaw,fov=44 if not close else 34,H=H*k,zoom=zoom,eye=1.5 if ppl else .9,close=close,head=head,foot=foot,env=min(e*1.05,({'day':.62,'dusk':.5,'night':.3,'storm':.42,'snow':.6}[tm])/am),back=e,shadow=.42 if kind!='sky' else 0,ground=kind!='sky' and not close,
      key={'c':{'day':'#fff1dc','dusk':'#ffc58a','night':'#ffd2a0' if kind in('room','library','palace','train') else '#a9c2ee','storm':'#dfe6ee','snow':'#eef3ff'}[tm],'i':{'day':1.35,'dusk':1.5,'night':.95,'storm':.75,'snow':.9}[tm],'x':side*4.5,'y':5.5,'z':4},rim={'c':'#ffd9a8' if tm=='dusk' else '#bcd0ff' if night else '#fff6e6','i':2.6 if night else 1.8,'x':-side*3})
    A=[]; xs=[float(a[1] or .5) for a in acts]
    if len(ppl)>1 and close:
        s=sorted(range(len(acts)),key=lambda q:xs[q]); 
        for q,x in zip(s,(.29,.71)): xs[q]=x
    for a,x in zip(acts,xs):
        nme,_,sc,po,mood,lift=a[:6]; sc=float(sc or 1); lift=float(lift or 0); c=b['cast'].get(nme,{}); code=CAST.get(bid,{}).get(nme); others=[q for q in xs if q!=x]; to=(np.sign(np.mean(others)-x) if others else (1 if x<.5 else -1)); talk=t.get('who')==nme and bool(t['line'])
        if code:
            tint=code.split(':')[1] if ':' in code else None; cd=code.split(':')[0]; ghost='!' in cd; grey='g' in cd; cd=cd.replace('!','').replace('g',''); p=po.replace('f','')
            fam='sad' if mood=='s' else 'angry' if mood=='x' else 'excited' if mood=='o' and talk else 'nervous' if mood=='o' else 'cheer' if p=='u' and not close else 'excited' if p=='u' else ('presentl' if to<0 else 'present') if p=='p' else 'talk' if talk else 'idle'
            if ghost and fam=='idle': fam='present'
            C=[q for q in CLIPS[fam] if os.path.exists(f'pub/an/{q}.max.fbx')]; fem=cd[0]=='F' or cd[1:2]=='F'; G=[q for q in C if q.startswith('f_' if fem else 'm_')] or C
            size=1.45 if (bid,nme)==('selfish-giant','g') else min(1.08,max(.94,sc**.5))
            A.append(dict(name=nme,avatar=base(cd).split('/')[-1],tint=tint,grey=grey,ghost=ghost,x=x,scale=size,lift=lift if lift>.05 else 0,clip=G[r.randint(len(G))],u=.3+.4*r.rand(),talk=talk,turn=to*(.55 if others else .32)+(r.rand()-.5)*.2,back=r.rand()*.08))
        else:
            th=c.get('prop') or ('cat' if 'beast' in c else nme); s=min(700 if th in('lion','tiger','elephant','croc','dragon','fox') else 9e9,H*k*zoom*sc*SIZE.get(th,.5)*(1 if not close else .8)); f='f' in po
            A.append(dict(name=nme,thing=th,x=x,px=s,lift=lift,flip=f if th not in('fox','tiger','lion','cat','hare') else not f,face=(float(to)*(-1 if f else 1) if len(acts)==1 else float(to))*(.5 if th=='robot' else .95)+(r.rand()-.5)*.3,back=.12 if th in('baobab','tree','gate','train','airship') else .02))
    P['actors']=A; return P,dict(tm=tm,own=own,kind=kind,w=w,h=h)
# ---------- paint
def kuwahara(a,R,q=6.):
    """Anisotropic look: eight soft wedges, each stroke takes the calmest one."""
    y,x=np.mgrid[-R:R+1,-R:R+1].astype(np.float32); d=np.hypot(x,y); ang=np.arctan2(y,x); num=0;den=0; g=np.exp(-(d/(R*.62))**2)*(d<=R+.4)
    for i in range(8):
        w=np.maximum(0,np.cos((ang-i*math.pi/4+math.pi)%(2*math.pi)-math.pi))**3*g+(d<.6)*.12; w/=w.sum(); m=cv2.filter2D(a,-1,w,borderType=cv2.BORDER_REFLECT); v=(cv2.filter2D(a*a,-1,w,borderType=cv2.BORDER_REFLECT)-m*m).clip(0).sum(-1); s=1/(1+(255*np.sqrt(v))**q*1e-4); num=num+m*s[...,None]; den=den+s
    return num/den[...,None]
def noise(h,w,s,seed): n=cv2.GaussianBlur(np.random.RandomState(seed).randn(h//2+1,w//2+1).astype(np.float32),(0,0),s); return cv2.resize(n/n.std(),(w,h))
def paint(bg,fg,al,g,seed,out=()):
    H,W=bg.shape[:2]; tm=g['tm']; night=tm=='night'
    b=cv2.bilateralFilter(bg.astype(np.float32),7,.12,5); b=kuwahara(b,9); b=b*.8+kuwahara(b,4)*.2
    L=b@np.array([.3,.59,.11],np.float32)
    out_night=night and g['kind'] in('field','mountain','forest','sky','savanna','river','garden','jungle','village','sea','tokyo','paris') 
    if out_night and g['own']: b=(b*.6+L[...,None]*.4)*np.array([.62,.78,1.05],np.float32)
    if night and not g['own']: b=(b*.35+L[...,None]*.65)*np.array([.5,.68,1.02],np.float32); b=b*(.62+.38*np.linspace(0,1,H)[:,None,None]**.7) if g['kind'] not in('room','library','palace','cave') else b*1.1
    if tm=='storm': b=(b*.45+L[...,None]*.55)*np.array([.82,.9,1.],np.float32)*.92
    if tm=='dusk' and g['kind'] in('jungle','palace','library'): b=b*np.array([1.12,.94,.76],np.float32)
    f=kuwahara(fg.astype(np.float32),3); f=f*.72+fg*.28
    if (al>.9).sum()>500: hp=float(np.percentile((fg@np.array([.3,.59,.11],np.float32))[al>.9],88)); f=np.clip(f,0,1)**(1+min(.7,max(0,hp-.66)*2.4))
    if night: f=f*np.array([.86,.92,1.04],np.float32)
    # figures stand a little clear of the place behind them
    halo=cv2.GaussianBlur(al,(0,0),26); b=b*(1-.16*halo[...,None])
    o=f*1.0+b*(1-al[...,None]) # colour is premultiplied
    # ink: along silhouettes and where tone breaks inside the figure
    s=(al>.93).astype(np.float32); edge=np.abs(cv2.GaussianBlur(s,(0,0),1.1)-cv2.GaussianBlur(s,(0,0),2.4)); lum=o@np.array([.3,.59,.11],np.float32); dog=cv2.GaussianBlur(lum,(0,0),1.)-cv2.GaussianBlur(lum,(0,0),2.1); ink=np.clip(edge*3.2,0,.62)+np.clip(-dog*(9*s+3.2)-.05,0,.55); ink*=.78+.22*noise(H,W,9,seed); o=o*(1-np.clip(ink,0,.8)[...,None])+np.array([.07,.055,.06],np.float32)*np.clip(ink,0,.8)[...,None]
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    for q in out:
        if q.get('moon'): d=np.hypot(xx-q['x']*W,yy-q['y']*H)/(q['s']*W); o=o+(np.exp(-np.clip(d-.5,0,9)*3.2)*(d>.5)*.34)[...,None]*np.array([.86,.92,1.],np.float32); o=np.where((d<.5)[...,None],o*1.35+.06,o)
        if q.get('star'): d=np.hypot(xx-q['x']*W,yy-q['y']*H)/(q['s']*W); a=np.arctan2(yy-q['y']*H,xx-q['x']*W); ray=(np.abs(np.cos(a*2))**60)*np.exp(-d*5.5)*.8; o=o+(np.exp(-(d/.05)**2)*1.2+np.exp(-d*7)*.55+ray)[...,None]*np.array([1.,.9,.66],np.float32)
    # wash, tooth of the paper, a soft vignette
    n=noise(H,W,1.0,seed+1)*.007+noise(H,W,28,seed+2)*.016; o=o*(1+n[...,None]); yy,xx=np.mgrid[-1:1:H*1j,-1:1:W*1j]; o=o*(1-.2*np.clip(xx*xx*.6+yy*yy*.6-.25,0,1))[...,None]
    l=o@np.array([.3,.59,.11],np.float32); o=l[...,None]+(o-l[...,None])*.9; lo,hi=np.percentile(l,[1,99]); 
    if not night: o=(o-lo*.6)/max(.35,hi-lo*.6)*.95; l=o@np.array([.3,.59,.11],np.float32); md=float(np.median(l)); o=np.clip(o,0,1)**(1 if md<.5 else 1+min(.75,(md-.5)*2.2))
    else: o=o*min(1.6,(.62 if g['kind'] in('room','library','palace','cave','train','city','tokyo','paris') else .5)/max(.16,float(np.percentile(l,93))))
    return np.clip(o,0,1)
FULL=set(); HALF={}; FULLH=1250
def layout():
    # same arithmetic as src/art/pages.ts
    src=open('/home/claude/comic-library/src/art/pages.ts').read(); a=src.index('export function beatsOnPage'); print(src[a:a+420]); global FULLH
if __name__=='__main__':
    lay=json.load(open('/tmp/layout.json')); FULLH=0
    for i,h in enumerate(lay): HALF[i]=h
    want=sys.argv[1].split(','); beats=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 and sys.argv[2]!='all' else range(12); META='/home/claude/comic-pages/meta-%s.json'
    with sync_playwright() as p:
        br=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); 
        def page():
            g=br.new_page(); g.on('pageerror',lambda e:print('ERR',str(e)[:300])); g.on('console',lambda m:m.type=='error' and print('con',m.text[:200])); g.goto('http://127.0.0.1:5181/'); g.wait_for_function("document.title=='ok'",timeout=60000); return g
        g=page(); done=0
        for b in B:
            if want!=['all'] and b['id'] not in want and not(want[0].startswith('part') and B.index(b)%int(want[0].split('/')[1])==int(want[0][4:].split('/')[0])): continue
            meta={}
            if os.path.exists(META%b['id']): meta=json.load(open(META%b['id']))
            for i in beats:
                if len(sys.argv)<=2 and str(i) in meta and os.path.exists(f'{OUT}/{b["id"]}-{i}.png'): continue
                P,G=spec(b,i); t0=time.time()
                try: R=g.evaluate('p=>shoot(p)',P)
                except Exception as e: print('FAIL',b['id'],i,str(e)[:300]); continue
                t1=time.time(); D=lambda s:cv2.imdecode(np.frombuffer(base64.b64decode(s),np.uint8),cv2.IMREAD_UNCHANGED).astype(np.float32)/255
                bg=D(R['bg'])[...,2::-1]; fg=D(R['fg']); al=fg[...,3]; fg=fg[...,2::-1]*al[...,None]
                o=paint(bg,fg,al,G,zlib.crc32((b['id']+str(i)).encode())%9999,R['out']); o=cv2.resize(o,(884,G['h']),interpolation=cv2.INTER_AREA); cv2.imwrite(f'{OUT}/{b["id"]}-{i}.png',(o[...,::-1]*255+.5).astype(np.uint8)); meta[str(i)]=[[q['name'],round(q['x'],3),round(q['top'],3),round(q['r'],3)] for q in R['out']]; print(b['id'],i,P['sky'],f'{t1-t0:.1f}s {time.time()-t1:.1f}s',flush=True); done+=1
                if done%18==0: g.close(); g=page()
            json.dump(meta,open(META%b['id'],'w'))
