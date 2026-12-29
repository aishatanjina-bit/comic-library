# The last pass on every picture: ink, blacks and colour, one manner per genre.
import cv2,numpy as np
W3=np.array([.3,.59,.11],np.float32); lum=lambda a:a@W3
sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def flow(l,s=2.2):
    gx,gy=cv2.Sobel(l,5,1,0),cv2.Sobel(l,5,0,1); E,F,G=[cv2.GaussianBlur(v,(0,0),s) for v in(gx*gx,gx*gy,gy*gy)]
    lam=.5*(E+G+np.sqrt((E-G)**2+4*F*F)); tx,ty=-(F),(E-lam)*-1; tx,ty=lam-E,-F; n=np.hypot(tx,ty)+1e-6; ok=n>1e-5; return np.where(ok,tx/n,0),np.where(ok,ty/n,1)
def lic(a,tx,ty,L=5):
    H,W=a.shape[:2]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); o=a.copy(); w=1.
    for s in(1,-1):
        x,y=xx.copy(),yy.copy(); dx,dy=tx*s,ty*s
        for i in range(1,L+1):
            x+=dx; y+=dy; ux,uy=cv2.remap(tx.astype(np.float32),x,y,1,borderMode=1),cv2.remap(ty.astype(np.float32),x,y,1,borderMode=1); f=np.sign(ux*dx+uy*dy+1e-9); dx,dy=ux*f,uy*f; k=np.exp(-(i/L)**2*1.5); o=o+cv2.remap(a,x,y,1,borderMode=1)*k; w+=k if s==1 else k
    return o/w
def lines(l,tx,ty,s=1.0,p=18.,eps=.6,phi=9.):
    # flow-guided difference of Gaussians: strokes follow the form
    d=(1+p)*cv2.GaussianBlur(l,(0,0),s)-p*cv2.GaussianBlur(l,(0,0),s*1.6); d=lic(d,tx,ty,6); return np.where(d>eps,1,1+np.tanh(phi*(d-eps)))
STY={ # sat, contrast, shadow tint, light tint, amount of ink, black point, exposure
'fantasy':(1.05,1.16,(.10,.12,.2),(1.04,.99,.86),.75,.10,1.04),'mystery':(.38,1.34,(.05,.10,.17),(1.02,.98,.88),1.,.20,.92),'horror':(.42,1.4,(.04,.10,.09),(.98,1.,.86),1.,.22,.86),'romance':(.95,1.02,(.2,.13,.16),(1.07,.98,.89),.6,.05,1.1),'scifi':(.82,1.2,(.03,.12,.2),(1.05,.98,.90),.8,.13,1.),'action':(.9,1.3,(.12,.07,.09),(1.08,.98,.82),1.,.15,1.02),
'history':(.45,1.14,(.16,.10,.06),(1.05,.98,.80),.9,.09,1.05),'folk':(.74,1.15,(.13,.08,.1),(1.07,.98,.82),.85,.10,1.04),'life':(.95,1.08,(.12,.11,.16),(1.04,.99,.91),.75,.07,1.07),'manhwa':(.95,1.18,(.10,.08,.22),(1.04,.99,.96),.7,.10,1.05),'manga':(0,1.3,(0,0,0),(1,1,1),1.,.2,1.12)}
def finish(a,style,seed=1,tone=5.2,mid=.42):
    a=np.clip(a.astype(np.float32),0,1); H,W=a.shape[:2]; sat,con,sh,hi,ink,bp,ex=STY[style]; r=np.random.RandomState(seed)
    l=lum(a); tx,ty=flow(cv2.GaussianBlur(l,(0,0),1.)); p=lic(a,tx,ty,5); p=np.clip(p+.55*(p-cv2.GaussianBlur(p,(0,0),2.2)),0,1); l=lum(p)
    md=float(np.median(l)); g=np.clip(np.log(mid)/np.log(max(.05,min(.9,md))),.62,1.25); p=p**g*ex; l=lum(p)
    loc=cv2.GaussianBlur(l,(0,0),H/14); p=p*np.clip(1+(.36-loc)*.35,.8,1.25)[...,None]; l=lum(p) # hold faces and corners together
    c=np.clip(.45+(l-.45)*con,0,1.05); q=(l[...,None]+(p-l[...,None])*sat)*(c/np.maximum(l,.03))[...,None]
    t=np.clip(c,0,1)[...,None]; q=q*(np.array(hi,np.float32)*t+(1-t)*.92)+np.array(sh,np.float32)*(1-t)**2*.5
    ln=lines(cv2.GaussianBlur(l,(0,0),.5)*.9+.1,tx,ty,1.05,17.,.13+.22*cv2.GaussianBlur(l,(0,0),6),10.)
    rough=cv2.GaussianBlur(r.randn(H,W).astype(np.float32),(0,0),1.6); rough/=rough.std(); wet=cv2.GaussianBlur(l,(0,0),1.6)+rough*.012; blk=1-sm(wet,bp*.45,bp*1.05)
    if style=='manga':
        paper=np.array([.965,.955,.93],np.float32); k=l.copy(); y,x=np.mgrid[0:H,0:W].astype(np.float32); u,v=(x+y)/tone*np.pi/1.414*1.0,(x-y)/tone*np.pi/1.414; dot=.5+.25*(np.cos(u*2)+np.cos(v*2)); v0=cv2.GaussianBlur(np.clip(.5+(k-.5)*1.25,0,1),(0,0),1.2); lv=np.clip((v0-.12)/.62,0,1); tn=sm(dot,(1-lv)-.1,(1-lv)+.1); tn=np.where(lv>.93,1,tn); flat=.35*np.clip(lv,0,1)+.65*tn
        o=flat*ln**1.0*(1-blk*.97); o=np.clip(o,0,1); o=cv2.GaussianBlur(o,(0,0),.45); return np.clip(paper*(.07+.93*o)[...,None],0,1)
    I=np.array([.055,.05,.06],np.float32); m=np.clip((1-ln)*ink,0,1); m=np.maximum(m*.9,blk*.9*min(1,ink+.1)); q=q*(1-m[...,None])+I*m[...,None]
    dry=1+.012*rough[...,None]; g=cv2.GaussianBlur(r.randn(H//2+1,W//2+1).astype(np.float32),(0,0),22); g=cv2.resize(g/g.std(),(W,H)); return np.clip(q*dry*(1+.018*g[...,None]),0,1)
