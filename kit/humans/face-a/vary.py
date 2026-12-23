import json,sys,os
base=os.path.expanduser('~/gamesnobacon/face-a/out/look/')
V=[('n',{}),('s',{'expr':'shock'})]
for n,k in V:
    k.update(out=base+n+'.png',res=1490,samples=160)
    json.dump([k],open(base+n+'.json','w'))
