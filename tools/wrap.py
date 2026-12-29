# python3 tools/wrap.py : wrap packed .bin files as text in JSON, so that people on a public link receive them too
import glob,base64,json,os
for p in glob.glob('public/models/*.bin')+glob.glob('public/cafe/*.bin'):
    json.dump({'gz':base64.b64encode(open(p,'rb').read()).decode()},open(p[:-4]+'.json','w')); os.remove(p); print(p)
