# Tileable materials, made from noise: python3 tools/textures.py
import numpy as np, cv2; from PIL import Image, ImageDraw, ImageFont
rs=np.random.RandomState
def fbm(n,seed,b=2.0,sx=1,sy=1,lo=1):
    f=np.fft.fft2(rs(seed).randn(n,n)); y=np.fft.fftfreq(n)[:,None]*n/sy; x=np.fft.fftfreq(n)[None]*n/sx; r=np.hypot(x,y); r[0,0]=1e9; f=f/np.maximum(r,lo)**b; o=np.real(np.fft.ifft2(f)); o-=o.mean(); return o/o.std()
def warp(a,dx,dy):
    n=a.shape[0]; y,x=np.mgrid[0:n,0:n].astype(np.float32); return cv2.remap(np.pad(a,((n,n),(n,n))+((0,0),)*(a.ndim-2),mode='wrap').astype(np.float32),x+n+dx.astype(np.float32),y+n+dy.astype(np.float32),cv2.INTER_LINEAR)
def save(n,a,q=88): cv2.imwrite(f'public/hall/{n}.jpg',np.clip(a[...,::-1]*255 if a.ndim==3 else a*255,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,q])
def normal(n,h,k,q=90):
    gx=(np.roll(h,1,1)-np.roll(h,-1,1))*k; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; l=np.sqrt(gx*gx+gy*gy+1); save(n,np.stack([gx/l*.5+.5,gy/l*.5+.5,1/l*.5+.5],-1),q)
def mix(a,b,t): return a*(1-t[...,None])+b*t[...,None]
C=lambda *v: np.array(v,float)/255
N=1024
def marble(seed,base,vein,shade,amt,sharp=26):
    w1,w2=fbm(N,seed,2.2)*70,fbm(N,seed+1,2.2)*70; a=fbm(N,seed+2,1.9,lo=2); a=warp(a,w1,w2); v=np.exp(-np.abs(a)*sharp)*np.clip(fbm(N,seed+3,1.8)*.5+.55,0,1); b=warp(fbm(N,seed+4,1.7,lo=4),w2*.5,w1*.5); v2=np.exp(-np.abs(b)*sharp*1.6)*.5
    cloud=np.clip(warp(fbm(N,seed+5,2.1),w1,w2)*.25+.5,0,1); o=mix(base,shade,cloud*.55); o=mix(o,vein,np.clip((v+v2)*amt,0,1)); return o+fbm(N,seed+6,.4)[...,None]*.006
white=marble(3,C(232,226,214),C(120,112,104),C(206,198,184),.62); black=marble(20,C(26,25,27),C(190,180,165),C(40,38,40),.5,40)
# great floor: white slabs with small black diamonds, 2.4 m square
def floor(n=2048,m=4):
    y,x=np.mgrid[0:n,0:n]/n*m; i,j=x.astype(int),y.astype(int); r=rs(5); W=cv2.resize(np.tile(white,(1,1,1)).astype(np.float32),(n,n)); B=cv2.resize(black.astype(np.float32),(n,n)); out=np.zeros((n,n,3)); rough=np.full((n,n),.16)
    s=n//m
    for a in range(m):
        for b in range(m):
            t=np.rot90(np.roll(W,(r.randint(n),r.randint(n)),(0,1)),r.randint(4))[:s,:s]*(0.93+r.rand()*.1)*np.array([1,1-.006*r.rand(),1-.025*r.rand()]); out[a*s:a*s+s,b*s:b*s+s]=t
    fx,fy=x-i,y-j; d=np.minimum(fx,1-fx)+np.minimum(fy,1-fy); dia=1/(1+np.exp((d-.17)*n/m*.9)); out=mix(out,B,dia)
    g=np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy)); line=np.exp(-(g*n/m/1.3)**2)*(1-dia); dl=np.exp(-((d-.17)*n/m/1.8)**2); out*=1-.42*np.clip(line+dl*.7,0,1)[...,None]; wear=np.clip(fbm(n,9,1.6)*.08+.5,0,1); return out,(.12+.12*wear+.4*np.clip(line+dl,0,1))
f,rg=floor(); save('floor',f); 
# centre aisle: large black and white squares between black bands, 3.2 x 3.2 m
def aisle(n=1024):
    y,x=np.mgrid[0:n,0:n]/n*3.2; W,B=white,black; X=np.abs(x-1.6); band=(X>1.34); chk=((y//1.6).astype(int)%2==0)&(X>.42)&(X<1.34); mid=((y%1.6)<.09)&(X<=.42); k=(band&(X<1.54))|chk; o=np.where(k[...,None],B,W*.98); 
    e=np.zeros((n,n)); 
    for v in (.42,1.34,1.54): e=np.maximum(e,np.exp(-((X-v)/.004)**2))
    for v in (0,1.6,3.2): e=np.maximum(e,np.exp(-((y-v)/.004)**2)); return o*(1-.5*e[...,None])
save('aisle',aisle())
save('rough',np.clip(rg,0,1),82)
save('step',marble(40,C(226,218,202),C(150,138,122),C(200,190,172),.4))
# old painted iron: cream, dusty in the hollows
p=mix(C(214,203,181),C(186,172,148),np.clip(fbm(N,50,1.6)*.22+.42,0,1)); st=np.clip(fbm(N,51,1.5,sx=.35,sy=4)*.35-.1,0,1); p=mix(p,C(150,134,108),st*.35); p+=fbm(N,52,.5)[...,None]*.008; save('paint',p); normal('paint_n',fbm(N,53,1.1)*.5+fbm(N,52,.6)*.4,.28,84)
pl=mix(C(222,196,150),C(200,170,122),np.clip(fbm(N,60,1.7)*.25+.5,0,1)); save('plaster',pl+fbm(N,61,.6)[...,None]*.008,84)
# wood: growth rings cut lengthwise, pores, medullary flecks
def wood(seed,lo,mid,hi,planks=0):
    y,x=np.mgrid[0:N,0:N]/N; w=fbm(N,seed,2.4,sx=1.2,sy=.35)*.42+fbm(N,seed+1,1.6,sx=4,sy=.6)*.05; ph=(x*6+w*1.7)%1.; ring=np.where(ph<.78,ph/.78,(1-ph)/.22); ring=ring**1.7*.7+.12
    fib=fbm(N,seed+2,.7,sx=8,sy=.22); pores=np.clip(fbm(N,seed+3,.45,sx=10,sy=.5)-1.1,0,1)*np.clip(1.2-ring,0,1); broad=np.clip(fbm(N,seed+4,2.2,sx=1.5,sy=.4)*.25+.5,0,1)
    k=np.clip(.18+.5*ring+.09*fib+.3*(broad-.5),0,1); o=mix(lo,mid,np.clip(k*1.6,0,1)); o=mix(o,hi,np.clip(k*1.6-.8,0,1)*.7); o*=1-.5*pores[...,None]; h=k*.4-pores*1.2; return o,h
w,h=wood(70,C(62,30,14),C(122,66,32),C(168,104,56)); save('wood',w); normal('wood_n',h,1.1,84)
# parquet, 2.4 m
w2,_=wood(90,C(84,48,24),C(150,96,52),C(190,134,82)); o=np.zeros((N,N,3)); r=rs(4); U=64
for a in range(16):
    for b in range(4):
        for k in range(2):
            y0=(a*U)%N; x0=(b*256+((a%2)*128))%N
            t=np.rot90(w2[:, :])[r.randint(N-U):,:][:U,:]; xs=np.roll(np.arange(N),r.randint(N))[:256]; tt=t[:,xs]*(.78+.4*r.rand()); idx=(np.arange(256)+x0)%N; o[y0:y0+U][:,idx]=tt; o[y0:y0+2,idx]*=.35; o[y0:y0+U,(x0)%N]*=.35
save('parquet',o)
# Greek key band, gilt on dark, 0.44 x 0.22 m
im=Image.new('L',(1024,512),0); d=ImageDraw.Draw(im); q=512//11
for u in range(2):
    X=u*512; pts=[(0,8),(1,8),(1,2),(9,2),(9,7),(4,7),(4,5),(7,5),(7,4),(3,4),(3,8),(11,8)]; pts=[(X+a*q+q/2,b*q+q/2) for a,b in pts]; d.line(pts,fill=255,width=int(q*.62),joint='curve')
d.rectangle([0,0,1024,14],fill=255); d.rectangle([0,496,1024,512],fill=255); k=cv2.GaussianBlur(np.array(im)/255.,(0,0),2); n5=cv2.resize(fbm(512,8,1.2),(1024,512)); save('key',mix(C(58,44,26),C(214,164,82),k*np.clip(.9+n5*.1,0,1))); normal('key_n',cv2.GaussianBlur(k,(0,0),3),3.2)
# leaded glass, bright sky behind
y,x=np.mgrid[0:512,0:512]/512; u=(x+y)*3%1; v=(x-y)*3%1; g=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v)); lead=np.exp(-(g*512/3/2.4)**2); cl=np.clip(fbm(512,33,2.)*.08+.9,0,1); pane=rs(3).rand(12,12); idx=(((x+y)*3).astype(int)%12,((x-y)*3).astype(int)%12); tone=.9+.1*pane[idx]; save('glass',mix(np.stack([cl*tone,cl*tone*.99,cl*tone*.965],-1),C(38,34,30),lead))
