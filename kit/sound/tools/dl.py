import json,urllib.request,urllib.parse,os,time,concurrent.futures as cf,hashlib
UA={'User-Agent':'asset-fetch/1.0 (game audio)'}
B=os.path.expanduser('~/gamesnobacon/sound')
# name: (item, filename substring)
W={
 # USC / Sunset Editorial (CC0)
 'st_stone':('Red_Library_Footsteps_2','R10-50'),'st_stone2':('Red_Library_Footsteps_2','R10-36'),
 'st_wood':('Red_Library_Footsteps_1','R10-09'),'st_wood2':('Red_Library_Footsteps_1','R10-21'),'st_wood3':('Red_Library_Footsteps_4','R22-31'),'st_wood4':('Red_Library_Footsteps_4','R19-07'),
 'st_metal':('Red_Library_Footsteps_4','R11-41'),'st_metal2':('Red_Library_Footsteps_2','R10-56'),
 'st_water':('Red_Library_Footsteps_2','R10-31'),'st_water2':('Red_Library_Footsteps_2','R10-46'),
 'st_gravel':('Red_Library_Footsteps_3','R11-03'),'st_pave':('GOLD_TAPE_16_17_18_Ambience','G18-05'),'st_room':('Red_Library_Footsteps_4','R17-19'),'st_boots':('Red_Library_Footsteps_3','R11-14'),
 'cl_fabric':('Red_Library_Foley_Props_2','R21-42'),'cl_heavy':('Red_Library_Foley_Props_2','R18-13'),'cl_heavy2':('Red_Library_Foley_Props_2','R18-14'),'cl_shake':('Red_Library_Foley_Props_3','R26-10'),
 'br_man':('Red_Library_Voices_Mixed','R17-51'),'br_heavy':('Red_Library_Voices_Men_1','R15-30'),'br_woman':('Red_Library_Voices_Women','R15-55'),
 'wa_lap':('GOLD_TAPE_53_54_Water','G54-31'),'wa_pier':('GOLD_TAPE_53_54_Water','G54-04'),'wa_hold':('GOLD_TAPE_53_54_Water','G54-30'),'wa_drip':('GOLD_TAPE_53_54_Water','G53-16'),
 'cr_ship':('Red_Library_Creaks','R28-03'),'cr_ship2':('GOLD_TAPE_27_Creaks','G27-11'),
 'wi_howl':('GOLD_TAPE_55_56_Weather-Wind','G55-07'),'wi_gust':('GOLD_TAPE_55_56_Weather-Wind','G55-11'),'wi_cold':('Red_Library_Nature_Wind','R27-28'),
 'th_far':('GOLD_TAPE_46_Thunderstorm_Rain','G46-08'),
 'rn_cement':('Red_Library_Nature_Rain','R22-23'),'rn_roofc':('Red_Library_Nature_Rain','R30-24'),'rn_down':('Red_Library_Nature_Rain','R23-32'),'rn_water':('Red_Library_Nature_Rain','R30-25-'),
 # radio aporee (Public Domain Mark)
 'rn_inside':('aporee_14501_16881','.flac'),'rn_tin':('aporee_66172_76498','.flac'),'rn_glass':('aporee_51783_60423','.flac'),'rn_toulon':('aporee_60048_68965','.flac'),'rn_cloud':('aporee_15018_27383','.mp3'),'rn_mexico':('aporee_28932_33317','.mp3'),
}
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=300)
src={}
def one(k):
    item,sub=W[k]
    r=json.load(get('https://archive.org/metadata/'+item))
    c=[f for f in r['files'] if sub.lower() in f['name'].lower() and f['name'].lower().endswith(('.flac','.mp3'))]
    c.sort(key=lambda f:not f['name'].lower().endswith('.flac'))
    if not c: print('MISSING',k); return
    f=c[0]; ext=f['name'].rsplit('.',1)[1].lower(); p=f'{B}/raw/{k}.{ext}'
    url=f"https://archive.org/download/{item}/{urllib.parse.quote(f['name'])}"
    if not os.path.exists(p):
        for t in range(3):
            try:
                d=get(url).read()
                if f.get('sha1') and hashlib.sha1(d).hexdigest()!=f['sha1']: raise Exception('hash')
                open(p,'wb').write(d); break
            except Exception as e: print(k,e); time.sleep(5)
    src[k]=dict(item=item,file=f['name'],url=url,sha1=f.get('sha1'),licence=r['metadata'].get('licenseurl'),creator=r['metadata'].get('creator'))
    print(k,os.path.getsize(p)//1024,'k',flush=True)
with cf.ThreadPoolExecutor(4) as ex: list(ex.map(one,W))
json.dump(src,open(B+'/licences/sources.json','w'),indent=1,sort_keys=True)
