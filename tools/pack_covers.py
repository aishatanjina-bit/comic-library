# python3 tools/pack_covers.py [folder] : the cover paintings (560 x 784 each) into public/art, with how light the lettering area is and a spine colour
import json,sys,cv2,numpy as np,colorsys
from PIL import Image
I=sys.argv[1] if len(sys.argv)>1 else '/home/claude/covers'; L=json.load(open('src/art/paintings.json')); sheet=np.zeros((-(-len(L)//16)*180,2048,3),np.uint8); P={}
for i,r in enumerate(L):
    f=cv2.imread(f'{I}/{r[0]}.png'); assert f is not None,r[0]; l=cv2.cvtColor(f,cv2.COLOR_BGR2GRAY)/255; r[1]='O'; r[2]=round(float(l[30:235].mean()),3); r[3]=round(float(l[690:].mean()),3)
    q=cv2.resize(f,(56,78),interpolation=cv2.INTER_AREA)[...,::-1].reshape(-1,3)/255.; h=np.array([colorsys.rgb_to_hsv(*p) for p in q]); w=h[:,1]*(h[:,2]>.12); a=h[:,0]*2*np.pi; H=(np.arctan2((np.sin(a)*w).sum(),(np.cos(a)*w).sum())/2/np.pi)%1; k=(i*7919%97)/97; S=min(.62,.2+float((h[:,1]*w).sum()/max(w.sum(),1e-3))*.7); V=.2+.2*k; H=(H+((i*31%11)-5)*.012)%1
    r[6:]=['#%02x%02x%02x'%tuple(int(255*c) for c in colorsys.hsv_to_rgb(H,S,V))]
    y,x=i//16*180,i%16*128; sheet[y:y+180,x:x+128]=cv2.resize(f,(128,180),interpolation=cv2.INTER_AREA); n,c=r[4],r[5]; P.setdefault(n,np.zeros((1568,1680,3),np.uint8))[c//3*784:c//3*784+784,c%3*560:c%3*560+560]=f
sv=lambda a,o,q:Image.fromarray(a[...,::-1]).save(o,quality=q,method=6)
for n,a in P.items(): sv(a,f'public/art/p{n}.webp',80)
sv(sheet,'public/art/sheet.webp',84); json.dump(L,open('src/art/paintings.json','w'),separators=(',',':')); print(len(L),len(P))
