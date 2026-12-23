# Cut, clean, level and pack the CC0 sources into kit/sound assets. Run: venv/bin/python tools/edit.py
import numpy as np,subprocess,os,json,glob
from scipy.signal import stft,istft,butter,sosfiltfilt
B=os.path.expanduser('~/gamesnobacon/sound'); R=48000; OUT=B+'/out'; os.makedirs(OUT,exist_ok=True)
for f in glob.glob(OUT+'/*'): os.remove(f)
db=lambda x:20*np.log10(np.abs(x)+1e-12)
rms=lambda x:np.sqrt(np.mean(np.square(x))+1e-20)
def load(k,skip=0.0,end=None):
    p=glob.glob(f'{B}/raw/{k}.*')[0]
    d=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','2','-ar',str(R),'-'],capture_output=True,check=True).stdout
    x=np.frombuffer(d,np.float32).reshape(-1,2).astype(np.float64)
    return x[int(skip*R):None if end is None else int(end*R)]
def hp(x,f,lp=None):
    x=sosfiltfilt(butter(2,f,'highpass',fs=R,output='sos'),x,axis=0)
    if lp: x=sosfiltfilt(butter(2,lp,'lowpass',fs=R,output='sos'),x,axis=0)
    return x
def denoise(x,over=1.6,floor=0.12):
    # spectral gate: noise profile = quietest tenth of frames
    f,t,S=stft(x,R,nperseg=1024,noverlap=768); M=np.abs(S); e=M.sum(0)
    q=M[:,e<=np.percentile(e[e>e.max()*1e-4],8)]
    if q.shape[1]<4: return x
    n=np.median(q,1,keepdims=True)*1.4
    G=np.clip((M-over*n)/(M+1e-12),floor,1)
    k=np.ones(3)/3
    G=np.apply_along_axis(lambda r:np.convolve(r,k,'same'),1,G)
    return istft(S*G,R,nperseg=1024,noverlap=768)[1][:len(x)]
def fade(x,i=0.003,o=0.05):
    x=x.copy(); a=int(i*R); b=int(o*R)
    w=np.linspace(0,1,a); v=np.linspace(1,0,b)**2
    if x.ndim==2: w=w[:,None]; v=v[:,None]
    x[:a]*=w; x[-b:]*=v; return x
def short(x,w=0.05):
    n=int(w*R); c=np.cumsum(np.concatenate([[0],x**2])); return np.sqrt(np.maximum(c[n:]-c[:-n],0)/n)
def level(x,target=-20,peak=-3):
    g=10**(target/20)/(short(np.concatenate([x,np.zeros(int(.05*R))])).max()+1e-12)
    y=x*g; p=10**(peak/20)
    # soft knee on the few samples over the ceiling
    over=np.abs(y)>p*.7
    y[over]=np.sign(y[over])*(p*.7+p*.3*np.tanh((np.abs(y[over])-p*.7)/(p*.3)))
    return y
def onsets(x,gap=0.3,thr=-14):
    h=240; e=np.array([rms(x[i:i+2*h]) for i in range(0,len(x)-2*h,h)]); d=db(e)
    top=np.percentile(d,99); floor=np.percentile(d,10)
    out=[];i=0;g=int(gap*R/h)
    while i<len(d):
        if d[i]>max(top+thr,floor+9):
            j=i+int(np.argmax(d[i:i+20]))
            k=i
            while k>0 and d[k-1]>d[j]-22 and i-k<12: k-=1
            out.append((k*h,d[j],np.percentile(d[max(0,i-60):i+1],10))); i+=g
        else: i+=1
    return out
def hits(keys,n,length,gap=0.3,skip=2.6,f=70,lp=None,target=-20,thr=-14,clean=True,body=None):
    cand=[]
    for k in keys:
        x=load(k,skip).mean(1)
        x=hp(x,f,lp)
        if clean: x=denoise(x)
        if body:   # steps: cut the thump, lift the band that says what the floor is
            x=hp(hp(x,body[0]),body[0]); x=x+body[1]*hp(x,700,2800)
        on=onsets(x,gap,thr)
        for i,(s,pk,fl) in enumerate(on):
            s=max(0,s-int(.008*R)); e=min(len(x),s+int(length*R))
            if i+1<len(on): e=min(e,on[i+1][0]-int(.012*R))
            if e-s<int(min(.16,length*.6)*R): continue
            if (short(x[s:e],.01)>short(x[s:e],.01).max()*.1).sum()<.05*R: continue
            cand.append(dict(k=k,at=s/R+skip,x=x[s:e],pk=pk,snr=pk-fl))
    if len(cand)<n: print('  only',len(cand),keys)
    med=np.median([c['pk'] for c in cand])
    ok=[c for c in cand if abs(c['pk']-med)<6]
    if len(ok)<n: ok=cand
    ok.sort(key=lambda c:-(c['snr']+min(len(c['x'])/R,length)*20))
    pick=ok[:n]
    return [level(fade(c['x'],.004,min(.09,len(c['x'])/R*.4)),target) for c in pick],[(c['k'],round(c['at'],2),round(len(c['x'])/R,2)) for c in pick]
def events(keys,n,lo,hi,skip=2.6,f=60,target=-22,gap=.15,over=10,clean=True,voiced=True):
    # sustained sounds (breaths, creaks): spans that rise out of the floor and fall back
    cand=[]
    for k in keys:
        x=hp(load(k,skip).mean(1),f)
        if clean: x=denoise(x)
        h=480; d=db(np.array([rms(x[i:i+2*h]) for i in range(0,len(x)-2*h,h)]))
        fl=np.percentile(d,15); on=d>max(fl+over,np.percentile(d,98)-24); g=int(gap*R/h)
        i=0; spans=[]
        while i<len(on):
            if on[i]:
                j=i
                while j+1<len(on) and on[j+1:j+1+g].any(): j+=1
                spans.append((i,j+1)); i=j+1
            else: i+=1
        for a,b in spans:
            dur=(b-a)*h/R
            if dur<lo or dur>hi: continue
            a=max(0,a*h-int(.04*R)); b=min(len(x),b*h+int(.08*R)); q=x[a:b]
            e=short(x[a+int(.04*R):b-int(.08*R)],.02)
            if voiced and (e>e.max()*.15).mean()<.62: continue   # clicks and slates, not a breath
            S=np.abs(np.fft.rfft(q))[20:int(5000*len(q)/R)]
            flat=np.exp(np.log(S+1e-9).mean())/S.mean()
            cand.append(dict(k=k,at=a/R+skip,x=q,pk=db(short(q).max()),flat=flat))
    if len(cand)<n: print('  only',len(cand),keys)
    med=np.median([c['pk'] for c in cand]); cand.sort(key=lambda c:abs(c['pk']-med)-(c['flat']*20 if voiced else 0))
    pick=cand[:n]
    return [level(fade(c['x'],.03,min(.15,len(c['x'])/R*.3)),target) for c in pick],[(c['k'],round(c['at'],2),round(len(c['x'])/R,2)) for c in pick]
def enc(name,x,br):
    x=np.clip(x,-1,1).astype(np.float32); ch=1 if x.ndim==1 else 2
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac',str(ch),'-i','-','-c:a','aac','-b:a',br,'-movflags','+faststart',f'{OUT}/{name}.m4a'],input=x.tobytes(),check=True)
MAN={'loops':{},'sprites':{}}; CUTS={}
def sprite(name,parts,slot):
    y=np.zeros(int(slot*R)*len(parts))
    for i,p in enumerate(parts):
        a=i*int(slot*R)+int(.03*R); p=p[:int(slot*R)-int(.09*R)]
        y[a:a+len(p)]=fade(p,.003,.03)
    enc(name,y,'80k'); MAN['sprites'][name]=[len(parts),slot]
def steady(x,length,n=1):
    # start offsets of the n most even, non-overlapping windows
    h=R//2; m=x.mean(1) if x.ndim==2 else x
    d=db(np.array([rms(m[i:i+h]) for i in range(0,len(m)-h,h)]))
    w=int(length*2); med=np.median(d)
    sc=[(np.std(d[i:i+w])+0.5*(d[i:i+w].max()-med)+0.3*abs(d[i:i+w].mean()-med),i) for i in range(0,len(d)-w)]
    out=[]
    for s,i in sorted(sc):
        if all(abs(i-j)>=w for j in out): out.append(i)
        if len(out)==n: break
    while len(out)<n: out.append(sc[len(out)%len(sc)][1])
    return [x[i*h:i*h+int(length*R)] for i in out]
def loop(name,x,L,target=-26,X=2.0,br='112k'):
    # equal-power crossfade of the tail into the head, then pad both sides with wrap-around copies
    n=int(L*R); m=int(X*R); y=x[:n+m].copy(); t=np.linspace(0,np.pi/2,m)[:,None]
    head=y[:m]*np.sin(t)+y[n:n+m]*np.cos(t)
    body=np.concatenate([head,y[m:n]])
    body*=10**(target/20)/rms(body)
    p=np.abs(body).max()
    if p>.89: body=np.tanh(body/.7)*.7
    pad=R//2
    enc(name,np.concatenate([body[-pad:],body,body[:pad]]),br); MAN['loops'][name]=[0.5,L]
def two(a,b): return np.stack([a.mean(1),b.mean(1)],1)
def matched(a,b): return two(a,b*(rms(a)/rms(b)))

# ---- beds
L=26
g1,g2=steady(hp(load('rn_glass',5),2500),28,2)
d=hp(load('rn_down',2.6,29),90); w=hp(load('rn_water',2.6,58),90); c=hp(load('rn_cement',2.6,11.5),90)
w1,w2=steady(w,L+2,2)
def fit(a,n): return np.tile(a,(n//len(a)+2,1))[:n]
n=int((L+2)*R)
ce=fit(c,n); ce2=np.roll(ce,len(c)//2,0)
rc=hp(load('rn_roofc',3,84),90); r1,r2=steady(rc,L+2,2)
quay=two(fit(d,n)*.6+w1*.7+ce*.25, w2*.7+r1*.45+ce2*.25)
quay=matched(quay[:,:1].repeat(2,1),quay[:,1:].repeat(2,1))
sp=two(g1,g2); quay=quay+sp*(rms(quay)/rms(sp))*.45
loop('rain_open',quay,L,-24)
loop('rain_roof',hp(steady(load('rn_tin',5),L+2)[0],70),L,-24)
loop('rain_window',hp(steady(load('rn_glass',5),L+2)[0],90),L,-26)
a,b=steady(hp(load('wa_pier',4),60,9000),L+2,2); loop('water_lap',matched(a,b),L,-26)
a,b=steady(hp(load('wa_hold',4),40,7000),24+2,2); loop('water_hull',matched(a,b),24,-27,br='96k')
a,b=steady(hp(load('wi_gust',3),60,9000),L+2,2); loop('wind_gust',matched(a,b),L,-27,br='96k')
a,b=steady(hp(load('wi_howl',3),60,8000),24+2,2); loop('wind_howl',matched(a,b),24,-28,br='96k')

loop('gutter',steady(hp(load('wa_gutter',3),250,9000),20+2)[0],20,-28,br='96k')

# ---- footsteps and bodies
def pack(name,parts_cuts,slot):
    parts,cuts=parts_cuts; sprite(name,parts,slot); CUTS[name]=cuts
pack('step_stone',hits(['st_stone','st_stone2'],10,.36,target=-18,body=(200,.3)),.45)
pack('step_wood',hits(['st_wood','st_wood2'],10,.4,target=-18,body=(230,2.5)),.5)
pack('step_metal',hits(['st_metal2','st_metal'],10,.55,gap=.38,target=-18,body=(220,.3)),.65)
pack('step_water',hits(['st_water','st_water2'],10,.45,gap=.36,target=-19),.55)
pack('step_boot',hits(['st_boots','st_pave'],10,.36,target=-19,skip=3.2,body=(250,1.5)),.45)
pack('step_gravel',hits(['st_gravel','st_room'],8,.38,target=-20,body=(250,0)),.48)
pack('cloth',hits(['cl_heavy','cl_heavy2'],10,.55,gap=.6,f=180,target=-24,thr=-12),.65)
pack('breath',events(['br_man','br_woman','br_heavy'],6,.35,1.8,f=120,target=-24,over=8),1.9)
pack('creak',events(['cr_ship2','wa_hold'] if False else ['cr_ship2','cr_ship'],8,.35,1.9,target=-20,over=9,voiced=False),2.0)
def drops(key,n,f=600,length=.14,target=-24):
    # single raindrops: the sharpest spikes that stand clear of the steady rain around them
    from scipy.ndimage import median_filter
    x=hp(load(key,3).mean(1),f); h=96
    e=np.array([rms(x[i:i+h]) for i in range(0,len(x)-h,h)])
    q=e/(median_filter(e,101)+1e-9); pick=[]
    for i in np.argsort(-q):
        if i<5 or i>len(e)-int(length*R/h)-2 or any(abs(i-j)<200 for j in pick): continue
        pick.append(i)
        if len(pick)==n: break
    out=[]
    for i in pick:
        a=i*h-int(.004*R); c=x[a:a+int(length*R)].copy(); t=np.arange(len(c))/R
        c*=np.exp(-np.maximum(0,t-.012)/.03)
        out.append(level(fade(c,.002,.04),target,-6))
    return out,[(key,round(i*h/R+3,2),length) for i in pick]
pack('drop_tin',drops('rn_tin',12),.2)
pack('drop_glass',drops('rn_glass',12),.2)
pack('drop_stone',drops('rn_cloud',12,900),.2)
pack('bell',events(['bl_buoy'],5,.3,3.0,skip=1,f=200,target=-22,over=9,voiced=False),3.1)
pack('drip',hits(['wa_drip'],10,.4,gap=.35,f=250,target=-22),.5)
json.dump(dict(man=MAN,cuts=CUTS),open(OUT+'/manifest.json','w'))

# ---- measure what the browser will get
def dec(p):
    d=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','2','-ar',str(R),'-'],capture_output=True,check=True).stdout
    return np.frombuffer(d,np.float32).reshape(-1,2)
def lufs(p):
    e=subprocess.run(['ffmpeg','-nostats','-i',p,'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
    return float(e.split('Integrated loudness:')[1].split('I:')[1].split('LUFS')[0])
tot=0
print(f"{'file':13s} {'kB':>5s} {'LUFS':>6s} {'peak':>6s} {'clip':>4s} {'L-R dB':>6s} seam(x median step) / step spread dB, centroid Hz")
for p in sorted(glob.glob(OUT+'/*.m4a')):
    k=os.path.basename(p)[:-4]; x=dec(p); tot+=os.path.getsize(p)
    ch=np.sqrt((x.astype(np.float64)**2).mean(0))
    s=f"{k:13s} {os.path.getsize(p)//1024:5d} {lufs(p):6.1f} {db(np.abs(x).max()):6.1f} {int((np.abs(x)>.999).sum()):4d} {db(ch[0])-db(ch[1]):6.2f}"
    if k in MAN['loops']:
        a,L=MAN['loops'][k]; i=int(a*R); j=i+int(L*R)
        st=np.abs(np.diff(x[i:j],axis=0)).max(1); med=np.percentile(st,99)
        s+=f"  seam {np.abs(x[i]-x[j-1]).max()/(med+1e-9):.2f} of p99 step"
    else:
        c,sl=MAN['sprites'][k]; m=x.mean(1); pk=[];cen=[]
        for i in range(c):
            q=m[int(i*sl*R):int((i+1)*sl*R)]; pk.append(db(short(q).max()))
            S=np.abs(np.fft.rfft(q))**2; f=np.fft.rfftfreq(len(q),1/R); cen.append((S*f).sum()/S.sum())
        s+=f"  n={c} spread {max(pk)-min(pk):.1f} centroid {np.median(cen):.0f}"
    print(s)
print('total kB',tot//1024)
