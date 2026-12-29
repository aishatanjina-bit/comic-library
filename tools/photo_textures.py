# The hall's materials, cut from photographed CC0 surfaces (Poly Haven, ambientCG): python3 tools/photo_textures.py [folder]
# Every source is CC0. Colours are graded so the woods, marbles and plaster belong to one room.
import sys, glob, numpy as np, cv2
S=sys.argv[1] if len(sys.argv)>1 else '/tmp/ph/a'; O='public/hall/'
def load(pat): p=glob.glob(f'{S}/{pat}'); assert p,pat; return cv2.imread(p[0])[...,::-1].astype(np.float32)/255
lin=lambda a: np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); enc=lambda a: np.where(a<=.0031308,a*12.92,1.055*np.clip(a,1e-9,None)**(1/2.4)-.055)
def save(n,a,q=88): cv2.imwrite(O+n+'.jpg',(np.clip(a if a.ndim==2 else a[...,::-1],0,1)*255+.5).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,q])
def grade(a,rgb,contrast=1.,sat=1.,flat=0):
    """Move the picture to this average colour, keeping its own grain."""
    l=lin(a); 
    if flat: q=cv2.resize(l,(64,64),interpolation=cv2.INTER_AREA); q=cv2.GaussianBlur(np.tile(q,(3,3,1)),(0,0),64*flat); b=cv2.resize(q,(a.shape[1]*3,a.shape[0]*3),interpolation=cv2.INTER_LINEAR)[a.shape[0]:-a.shape[0],a.shape[1]:-a.shape[1]]; l=l/b*l.mean((0,1))
    m=l.mean((0,1)); r=l/m; g=r.mean(-1,keepdims=True); r=g+(r-g)*sat; r=np.clip(1+(r-1)*contrast,.03,6); return enc(r*lin(np.array(rgb,np.float32)/255))
rs=np.random.RandomState
# walnut with a real figure, browned like old library joinery; grain runs up the picture
w=np.rot90(load('walnut_veneer_02/1k/*diff*')); save('wood',grade(w,(104,71,49),1.25,1.1,.3)); n=np.rot90(load('walnut_veneer_02/1k/*nor_gl*')); n=np.stack([1-n[...,1],n[...,0],n[...,2]],-1) ; save('wood_n',n,86)
save('parquet',grade(load('herringbone_parquet/2k/*diff*') if glob.glob(S+'/herringbone_parquet/2k/*diff*') else load('herringbone_parquet/1k/*diff*'),(140,101,68),1.05,.9)); save('parquet_n',load('herringbone_parquet/1k/*nor_gl*'),86); save('parquet_r',load('herringbone_parquet/1k/*arm*')[...,1],84)
st=load('white_stucco/1k/*diff*'); save('plaster',grade(st,(226,219,206),1.2,.8),86); save('plaster_n',load('white_stucco/1k/*nor_gl*'),84)
# great floor, 2.4 m square: polished white slabs, small black diamonds
W=grade(load('Marble001/1K-JPG/*_Color.jpg'),(222,217,208),1.15,.8); B=grade(load('Marble006/1K-JPG/*_Color.jpg'),(40,39,41),.8,.5)
def soft(n,seed,s): a=np.fft.ifft2(np.fft.fft2(rs(seed).randn(n,n))*np.exp(-2*(np.pi*s)**2*(np.fft.fftfreq(n)[:,None]**2+np.fft.fftfreq(n)[None]**2))).real; return a/a.std()
def floor(n=2048,m=4):
    y,x=np.mgrid[0:n,0:n]/n*m; s=n//m; r=rs(5); out=np.zeros((n,n,3)); big=cv2.resize(W,(1400,1400),interpolation=cv2.INTER_CUBIC)
    for a in range(m):
        for b in range(m): i,j=r.randint(1400-s,size=2); out[a*s:a*s+s,b*s:b*s+s]=np.rot90(big[i:i+s,j:j+s],r.randint(4))*(.95+r.rand()*.07)*np.array([1,1-.004*r.rand(),1-.018*r.rand()])
    fx,fy=x%1,y%1; d=np.minimum(fx,1-fx)+np.minimum(fy,1-fy); k=(1/(1+np.exp((d-.17)*n/m*.9)))[...,None]; out=out*(1-k)+cv2.resize(np.tile(B,(2,2,1)),(n,n))*k; k=k[...,0]
    g=np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy)); line=np.exp(-(g*n/m/1.1)**2)*(1-k); dl=np.exp(-((d-.17)*n/m/1.4)**2); out*=1-.4*np.clip(line+dl*.7,0,1)[...,None]
    wear=np.clip(soft(n,9,60)*.12+soft(n,10,9)*.05+.5,0,1); return out,.09+.2*wear+.4*np.clip(line+dl,0,1)
f,g=floor(); save('floor',f); save('rough',g,84)
def aisle(n=1024):
    y,x=np.mgrid[0:n,0:n]/n*3.2; X=np.abs(x-1.6); k=((X>1.34)&(X<1.54))|(((y//1.6).astype(int)%2==0)&(X>.42)&(X<1.34))|(((y%1.6)<.09)&(X<=.42)); o=np.where(k[...,None],B,W*.98); e=np.zeros((n,n))
    for v in (.42,1.34,1.54): e=np.maximum(e,np.exp(-((X-v)/.003)**2))
    for v in (0,1.6,3.2): e=np.maximum(e,np.exp(-((y-v)/.003)**2)); 
    return o*(1-.45*e[...,None])
save('aisle',aisle()); save('step',grade(load('Marble018/1K-JPG/*_Color.jpg'),(214,206,194),1.3,.8))
p=load('plastered_wall/1k/*diff*'); save('paint',grade(p,(216,207,190),1.0,.7)); save('paint_n',load('plastered_wall/1k/*nor_gl*'),84)
# polished mahogany for table tops, and leathers
save('table',grade(load('wood_table_001/1k/*diff*'),(88,55,37),.7,.62,.35)); save('table_n',load('wood_table_001/1k/*nor_gl*'),84); save('table_r',load('wood_table_001/1k/*arm*')[...,1],84)
save('leather',grade(load('leather_red_02/1k/*col*'),(120,120,120),1.3,0)); save('leather_n',load('leather_red_02/1k/*nor_gl*'),86)
# the front of the building: ashlar, smooth limestone, pavement
a=load('stone_tile_wall/1k/*diff*'); save('ashlar',np.rot90(grade(a,(204,190,165),1.25,1.6))); n=np.rot90(load('stone_tile_wall/1k/*nor_gl*')); save('ashlar_n',np.stack([1-n[...,1],n[...,0],n[...,2]],-1),86); l=load('plastered_wall/1k/*diff*'); save('lime',grade(l,(210,197,174),1.6,1.)); save('pave',grade(load('large_grey_tiles/1k/*diff*'),(142,134,122),.85,.45)); save('pave_n',load('large_grey_tiles/1k/*nor_gl*'),84); save('pave_r',load('large_grey_tiles/1k/*arm*')[...,1],80)
