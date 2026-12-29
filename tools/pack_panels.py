# python3 tools/pack_panels.py : the painted panels of every comic, four to a file, and where each head is
import json,glob,os,numpy as np; from PIL import Image
I='/home/claude/comic-pages2/'; O='public/pages/'; os.makedirs(O,exist_ok=True); M={}
for m in sorted(glob.glob(I+'meta-*.json')):
    b=m.split('meta-')[1][:-5]; d=json.load(open(m))
    if len(d)<12: print('short',b,len(d)); continue
    M[b]=[d[str(i)] for i in range(12)]
    for k in range(3):
        o=f'{O}{b}-{k}.webp'; P=[f'{I}{b}-{i}.png' for i in range(4*k,4*k+4)]
        if os.path.exists(o) and os.path.getmtime(o)>max(map(os.path.getmtime,P)): continue
        J=[Image.open(p) for p in P]; im=Image.new('RGB',(884,sum(j.size[1] for j in J))); y=0
        for j in J: im.paste(j,(0,y)); y+=j.size[1]
        im.save(o,quality=74,method=5)
json.dump(M,open('src/art/panels.json','w'),separators=(',',':'),ensure_ascii=False); F=glob.glob(O+'*.webp'); print(len(M),'comics',len(F),'files',round(sum(map(os.path.getsize,F))/1e6,1),'MB')
