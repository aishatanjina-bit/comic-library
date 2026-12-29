import numpy as np; from PIL import Image
NX,NY,NZ=42,42,86; a=np.fromfile('/tmp/vol.bin',np.float32).reshape(NZ,NY,NX,6,3)
M=24.; q=np.sqrt(np.clip(a/M,0,1)); im=(q*255+.5).astype(np.uint8).transpose(3,0,1,2,4).reshape(6*NZ,NY*NX,3); Image.fromarray(im).save('public/hall/light.webp',lossless=True,quality=100,method=6)
