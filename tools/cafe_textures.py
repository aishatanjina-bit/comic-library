# Materials of the coffee corner, made from noise: python3 tools/cafe_textures.py
import numpy as np, cv2, math; from PIL import Image, ImageDraw
rs=np.random.RandomState; O='public/cafe/'
def fbm(n,seed,b=2.0,sx=1,sy=1,lo=1):
    f=np.fft.fft2(rs(seed).randn(n,n)); y=np.fft.fftfreq(n)[:,None]*n/sy; x=np.fft.fftfreq(n)[None]*n/sx; r=np.hypot(x,y); r[0,0]=1e9; f=f/np.maximum(r,lo)**b; o=np.real(np.fft.ifft2(f)); o-=o.mean(); return o/o.std()
def warp(a,dx,dy):
    n=a.shape[0]; y,x=np.mgrid[0:n,0:n].astype(np.float32); return cv2.remap(np.pad(a,((n,n),(n,n))+((0,0),)*(a.ndim-2),mode='wrap').astype(np.float32),x+n+dx.astype(np.float32),y+n+dy.astype(np.float32),cv2.INTER_LINEAR)
def save(n,a,q=88): cv2.imwrite(O+n+'.jpg',np.clip(a[...,::-1]*255 if a.ndim==3 else a*255,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,q])
def normal(n,h,k,q=88):
    gx=(np.roll(h,1,1)-np.roll(h,-1,1))*k; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; l=np.sqrt(gx*gx+gy*gy+1); save(n,np.stack([gx/l*.5+.5,gy/l*.5+.5,1/l*.5+.5],-1),q)
def mix(a,b,t): return a*(1-t[...,None])+b*t[...,None]
C=lambda *v: np.array(v,float)/255
N=1024; sm=lambda a,k: cv2.GaussianBlur(np.pad(a,64,mode='wrap').astype(np.float32),(0,0),k)[64:-64,64:-64]
def wood(seed,lo,mid,hi,rings=5.,fine=.09,n=N):
    y,x=np.mgrid[0:n,0:n]/n; w=fbm(n,seed,2.5,sx=1.1,sy=.3)*.40+fbm(n,seed+1,1.7,sx=4,sy=.5)*.04; ph=(x*rings+w*1.5)%1.; ring=np.where(ph<.8,ph/.8,(1-ph)/.2)**1.6*.6+.2; fib=fbm(n,seed+2,.75,sx=9,sy=.18); pores=np.clip(fbm(n,seed+3,.4,sx=11,sy=.45)-1.2,0,1); broad=np.clip(fbm(n,seed+4,2.2,sx=1.6,sy=.4)*.25+.5,0,1)
    k=np.clip(.2+.42*ring+fine*fib+.34*(broad-.5),0,1); o=mix(lo,mid,np.clip(k*1.7,0,1)); o=mix(o,hi,np.clip(k*1.7-.75,0,1)*.75); o*=1-.42*pores[...,None]; return o,k*.3-pores*1.1
w,h=wood(170,C(58,38,25),C(103,70,46),C(143,103,70)); save('walnut',w); normal('walnut_n',h,.9,82)
# herringbone oak, 1.12 m tile: blocks 7 x 28 cm
oak,_=wood(190,C(138,103,68),C(176,138,95),C(205,170,126),4.,.07); big=np.tile(oak,(2,2,1)); u=N//16; o=np.zeros((N,N,3)); H=np.zeros((N,N)); r=rs(9); L=4
for a in range(-4,20):
    for b in range(-4,20):
        if (a-b)%(2*L)==0 or True:
            pass
yy,xx=np.mgrid[0:N,0:N]; i,j=xx//u,yy//u; t=(i-j)%(2*L); horiz=t<L # classic herringbone index
ox=np.where(horiz,i-t,i); oy=np.where(horiz,j,j-(2*L-1-t)); fx=np.where(horiz,(xx-ox*u),(xx-ox*u)); fy=np.where(horiz,(yy-oy*u),(yy-oy*u)); pid=((ox%16)*31+(oy%16)*17+horiz*7)%997; R=r.rand(997,4); al=np.where(horiz,fx,fy); ac=np.where(horiz,fy,fx); sx=((R[pid,0]*N).astype(int)+ac)%N; sy=((R[pid,1]*N).astype(int)+al)%N; o=oak[sy,sx]*(.80+.32*R[pid,2])[...,None]*np.stack([np.ones_like(al,float),1-.02*R[pid,3],1-.05*R[pid,3]],-1)
e=np.minimum(np.minimum(al,L*u-1-al),np.minimum(ac,u-1-ac)); gap=np.exp(-(e/1.3)**2); o*=1-.62*gap[...,None]; wear=np.clip(fbm(N,199,1.7)*.12+.5,0,1); o*=(.94+.12*wear)[...,None]; save('oak',o,86); normal('oak_n',-np.exp(-(e/2.2)**2)*1.2+fbm(N,197,.7)*.05+(R[pid,2]*.0),1.6,82); save('oak_r',np.clip(.36+.22*(1-wear)+.3*gap+fbm(N,201,.9)*.03,0,1),80)
# carrara
w1,w2=fbm(N,303,2.2)*80,fbm(N,304,2.2)*80; a=warp(fbm(N,305,1.95,lo=2),w1,w2); v=np.exp(-np.abs(a)*20)*np.clip(fbm(N,306,1.8)*.6+.35,0,1); b=warp(fbm(N,307,1.8,lo=3),w2*.6,w1*.6); v2=np.exp(-np.abs(b)*34)*.45; cl=np.clip(warp(fbm(N,308,2.),w1,w2)*.28+.45,0,1); m=mix(C(234,232,227),C(196,196,196),cl*.55); m=mix(m,C(122,125,130),np.clip(v*.75+v2*.6,0,1)); save('carrara',m+fbm(N,309,.4)[...,None]*.005)
# hand-made white tiles, 0.8 m = 8 tiles
T=128; r=rs(12); im=np.zeros((N,N,3)); ht=np.zeros((N,N)); base=C(232,228,216); gy,gx=np.mgrid[0:T,0:T]; g=fbm(N,320,1.8)
for q in range(8):
    for p in range(8):
        jx,jy,rot=r.randn()*1.2,r.randn()*1.2,r.randn()*.012; X=(gx-T/2-jx)+(gy-T/2)*rot; Y=(gy-T/2-jy)-(gx-T/2)*rot; e=T/2-3.2-np.maximum(np.abs(X),np.abs(Y))-np.maximum(0,(np.abs(X)+np.abs(Y))-T*.97)*.6+g[q*T:q*T+T,p*T:p*T+T]*.5; k=1/(1+np.exp(-e*1.3)); tone=.86+.16*r.rand(); tint=np.array([1,1-.02*r.rand(),1-.06*r.rand()]); tc=base*tone*tint*(1+.05*g[q*T:q*T+T,p*T:p*T+T,None]); im[q*T:q*T+T,p*T:p*T+T]=C(150,142,128)*(1-k[...,None])+tc*k[...,None]; ht[q*T:q*T+T,p*T:p*T+T]=np.minimum(e,7)*.16*k+(X*r.randn()+Y*r.randn())*.0065
save('tile',im); normal('tile_n',sm(ht+fbm(N,321,1.9)*.35,1.2),1.5,86)
# leather, linen, boucle
n=512; pts=rs(5).rand(1500,2)*n; from scipy.spatial import cKDTree
P=np.concatenate([pts+[a*n,b*n] for a in (-1,0,1) for b in (-1,0,1)]); yy,xx=np.mgrid[0:n,0:n]; d,_=cKDTree(P).query(np.stack([xx.ravel(),yy.ravel()],-1),k=2); cell=np.clip((d[:,1]-d[:,0]).reshape(n,n)/4,0,1); wr=np.exp(-np.abs(warp(fbm(n,330,1.9,lo=2),fbm(n,331,2.2)*20,fbm(n,332,2.2)*20))*9); normal('leather_n',cell*.9-wr*1.3+fbm(n,333,1.6)*.1,1.1,84); le=np.clip(fbm(n,334,1.8)*.14+.5,0,1); save('leather',mix(C(116,66,36),C(158,98,58),le)*(.86+.14*cell)[...,None]*(1-.16*wr)[...,None],84)
y,x=np.mgrid[0:n,0:n]; s=8; ws=np.sin(x/s*math.pi)**2; wt=np.sin(y/s*math.pi)**2; ov=((x//s+y//s)%2==0); th=np.where(ov,ws*(.75+.25*wt),wt*(.75+.25*ws)); slub=1+.16*fbm(n,340,1.,sx=8,sy=.15)*(ov)+.16*fbm(n,341,1.,sx=.15,sy=8)*(~ov); save('linen',np.clip(np.array([.80,.76,.68])*(.55+.5*th*slub)[...,None],0,1),84); normal('linen_n',th*slub,1.6,84)
f=fbm(n,350,.9,lo=14); cu=np.abs(warp(f,fbm(n,351,1.3)*9,fbm(n,352,1.3)*9)); bo=np.exp(-cu*2.2); save('boucle',np.array([.86,.82,.74])*(.62+.42*bo)[...,None],82); normal('boucle_n',sm(bo,1.1),3.,82)
# crust: flaky golden layers
c=np.clip(fbm(n,360,1.5,sx=2.6,sy=.7)*.22+.5,0,1); fl=np.clip(fbm(n,361,1.,sx=5,sy=.6)*.5,0,1.2); cr=mix(C(196,126,56),C(132,70,24),c); cr=mix(cr,C(232,186,116),np.clip(fl,0,1)*.55); save('crust',cr+fbm(n,362,.6)[...,None]*.02,86); normal('crust_n',c*1.2-fl*.8+fbm(n,363,.9)*.12,1.4,82)
# coffee beans, packed
be=np.zeros((n,n,3))+C(24,12,7); hh=np.zeros((n,n)); r=rs(17)
for k in range(1500):
    cx,cy,a=r.rand()*n,r.rand()*n,r.rand()*math.pi; A,B=22+r.rand()*4,15+r.rand()*3; 
    for ddx in (-n,0,n):
        for ddy in (-n,0,n):
            x0,y0=cx+ddx,cy+ddy
            if x0<-30 or y0<-30 or x0>n+30 or y0>n+30: continue
            xa,xb,ya,yb=int(max(0,x0-30)),int(min(n,x0+30)),int(max(0,y0-30)),int(min(n,y0+30))
            if xb<=xa or yb<=ya: continue
            Y,X=np.mgrid[ya:yb,xa:xb]; U=(X-x0)*math.cos(a)+(Y-y0)*math.sin(a); V=-(X-x0)*math.sin(a)+(Y-y0)*math.cos(a); q=(U/A)**2+(V/B)**2; z=np.sqrt(np.clip(1-q,0,1)); cre=np.exp(-((V+2.2*np.sin(U/A*2.4))/1.5)**2)*(r.rand()<.55); tone=C(92,52,28)*(.62+.6*r.rand()); lit=.28+.72*np.clip(z*.75+(-U*.2-V*.35)/A,0,1); col=tone*lit[...,None]*(1-.75*cre[...,None])+.10*np.clip(z-.86,0,1)[...,None]*3; mk=q<1; be[ya:yb,xa:xb][mk]=col[mk]; hh[ya:yb,xa:xb][mk]=(z-cre*.35)[mk]
save('beans',be,86); normal('beans_n',sm(hh,.8),3.2,82)
# cane weave with holes, and a leaf
im=Image.new('RGBA',(256,256),(0,0,0,0)); dr=ImageDraw.Draw(im); r=rs(3)
for k in range(-4,9):
    for w_,p in ((5,0),(5,13)):
        c1=tuple(int(v) for v in (np.array([214,178,120])*(.86+.2*r.rand())))+(255,); dr.line([(k*32+p,0),(k*32+p,256)],fill=c1,width=w_); dr.line([(0,k*32+p),(256,k*32+p)],fill=c1,width=w_); dr.line([(k*64+p*2-256,0),(k*64+p*2,256)],fill=c1,width=4); dr.line([(k*64+p*2,0),(k*64+p*2-256,256)],fill=c1,width=4)
im.save(O+'cane.webp',quality=86)
y,x=np.mgrid[0:512,0:256]; u=(x/256-.5)*2; v=1-y/512; mid=np.exp(-(u*26)**2); ph=(v*9-np.abs(u)*2.6)%1; vein=np.exp(-((ph-.5)*11)**2)*np.clip(1-np.abs(u),0,1); nn=fbm(512,370,1.6)[:,:256]; g=mix(C(38,66,30),C(74,108,48),np.clip(.42+.16*nn+.25*(1-np.abs(u)),0,1)); g=mix(g,C(132,156,88),np.clip(mid*.8+vein*.34,0,1)); save('leaf',g,86); normal('leaf_n',(-(mid*1.2+vein*.7)+.0),2.2,82) if False else save('leaf_n',np.stack([np.clip(.5+np.gradient(mid+vein*.7,axis=1)*2.4,0,1),np.clip(.5+np.gradient(mid+vein*.7,axis=0)*2.4,0,1),np.full_like(u,.94)],-1),82)
# brushed metal: only a height for the highlight, streaks along V
br=fbm(n,380,.35,sx=14,sy=.06); normal('brush_n',br,.16,86); save('brush_r',np.clip(.62+.035*br+.05*fbm(n,381,1.8),0,1),80)
save('kraft',C(178,136,92)*(.95+.05*fbm(n,390,.8)[...,None])+np.clip(fbm(n,391,.5,sx=3,sy=.5)-1.4,0,1)[...,None]*.12,80)
# the street outside, far out of focus
H_,W_=512,512; r=rs(23); y,x=np.mgrid[0:H_,0:W_]/512.; s=mix(np.ones((H_,W_,3))*C(236,240,240),C(206,212,204),np.clip(y*1.3,0,1)); s=s.astype(np.float32)
def blob(cx,cy,rad,col,a,soft):
    d=np.hypot((x-cx),(y-cy)); k=np.clip((rad-d)/soft,0,1)*a; s[:]=s*(1-k[...,None])+np.array(col)*k[...,None]
cv2.rectangle(s,(0,150),(190,430),(.66,.60,.53),-1); cv2.rectangle(s,(330,110),(512,430),(.72,.67,.60),-1)
for bx in (24,78,132,352,408,464):
    for by in (180,262): cv2.rectangle(s,(bx,by),(bx+28,by+50),(.42,.44,.46),-1)
s[:]=cv2.GaussianBlur(s,(0,0),13)
for k in range(260): blob(.5+r.randn()*.30,.40+abs(r.randn())*.17*r.choice([-1,1]),.02+.035*r.rand(),C(92+60*r.rand(),122+58*r.rand(),62+44*r.rand()),.35+.3*r.rand(),.012)
for k in range(60): blob(r.rand(),.25+.4*r.rand(),.016+.022*r.rand(),(1.,.99,.93),.30*r.rand()+.1,.006)
s[int(.80*512):]=s[int(.80*512):]*.35+C(150,146,140)*.65; s=cv2.GaussianBlur(s,(0,0),6); save('street',np.clip(s,0,1),84)
# flat-woven rug, 512 = 1.2 m
k=np.zeros((n,n,3))+C(176,160,134); y,x=np.mgrid[0:n,0:n]; d=(np.abs((x%128)-64)+np.abs((y%128)-64)); k=np.where((d<52)[...,None],C(122,58,40),k); k=np.where((d<38)[...,None],C(190,172,142),k); k=np.where((d<20)[...,None],C(52,66,64),k); weave=.80+.2*np.sin(y*math.pi/2.5)**2*(1+.15*fbm(n,401,.6)); save('rug',k*weave[...,None]*(1+.06*fbm(n,402,1.2)[...,None]),84)
