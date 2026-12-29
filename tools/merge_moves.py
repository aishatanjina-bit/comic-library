# Folds the root bone of each recorded movement into the pelvis, and drops bones our people do not have.
import json,base64,numpy as np
f='public/people/moves.json'; J=json.load(open(f)); keep={b['n'] for b in json.load(open('public/people/2.json'))['bones']}
def mul(a,b):
    ax,ay,az,aw=a.T; bx,by,bz,bw=b.T; return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],1)
for k,m in J.items():
    q=np.frombuffer(base64.b64decode(m['q']),'<i2').reshape(-1,4)/32767; at=0; Q={}
    for b,n in m['bones']: Q[b]=q[at:at+n]; at+=n
    if 'Root' not in Q: continue
    p=mul(np.broadcast_to(Q['Root'],(m['N'],4)) ,np.broadcast_to(Q['Pelvis'],(m['N'],4)));
    for i in range(1,len(p)):
        if (p[i]*p[i-1]).sum()<0: p[i]=-p[i]
    Q['Pelvis']=p; Q={b:v for b,v in Q.items() if b in keep}; print(k,p[0].round(3)); m['bones']=[[b,len(v)] for b,v in Q.items()]; m['q']=base64.b64encode(np.round(np.concatenate(list(Q.values()))*32767).astype('<i2').tobytes()).decode()
json.dump(J,open(f,'w'),separators=(',',':'))
