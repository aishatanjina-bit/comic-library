import json,sys,os,math,base64,time,zlib,re
import numpy as np,cv2
from playwright.sync_api import sync_playwright
import panels as Q
from cast import base,CLIPS
from finish import finish
OUT='/home/claude/covers'; W,H=1120,1568
PFX={'kids':'kids-family','comedy':'comedy-life','manga':'manga-east-asian','super':'superhero-western','fantasy':'fantasy-adventure','scifi':'scifi-cyberpunk','mystery':'mystery-thriller','horror':'horror-supernatural','romance':'romance-drama','action':'action-martial','edu':'educational','folk':'folklore-mythology','spec':'special-collections'}
C={x['id']:x for x in json.load(open('/tmp/cov.json'))}
STYLE={'kids-family':'life','comedy-life':'life','manga-east-asian':'manhwa','superhero-western':'action','fantasy-adventure':'fantasy','scifi-cyberpunk':'scifi','mystery-thriller':'mystery','horror-supernatural':'horror','romance-drama':'romance','action-martial':'action','educational':'life','folklore-mythology':'folk','special-collections':'folk'}
ONE={'ink-1971':'history','ada-engine':'history','jade-kite':'folk','salt-house':'history','dust-devil':'history','blue-coat':'history','spec10':'history','super7':'history','super12':'history','super8':'history'}
NIGHT=re.compile('night|moon|evening_street|evening$|hansaplatz|shanghai|metro|cellar|small_cave|hikers_cave|cabin|fireplace|kloppenheim|dalkey|bergen|boma|lounge|warm_bar|tunnel_west|blue_grotto|hall2|hall1'); DUSK=re.compile('sunset|sunrise|dusk|fire|autumn|gate_hills|bamboo|misty|monks|cloister|approaching|abandoned|ballroom|vestibule|machine|vintage|cafe|reading|artist')
IN=re.compile('lounge|room|bar|cafe|cabin|fireplace|cellar|cave|hall\\d|shop|studio|workshop|bakery|lab|ballroom|vestibule|market|metro|hbf|cloister|grotto|school|artist')
rows=[]
for l in open('covers.txt'):
    p=l.split(); m=re.match(r'([a-z]+)(\d+)$',p[0]); i=p[0] if p[0] in C else f's-{PFX[m[1]]}{m[2]}'; rows.append((i,p[0],p[1],p[2],p[3],len(p)>4 and p[4]))
def _ry():
    try: return json.load(open('/tmp/yaw.json'))
    except Exception: return {}
YAW=_ry()
def dec(s): return cv2.imdecode(np.frombuffer(base64.b64decode(s),np.uint8),cv2.IMREAD_UNCHANGED).astype(np.float32)/255
LT=dict(c='#fff',i=1,x=1,y=3,z=3)
def yaws(g,sky,e):
    if sky in YAW: return YAW[sky]
    S=[]
    for k in range(16):
        y=k*math.pi/8; r=g.evaluate('p=>shoot(p)',dict(w=140,h=196,sky=sky,yaw=y,fov=62,H=98,zoom=.8,eye=1.2,close=False,head=.3,foot=.92,env=1,back=e,shadow=0,ground=False,key=LT,rim=LT,actors=[])); a=dec(r['bg'])[...,:3]@np.array([.11,.59,.3],np.float32); b=cv2.GaussianBlur(a,(0,0),7)
        mid=b[60:125,40:100].mean(); sc=1.1*(mid-np.r_[b[60:180,:20].ravel(),b[60:180,-20:].ravel()].mean())+1.0*b.std()+.5*(b[:70].mean()-b[150:].mean())+1.4*min(.06,float(np.abs(a-b).mean()))-1.2*max(0,(a>.96).mean()-.18)-.8*a[:60].std(); S.append((float(sc),y))
    S.sort(reverse=True); YAW[sky]=[y for _,y in S[:4]]; YAW.update({k:v for k,v in _ry().items() if k not in YAW}); json.dump(YAW,open(f'/tmp/yaw{os.getpid()}','w')); os.replace(f'/tmp/yaw{os.getpid()}','/tmp/yaw.json'); return YAW[sky]
used={}
def plan(row):
    i,short,sky,shot,sub,ex=row; r=np.random.RandomState(zlib.crc32(i.encode())); n=bool(NIGHT.search(sky)); inn=bool(IN.search(sky)); dk=bool(DUSK.search(sky)); t=.2 if n and inn else .12 if n else .3 if dk else .4
    m=Q.mean(sky); am=Q.AMEAN.get(sky,.5); e=min(6,t/max(m,.02),2.1*t/am); ppl=shot!='a'; side=1 if r.rand()<.5 else -1; A=[]; fov=62
    P=dict(w=W,h=H,sky=sky,fov=fov,H=H*.5,zoom=1.,eye=1.35,close=False,head=.3,foot=.95,env=(.34 if n else .42)/am,back=e,shadow=.5,ground=True,key=dict(c='#bcd0f0' if n and not inn else '#ffe2bd',i=.55 if n else .7,x=side*5,y=4.5,z=1.5),rim=dict(c='#ffc98a' if inn or dk else '#cfe0ff' if n else '#fff0d8',i=2.5,x=-side*2.4))
    blur=0
    if ppl:
        cs=sub.split('+'); s={'b':1.06,'g':.8,'c':.95,'w':.92,'f':.72,'s':.42}[shot]*(1 if len(cs)<3 else .85); P['zoom']=s; P['foot']={'b':.985,'s':.86,'f':.9,'g':.93}.get(shot,.95); P['eye']=1.3 if shot!='s' else 1.6
        xs={1:[.5+side*(.07 if shot!='s' else .1)],2:[.5-.15*s**.5*1.15,.5+.15*s**.5*1.15],3:[.27,.5,.73]}[len(cs)]
        for q,c in enumerate(cs):
            tint=c.split(':')[1] if ':' in c else None; cd=c.split(':')[0]; dr='#'+cd.split('%')[1] if '%' in cd else None; cd=cd.split('%')[0]; ghost='!' in cd; grey='g' in cd; cd=cd.replace('!','').replace('g',''); fem=cd[0]=='F' or cd[1:2]=='F'
            K={'c':['m_cheer_01','f_cheer_02'],'f':['m_cheer_01','f_cheer_04'],'w':['m_walk_neutral_01','f_walk_neutral_01'],'s':['m_walk_stroll_01','f_walk_neutral_01','m_idle_neutral_01','f_idle_neutral_01']}.get(shot,['m_idle_neutral_01','f_idle_neutral_01','m_idle_neutral_03','m_idle_look_around_01','m_gestic_thoughtful_01']); K=[k for k in K if k[0]==('f' if fem else 'm')] or K
            A.append(dict(name=c,avatar=base(cd).split('/')[-1],tint=tint,grey=grey,droid=dr,ghost=ghost,x=xs[q],scale=1,lift=.16 if shot=='f' else 0,clip=K[r.randint(len(K))],u=.25+.5*r.rand(),talk=False,turn=math.pi+(-1)**q*(.32 if len(cs)>1 else .22*side)+(r.rand()-.5)*.1,back=.05*q))
        if shot=='f': P['ground']=False
        if shot=='g': A.append(dict(name='gate',thing='gate',x=.5,px=H*.62,lift=0,flip=False,face=0,back=.35)); A[0]['x']=.5
    else:
        k=dict(boat='sea',airship='air'); big={'elephant','lion','tiger','croc','dragon','robot','boat','airship','tub'}
        L=sub.split('+'); L=[q if re.match(r'[a-z]+$',q) else q for q in L]; names=[sub]; vals=[float(row[5] or .6)] if len(L)==1 else []
        if len(L)>1: names=['tortoise','hare']; vals=[.42,.5]
        P['eye']=.6 if names[0] in big else .34; P['foot']=.9
        for q,(nm,v) in enumerate(zip(names,vals)):
            air=nm=='airship'; sea=nm=='boat'; px=v*W*(.9 if nm not in('lantern','robot','books','merle','bird') else 1.05); A.append(dict(name=nm,thing=nm,x=[.5,.5][0] if len(names)==1 else [.3,.68][q],px=px,lift=.3 if air else 0,flip=side>0,face=side*(.75 if nm!='robot' else .35)*(1 if q==0 else -1),back=.02*q))
        if names[0] in('boat','airship'): P['shadow']=0; P['ground']=False; P['foot']=.8 if names[0]=='boat' else .9; P['eye']=1.2
        P['key']['i']*=1.9; blur=0 if names[0] in('boat','airship') else 5 if names[0] in big else 11
        ex=False
    if ex=='moon': A.append(dict(name='moon',thing='moonface',x=.5-side*.12,px=W*.34,lift=.40,flip=False,face=0,back=.6))
    if ex=='dragon': A.append(dict(name='dragon',thing='dragon',x=.5-side*.1,px=W*.36,lift=.40,flip=False,face=-side*.9,back=.7))
    P['actors']=A; return P,dict(n=n,inn=inn,dk=dk,blur=blur,shot=shot,moon=ex=='moon',side=side,short=short)
def comp(bg,fg,al,G,out,seed):
    b=cv2.bilateralFilter(bg,9,.10,6); b=Q.kuwahara(b,5)*.7+b*.3
    if G['blur']: b=cv2.GaussianBlur(b,(0,0),G['blur'])
    l=b@np.array([.3,.59,.11],np.float32)
    if G['n'] and not G['inn'] : b=(b*.72+l[...,None]*.28)*np.array([.74,.88,1.12],np.float32)
    f=np.clip(fg,0,1); f=f*.8+Q.kuwahara(f,2)*.2
    wrap=cv2.GaussianBlur(b,(0,0),16)*(cv2.GaussianBlur(1-al,(0,0),9)*al)[...,None]; dim=.82 if G['shot']!='a' else 1.0
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    o=f*dim+b*(1-al[...,None]); o=o+wrap*.55
    for q in out:
        if q.get('moon'): d=np.hypot(xx-q['x']*W,yy-q['y']*H)/(q['s']*W); o=o+(np.exp(-np.clip(d-.48,0,9)*3)*(d>.48)*.16)[...,None]*np.array([.86,.92,1.],np.float32)
    u,v=np.mgrid[-1:1:H*1j,-1:1:W*1j]; o=o*(1-.5*np.clip(u*u*.55+v*v*.75-.35,0,1))[...,None]; foot=np.clip((yy/H-.86)/.14,0,1); o=o*(1-.3*foot[...,None]); return np.clip(o,0,1)
if __name__=='__main__':
    want=sys.argv[1]
    with sync_playwright() as p:
        br=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        def page():
            g=br.new_page(); g.on('pageerror',lambda e:print('ERR',str(e)[:300])); g.goto('http://127.0.0.1:5181/'); g.wait_for_function("document.title=='ok'",timeout=60000); return g
        g=page(); done=0
        for j,row in enumerate(rows):
            if want.startswith('part'):
                a,b=want[4:].split('/')
                if j%int(b)!=int(a) or os.path.exists(f'{OUT}/{row[0]}.png'): continue
            elif row[1] not in want.split(','): continue
            t0=time.time(); P,G=plan(row); Y=yaws(g,row[2],P['back']); P['yaw']=Y[sum(1 for q in rows[:j] if q[2]==row[2])%len(Y)]
            try: R=g.evaluate('p=>shoot(p)',P)
            except Exception as e: print('FAIL',row[1],str(e)[:200]); g.close(); g=page(); continue
            bg=dec(R['bg'])[...,2::-1]; fg=dec(R['fg']); al=fg[...,3]; fg=fg[...,2::-1]*al[...,None]; o=comp(bg.copy(),fg,al,G,R['out'],j); s=ONE.get(G['short']) or STYLE[C[row[0]]['dept']]
            o=finish(o,s,j,mid=.25 if G['n'] and not G['inn'] else .32 if G['n'] else .42); o=cv2.resize(o,(560,784),interpolation=cv2.INTER_AREA); cv2.imwrite(f'{OUT}/{row[0]}.png',(o[...,::-1]*255+.5).astype(np.uint8)); done+=1; print(row[1],row[2],f'{time.time()-t0:.1f}s',flush=True)
            if done%18==0: g.close(); g=page()
