import { badge } from './taxi-wheels.js'

const steel=0x87949d,aluminum=0xb7bec0,bright=0xe4f5fa,charcoal=0x10181c,vinyl=0x252b2e
const amber=0xff9722,red=0xea3917,rubber=0x080e12
const signs=[-1,1]

function plate(f,y,z,loc){
  f.box(0,y,z,.377,.194,.029,rubber,'trim')
  f.box(0,y,z+.013,.334,.172,.013,steel,'trim')
  f.face(0,y,z+.022,.311,.158,0xf2f0dc,'enamel',loc.plate)
  for(const s of signs)f.box(.129*s,y+.048,z+.026,.011,.009,.009,charcoal,'trim')
}

export function cabNose(f,loc,low) {
  // A mesh grille under the upper chrome line, inset between the lamps.
  f.box(0,.829,-.012,1.047,.229,.027,vinyl,'trim')
  f.face(0,.826,.003,.994,.189,0x9eaab2,'fares',loc.tailPlate)
  for(let j=0;j<5;j++) {
    const y=.753+j*.038
    f.box(0,y,.008,.957+j*.012,.017,.021,charcoal,'trim')
    f.face(0,y+.006,.02,.962+j*.011,.004,aluminum,'trim')
  }
  f.box(0,.936,.017,1.062,.029,.032,steel,'trim')
  f.box(0,.937,.032,1.062,.008,.021,bright,'trim')
  badge(f,0,.844,.051,.082,0xbfbfc4,'trim',18)
  badge(f,0,.844,.056,.068,charcoal)
  for(const s of signs){
    f.beam(0,.798,s*.047,.866,.061,.012,.014,bright,'trim')
    f.beam(0,.841,s*.038,.863,.062,.009,.015,aluminum,'trim')
    const x=s*.743
    f.box(x,.856,-.001,.437,.219,.041,charcoal,'trim')
    f.box(x,.858,.011,.404,.187,.039,steel,'trim')
    f.box(x,.856,.029,.387,.156,.018,0x394b57,'trim')
    for(const j of [-1,1]) {
      const u=x+j*.084
      badge(f,u,.858,.042,.075,aluminum)
      badge(f,u,.858,.049,.067,vinyl)
      badge(f,u,.858,.054,.061,j===s?bright:0xc8e6fc,'led')
      if(!low)for(let i=-3;i<=3;i++){
        const k=u+i*.014
        f.face(k,.853,.056,.003,.073-.004*i*i,0x97bdd4,'led')
      }
    }
    f.face(x,.943,.034,.381,.009,bright,'led')
    f.face(x,.864,.067,.942,.564,0xc3efff,'haze',[0,0,1,0,1,1,0,1])
    f.box(x+s*.179,.856,.042,.026,.125,.014,amber,'led')
    f.box(x,.564,-.009,.26,.151,.067,rubber,'trim')
    f.box(x,.563,.028,.224,.086,.016,vinyl,'trim')
    for(let j=-2;j<=2;j++)f.face(x+j*.041,.561,.041,.032,.047,j===0?0xffc18a:amber,'led')
    f.box(s*.914,.66,-.008,.074,.035,.026,steel,'trim')
    const lip=(x,y,v)=>f.p(x*s,y,v)
    const crease=[lip(.533,.943,.026),lip(.544,.943,.026),lip(.746,1.17,-.136),lip(.737,1.17,-.136)]
    if(s===-1)crease.reverse()
    f.quad('coach',0xc99743,...crease)
    f.face(x,.864,.069,1.368,.128,0xfffbd7,'haze',[0,0,1,0,1,1,0,1])
  }
  f.box(0,.479,-.004,1.049,.123,.026,charcoal,'trim')
  for(let i=0;i<3;i++)f.face(0,.441+i*.032,.011,.96,.009,steel,'trim')
  f.box(0,.379,-.034,1.355,.046,.047,charcoal,'trim')
  plate(f,.588,.043,loc)
}

export function cabRear(f,loc,smoked){
  const p=(x,t,z)=>f.p(x,1.216+t*.599,-.038-.092*t+z)
  function sheet(w,h,z,tint,key,uv=null){
    const a=.5-h/2,b=.5+h/2
    f.quad(key,tint,p(-w,a,z),p(w,a,z),p(w-.055,b,z),p(-w+.055,b,z),uv)
  }
  sheet(.912,1,.01,rubber,'trim')
  sheet(.871,.869,.017,0x8a969f,'glass',smoked)
  for(let i=0;i<8;i++){
    const t=.174+i*.091
    f.quad('trim',0x38404b,p(-.813,t,.021),p(.813,t,.021),p(.813,t+.006,.021),p(-.813,t+.006,.021))
  }
  f.beam(-.537,1.31,.057,1.298,-.012,.026,.017,charcoal,'trim')
  f.beam(.164,1.258,-.113,1.305,-.019,.026,.024,steel,'trim')
  f.box(0,1.844,-.114,1.828,.041,.179,vinyl,'trim')
  f.face(0,1.841,-.022,.517,.024,red,'led')
  f.box(0,1.089,-.041,1.409,.054,.086,charcoal,'trim')
  f.face(0,1.11,.005,1.402,.015,aluminum,'trim')
  f.face(0,.948,-.011,.701,.161,0xdfbb96,'fares',loc.fleet)
  plate(f,.711,.026,loc)
  f.box(0,.419,-.029,1.852,.082,.079,rubber,'trim')
  for(const s of signs) {
    const x=.872*s
    f.box(x,.872,-.014,.199,.593,.047,rubber,'trim')
    f.box(x,.864,.008,.162,.543,.029,0x692515,'trim')
    for(let i=0;i<12;i++){
      const h=.621+i*.044
      const lamp=i<3?amber:i<5?bright:red
      f.face(x,h,.027,.138,.034,lamp,'led')
    }
    f.face(x,.977,.036,.7,.7,0xff331a,'haze',[0,0,1,0,1,1,0,1])
    f.face(x*.794,.449,.013,.134,.028,red,'led')
    f.box(.778*s,.801,-.019,.008,.761,.027,rubber,'trim')
  }
}
