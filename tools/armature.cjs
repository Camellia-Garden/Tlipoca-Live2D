// Source for the arm rig. Author in PSD coordinates (+y down, +z towards us),
// export right-handed, metre-scale glTF. Each clip goes from rest to contact.
// Playing the track in reverse gives an uninterrupted release at any point.
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../production/model/ensemble');
const g={asset:{version:'2.0',generator:'Tlipoca • armature'},scene:0,scenes:[{nodes:[0]}],
  nodes:[{name:'Chest',children:[]}],materials:[],meshes:[],skins:[],animations:[],
  accessors:[],bufferViews:[],buffers:[]};
const bytes=[];
let offset=0;
function accessor(src,type,kind=5126,range=false){
  const data=kind===5126?Float32Array.from(src):Uint16Array.from(src);
  const n={VEC2:2,VEC3:3,VEC4:4,MAT4:16,SCALAR:1}[type];
  const a={bufferView:g.bufferViews.length,componentType:kind,count:data.length/n,type};
  if(range){
    a.min=Array(n).fill(Infinity);a.max=Array(n).fill(-Infinity);
    data.forEach((x,i)=>{const k=i%n;a.min[k]=Math.min(a.min[k],x);a.max[k]=Math.max(a.max[k],x)});
  }
  if(data.some(x=>!Number.isFinite(x)))throw Error('non-finite accessor');
  g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.byteLength});
  const pad=(4-data.byteLength%4)%4;
  bytes.push(Buffer.from(data.buffer),Buffer.alloc(pad));offset+=data.byteLength+pad;
  return g.accessors.push(a)-1;
}
const add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,s)=>a.map(v=>v*s),sub=(a,b)=>add(a,mul(b,-1));
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),unit=a=>mul(a,1/Math.hypot(...a));
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const swing=(a,b)=>unit([...cross(a,b),1+dot(a,b)]);
const id=[0,0,0,1],Y=[0,1,0];
function product([x,y,z,w],[a,b,c,d]){
  return [w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c];
}
const inv=([x,y,z,w])=>[-x,-y,-z,w];
const rotate=(q,v)=>product(product(q,[...v,0]),inv(q)).slice(0,3);
const axis=(n,r)=>[...mul(n,Math.sin(r/2)),Math.cos(r/2)];
const roll=r=>axis(Y,r),curl=r=>axis([1,0,0],-r),fan=r=>axis([0,0,1],-r);
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const xyz=([x,y,z])=>[x/1000,-y/1000,z/1000],quat=([x,y,z,w])=>[-x,y,-z,w];
const A=336,B=398,F=A+B;
const actions=[...new Set(Object.values(require('../production/model/ensemble/reactions.json')).flatMap(r=>[r.arm,r.detail]).filter(Boolean))];
const samples=40;
const timelines=accessor(Array.from({length:samples+1},(_,i)=>i/samples),'SCALAR',5126,true);
for(const name of actions)g.animations.push({name,samplers:[],channels:[]});
// Contact poses: relative to the moving shoulder, with the elbow biased out
// and below the wrist. Targets sharing a prop leave clearance for both cuffs.
function target(name,s){
  const left=s<0;
  switch(name){
    case 'stow':return target('blade',s);
    // Each pair defines the approach and contact end of a small performance.
    case 'pat':return left?null:[118,-249,537,1.12];
    case 'stroke':return left?null:[143,-183,551,1.15];
    case 'perch':return left?[-160,-67,354,1.51]:null;
    case 'offer':return left?[-120,-158,355,1.68]:null;
    case 'wipe':return left?null:[86,-107,365,1.87];
    case 'dab':return left?null:[36,-245,340,1.93];
    case 'catch':return left?[-29,112,343,2.07]:[-15,160,442,2.25];
    case 'cradle':return left?[-45,-2,358,2.15]:[-45,60,437,2.35];
    case 'hug':return left?[-29,68,371,2.36]:[-79,187,489,2.31];
    case 'shelter':return left?[-76,-67,346,2.04]:[-160,67,408,2.34];
    case 'bashful':return left?[-148,98,334,1.66]:[-117,18,306,2.13];
    case 'cat':return left?[-151,-18,345,2.21]:[-237,-34,428,2.45];
    case 'grip':return left?[-153,61,332,1.84]:null;
    case 'raise':return left?[-195,-96,360,1.79]:null;
    case 'cuff':return left?[-188,27,305,1.43]:null;
    case 'wave':return left?null:[155,-94,324,.18];
    case 'vow':return left?null:[-74,97,263,2.41];
    case 'blade':return left?[-83,467,346,1.52]:[56,134,445,1.47];
  }
}
// An open palm has a long metacarpal section, offset knuckles and an
// opposable thumb. Aim the palm first, then curl the digits individually.
function handPose(name,s,t,shoulder,bend,base,result){
  if(name==='shelter')name='hug';
  if(name==='raise')name='grip';
  if(name==='bashful'&&s<0)name='pinch';
  const left=s<0,holding=left&&['grip','pinch','cuff'].includes(name);
  const target={
    wave:[.12,-1,.21],vow:[-.70,-.62,.51],cat:left?[.58,-.48,.48]:[-.61,-.64,.39],bashful:[-.41,-.75,.29],
    hug:left?[.84,-.34,.54]:[-.84,-.33,.61],
    pat:[.91,-.22,.55],stroke:[.93,-.105,.52],
    perch:[-.57,-.76,.36],offer:[-.37,-.89,.32],
    wipe:[-.30,-.7,.42],dab:[-.54,-.85,.13],
    catch:[-.81*s,-.36,.67],cradle:[-.84*s,-.18,.48],
    pinch:left?[.32,-.85,.26]:[-.46,-.57,.56],
    grip:left?[.09,-.87,.32]:[-.73,-.46,.42],
    cuff:[.14,-.78,.38],blade:[],stow:[]
  }[name];
  if(name==='cat'){
    // Screen left reaches into the far cuff. Keep its palm outside the
    // rim, with only the fingertips turned down. The other hand cups
    // the kitten from below, then folds across it at the cheek.
    const guide=pathAt(left?[
      [0,.56,.4,.5],[.22,.94,.13,.21],[.348,.91,.57,-.094],
      [.49,.95,.25,.19],[.64,.88,-.04,.25],[.78,.81,-.12,.35],
      [.88,.77,-.04,-.17],[1,.66,.50,-.70]
    ]:[
      [0,-.64,.4,.48],[.19,-.51,.107,.66],[.285,-.49,.115,.69],
      [.38,-.44,.125,.72],[.49,-.45,.156,.735],[.57,-.52,.21,.67],
      [.65,-.655,.107,.59],[.743,-.739,-.045,.497],[.86,-.80,-.365,.37],[.935,-.72,-.45,-.16],[1,-.61,-.40,-.78]
    ],t);
    target.splice(0,3,...guide);
  }
  const casting=name==='blade'||name==='stow';
  const circle=name==='blade'&&!left?ease((t-.06)/.125)*ease((.59-t)/.09):0;
  if(casting){
    // Let the palm turn round the index finger. The elbow follows a
    // smaller displaced loop so it never has to draw the full circle.
    const phase=2*Math.PI*ease((t-.2)/.30)-Math.PI/2;
    const pull=name==='blade'?ease((t-.56)/.127)*ease((.90-t)/.16):0;
    let goal=left?[.72,.47,.68]:[
      -.78+.10*pull+(.66+.37*Math.cos(phase))*circle,
      -.54-.23*pull-(.43-.15*Math.sin(phase))*circle,
      .32+.145*pull+(.14+.28*Math.sin(phase))*circle];
    if(name==='blade'&&left){
      // Meet the lower end with a straight wrist. Keep the fingers
      // lined up with the forearm until the pole takes the load.
      const ready=ease((t-.10)/.25)*ease((.85-t)/.155);
      const fore=rotate(product(shoulder,bend),Y);
      goal=add(mul(goal,1-ready),mul(add(fore,[.12,.045,0]),ready));
    }
    target.splice(0,3,...goal);
  }
  let wrist=base;
  if(target&&t>0){
    const parent=product(shoulder,bend),world=product(parent,base);
    const goal=unit(target);
    const turn=swing(rotate(world,Y),goal);
    let aimed=product(turn,world);
    const across=rotate(aimed,[1,0,0]);
    const outward=name==='wave'||holding;
    const flat=unit(mul([-goal[1],goal[0],0],outward?1:-1));
    let angle=Math.atan2(dot(goal,cross(across,flat)),dot(across,flat));
    // The butterfly perch crosses +pi on the way up. Use the continuous
    // negative branch before weighting the twist, also on the way down.
    if(name==='perch'&&angle>0)angle-=2*Math.PI;
    const pet=name==='pat'||name==='stroke';
    // Keep the back of the hand in view through the entire stroke.
    const twist=axis(goal,pet?angle+.49:angle*(holding ? .58:name==='dab' ? .38:.66+.18*circle));
    aimed=product(inv(parent),product(twist,aimed));
    const amount=name==='cat'?ease((t-.045)/.23):name==='blade'&&left?ease((t-.14)/.27):
      casting?ease((t-.018)/(left ? .59 : name==='blade' ? .16 : .5)):ease((t-.08)/.91);
    const sign=dot(aimed,base)<0?-1:1;
    wrist=unit(add(mul(base,1-amount),mul(aimed,amount*sign)));
  }
  // Supinate as the supporting hand rises. Aim the palm at the
  // underside of the kitten, then turn inward for the final embrace.
  const cup=name==='cat'&&!left?ease((t-.038)/.184)*ease((.951-t)/.24):0;
  if(cup){
    const parent=product(shoulder,bend);
    const forward=rotate(product(parent,wrist),Y);
    const across=unit(cross([0,-1,.94],forward));
    const swingOnly=swing(Y,rotate(wrist,Y));
    const side=rotate(product(parent,swingOnly),[1,0,0]);
    const spin=Math.atan2(dot(forward,cross(side,across)),dot(side,across));
    const neutral=2*Math.atan2(wrist[1],wrist[3]);
    // Unwrap before easing so crossing the signed angle boundary cannot
    // reverse the wrist in the middle of the reach.
    const turn=Math.atan2(Math.sin(spin-neutral),Math.cos(spin-neutral));
    wrist=product(swingOnly,roll(neutral+turn*cup));
  }
  result.Wrist=wrist;
  const easeIn=ease((t-.02)/.86);
  const open=name==='wave',shy=name==='bashful';
  const fingers={
    perch:[.12,.45,.55,.63],offer:[.016,.53,.62,.69],
    wipe:[.39,.67,.72,.79],dab:[.18,.56,.67,.72],
    pat:[.2,.23,.27,.34],stroke:[.125,.205,.255,.33],
    catch:[.082,.12,.17,.22],cradle:[.24,.28,.31,.37]
  };
  const bends=fingers[name]??(holding&&name==='pinch'?[.32,.52,.63,.71]:holding?(name==='grip'?[.42,.57,.65,.74]:[.23,.42,.54,.63]):name==='cat'?[.31,.37,.43,.54]:shy?[.48,.55,.59,.65]:
    open?[.046,.068,.094,.19]:casting?[.87,.96,1.03,1.05]:
    name==='grip'?[.20,.31,.44,.5]:name==='hug'?[.12,.18,.24,.34]:[.092,.128,.18,.26]);
  for(let i=0;i<4;i++){
    const delay=(3-i)*.027;
    const f=ease((t-delay)/(name==='cat' ? .28 : .84));
    const receive=casting?ease(t/.17)*ease(((left ? .833 : .61)-t)/(left ? .088 : .12)):0;
    const loose=((.73+i*.052)*(1-f)+bends[i]*f)*(1-.66*receive);
    let grip=loose*(1-circle)+circle*[.012,.56,.73,.84][i];
    if(name==='cat'&&!left){
      // Unfold index first, keep the tips soft along the sleeve rim.
      // The outside fingers take the load before the palm rolls inward.
      const unfold=ease((t-.028-.014*i)/.163);
      const settle=ease((t-.548-.014*(3-i))/.19);
      const embrace=ease((t-.745-.011*(3-i))/.18);
      const flat=[.009,.016,.030,.052][i]+settle*[.032,.052,.075,.088][i];
      grip+=unfold*(1-embrace)*(flat-grip);
    }
    if(name==='blade'&&left){
      // The little finger hooks the pole first. Close the index last.
      const ready=ease((t-.215-.011*i)/.29);
      const close=ease((t-.609-.006*(3-i))/.075);
      const rest=.73+i*.052,palm=[.08,.12,.17,.208][i];
      grip=rest+(palm+(bends[i]-palm)*close-rest)*ready;
    }
    const spread=(i-1.5)*s*(.009+f*(open ? .089:['pat','stroke'].includes(name) ? .022:holding ? .046:.026+.022*cup));
    result['Finger'+i]=product(fan(spread),curl(grip*.85+.012));
    result['Middle'+i]=curl(grip*1.34+.045);
    result['Tip'+i]=curl(grip*.76+.03);
  }
  // Let the thumb fall away from the four fingers. Avoid pointing the
  // thumb straight down the viewing axis when the palm faces upwards.
  const reach=name==='blade'&&left?ease((t-.30)/.19)*ease((.704-t)/.084):0;
  const fork=holding&&name==='pinch' ? .66:holding ? .50:open ? .83:shy ? .42:.5-.20*cup+.32*reach;
  const tuck=holding ? .39:open ? .08:.21-.655*cup-.11*reach;
  const web=Math.max(easeIn,cup,reach);
  result.Thumb=product(fan(-s*(.26+(fork-.26)*web)),curl(.72+(tuck-.72)*web));
  const thumbFan=.96+((holding ? .83:open ? .22:.42)-.96)*easeIn;
  const thumbCurl=.74-.42*easeIn;
  result.ThumbTip=product(fan(s*(thumbFan+(.203-thumbFan)*cup)),curl(thumbCurl+(.20-thumbCurl)*cup));
}
// Shape-preserving cubic wrist paths in shoulder space. Zero slope at
// turning points lets the supporting cuff wait while the other hand dips.
function pathAt(keys,t){
  let i=0;
  while(i<keys.length-2&&keys[i+1][0]<t)i++;
  const a=keys[i],b=keys[i+1],h=b[0]-a[0],v=(t-a[0])/h;
  return [1,2,3].map(j=>{
    const slope=k=>(keys[k+1][j]-keys[k][j])/(keys[k+1][0]-keys[k][0]);
    const tangent=k=>{
      if(k===0||k===keys.length-1)return 0;
      const x=slope(k-1),y=slope(k);
      return x*y<=0?0:2*x*y/(x+y);
    };
    return a[j]+(b[j]-a[j])*ease(v)+h*v*(1-v)*((1-v)*tangent(i)-v*tangent(i+1));
  });
}
function pose(name,s,t){
  const goal=target(name,s);
  if(!goal)t=0;
  const [x,y,z,twist]=goal||[0,0,0,0];
  const k=Math.sin(Math.PI*t);
  // A reach goes forward first. Use an anatomical elbow pole rather than
  // rotating each sleeve through the centre of the chest.
  // The fingertips start under the other cuff. Lead the single-handed
  // reach outwards before the fingertips rise across the apron.
  const clear=['vow','wipe','dab','pat','stroke'].includes(name)?580*t*Math.exp(-t/.064):0;
  let wrist=[-s*87*(1-t)+t*x+s*(name==='blade'&&s<0?12:36)*k+clear,
    (651+3*s)*(1-t)+t*y+34*Math.sin(2*Math.PI*t),(222-29*s)*(1-t)+t*z+239*k];
  if(name==='cat'){
    wrist=pathAt(s<0?[
      [0,87,648,251],[.12,16,477,374],[.257,70,140,501],
      [.332,158,151,540],[.394,157,211,557],[.47,126,161,566],
      [.55,74,110,567],[.65,19,60,563],[.74,-31,24,497],[.83,-75,-12,378],[.9,-89,-54,298],[1,-59,-167,255]
    ]:[
      // The supporting hand presents the opening, yields on contact,
      // then lifts with the reaching hand until both palms take the load.
      [0,-87,654,193],[.12,30,431,352],[.219,139,281,392],
      [.323,83,222,426],[.394,50,247,462],[.50,29,218,514],
      [.57,-4,189,537],[.65,-68,164,560],[.74,-122,121,568],
      [.87,-188,51,557],[1,-221,-30,494]
    ],t);
  }
  if(name==='blade'){
    // The casting wrist describes one orbit before the finger curls.
    // Its endpoint leads directly into a reach through the centre.
    const theta=2*Math.PI*ease((t-.2)/.30)-Math.PI/2;
    const trace=[111+34*Math.cos(theta),75+69*Math.sin(theta),388+26*Math.sin(theta)];
    wrist=s<0?pathAt([
      // Wait below the right-hand orbit. Intercept the shaft once,
      // then pull the lower end down and left to counter the high grip.
      [0,87,648,251],[.165,85,627,264],[.30,75,541,313],
      [.44,96,364,392],[.55,137,223,442],[.612,157,181,458],
      [.672,140,213,475],[.778,52,338,446],[.875,-26,367,393],[1,x,y,z]
    ],t):t<=.5?pathAt([
      [0,-87,654,193],[.095,43,369,358],[.2,...trace],[.5,...trace]
    ],t):pathAt([
      [.50,111,6,362],[.56,81,70,398],[.61,55,79,417],
      [.714,211,-64,397],[.78,174,-29,393],[.878,51,143,469],
      [.94,70,112,420],[1,x,y,z]
    ],t);
  }
  if(name==='stow'){
    // Let the grip fall open on release without tracing the seal backwards.
    wrist=pathAt(s<0?[
      [0,87,648,251],[.38,25,523,370],[.74,74,339,402],[1,x,y,z]
    ]:[
      [0,-87,654,193],[.37,101,351,380],[.64,154,173,436],[1,x,y,z]
    ],t);
  }
  const radial=unit(wrist),len=Math.min(A+B-2,Math.hypot(...wrist));
  // Bring the elbow under the palm instead of folding the hand across
  // the wrist. Roll the forearm forwards as it clears the shoulder.
  const pet=['pat','stroke'].includes(name)?ease((t-.32)/.68):0;
  const pole=[s*(.055+.15*k+.355*t-1.27*pet),1,-.88+.77*t+.47*pet];
  if((name==='blade'||name==='stow')&&s<0){
    // Keep the elbow outside the lower grip. The forearm comes across
    // with the fingers rather than bending the wrist across the cuff.
    pole[0]-=.58*ease((t-.08)/.415);
    if(name==='blade')pole[0]-=.21*ease((t-.21)/.245)*ease((.75-t)/.185);
  }
  if(name==='blade'&&s>0){
    const wind=ease((t-.04)/.16)*ease((.96-t)/.29);
    pole[0]+=.15*wind+.29*ease((t-.551)/.144)*ease((.89-t)/.14);
    pole[2]+=.36*wind;
  }
  // Move the reaching elbow out before dipping into the other sleeve,
  // so the palm and forearm turn together without shifting the opening.
  if(name==='cat'&&s<0)pole[0]-=.61*ease((t-.09)/.21)*ease((.80-t)/.29);
  if(name==='cat'&&s>0){
    // A palm-up lift draws the elbow out, bringing the heel of the
    // hand into view instead of stacking it directly over the wrist.
    pole[0]+=(.76+.46*ease((.36-t)/.115))*ease((t-.05)/.167)*ease((.76-t)/.31);
  }
  if(name==='cat')pole[s<0?0:2]+=(s<0?.24:.43)*ease((t-.55)/.45);
  const down=unit(sub(pole,mul(radial,dot(radial,pole))));
  const along=(A*A-B*B+len*len)/(2*len);
  const elbow=add(mul(radial,along),mul(down,Math.sqrt(A*A-along*along)));
  const u=unit(elbow),v=unit(sub(mul(radial,len),elbow));
  const shoulder=swing(Y,u),bend=product(product(inv(shoulder),swing(u,v)),shoulder);
  const result={Upper:shoulder,Forearm:bend,offset:{}};
  const half=Math.acos(Math.min(1,bend[3])),hinge=unit(bend.slice(0,3));
  // Place the bend rings on a tangent arc. Keeping their centres at a
  // single point pinches the inside of the sleeve when the arm straightens.
  for(let i=1;i<8;i++){
    const f=i/8;
    result['Elbow'+i]=axis(hinge,2*half*f);
    const vLocal=rotate(bend,Y);
    const pos=add(mul(Y,A-86*(1-f)**2),mul(vLocal,86*f*f));
    result.offset['Elbow'+i]=xyz(pos);
  }

  const turn=s*(.58+(twist-.58)*ease(t));
  const wave=name==='wave'&&t>0;
  const reaching=(name==='grip'||name==='raise'||name==='pinch'||name==='bashful'||name==='cuff')&&s<0;
  const tilt=reaching ? .59 : (name==='hug'||name==='shelter') ? .46 : .23;
  const hand=product(product(curl(-.16*(1-t)-.30*k),roll(turn)),product(curl(-.06-.11*k),fan(s*(wave ? .29 : tilt)*t)));
  handPose(name,s,t,shoulder,bend,hand,result);
  return result;
}
for(const [name,color] of [['Pleats',[.94,.93,.94]],['Frill',[1,.61,.66]],['Skin',[1,.91,.88]],['Lining',[.30,.15,.16]],['Piping',[.46,.26,.3]]]){
  g.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],roughnessFactor:1,metallicFactor:0},doubleSided:true});
}
function arm(s){
  const label=s<0?'R':'L',root=[664+s*166,951,0];
  const bones={},centres=[],local={},joints=[],matrices=[];
  function joint(name,parent,pos){
    const centre=add(root,pos),[x,y,z]=xyz(centre);
    const i=joints.length;
    local[name]=i;centres[i]=pos;
    const node={name:name+'.'+label,translation:xyz(parent?sub(pos,centres[local[parent]]):centre)};
    bones[name]=g.nodes.push(node)-1;
    (g.nodes[parent?bones[parent]:0].children??=[]).push(bones[name]);
    joints.push(bones[name]);
    matrices.push(1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1);
    return i;
  }
  const upper=joint('Upper',null,[0,0,0]),fore=joint('Forearm','Upper',[0,A,0]);
  for(let i=1;i<8;i++)joint('Elbow'+i,'Upper',[0,A-86+21.5*i,0]);
  const hand=joint('Wrist','Forearm',[0,F,0]);
  const neutral=pose('',s,0);
  const mesh={weights:[1],extras:{targetNames:['Drape']},name:'Sleeve & hand.'+label,primitives:[]};
  const surfaces=g.materials.map(()=>({pos:[],norm:[],drape:[],drapeNormals:[],uv:[],idx:[],bones:[],weights:[]}));
  // Invert the neutral joint transforms once. The drape is a glTF morph
  // in bind space, so it moves with the skin even during the first lift.
  const rest=Object.keys(bones).map((name,i)=>{
    const q=i===upper?neutral.Upper:product(neutral.Upper,neutral[name]);
    const offset=neutral.offset[name];
    const rel=offset?[offset[0]*1000,-offset[1]*1000,offset[2]*1000]:centres[i];
    return {q,origin:add(root,rotate(neutral.Upper,rel))};
  });
  function drape(y,r,b,a,frill){
    // Measurements of the vertical sleeves in the 1352 x 1770 portrait.
    // The near (screen-left) panel overlaps the other across the apron.
    const t=Math.min(1,Math.max(0,(y-88)/(F-95)));
    const f=crease(a),c=Math.cos(a),z=Math.sin(a);
    const hanging=frill||y>F-11;
    const width=54+103*t,mid=664+s*(154-54*t)-7*t;
    const radius=hanging?width*r/142:width;
    const edge=37*z+14*Math.abs(z)+12*f-12*s*c;
    const span=radius*(1+(.005+.018*t)*f);
    const depth=(1-t)*18+t*(253-48*s)+(55+48*t)*z*(hanging?r/142:1);
    const x=mid+span*c;
    const h=y+951-109*t*t+(edge+6)*t**4;
    const position=[root[0]+(x-root[0])*(1-depth/5600),951+(h-951)*(1-depth/5600),depth];
    const {q,origin}=rest[b];
    const bind=add(add(root,centres[b]),rotate(inv(q),sub(position,origin)));
    const normal=rotate(inv(q),unit([c,-.16*t,z*(1+.54*t)]));
    return {bind,normal};
  }
  // A ring can carry two joint weights. The uncut surface passes through
  // seven corrective rotations around the elbow, even at full flexion.
  function loft(material,N,rows){
    const m=surfaces[material],start=m.pos.length/3;
    for(const [r,ring] of rows.entries())for(let j=0;j<=N;j++){
      const a=j/N*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);
      const [x,y,z,rx,rz,b,b2=b,w=0,slope=0]=ring(a,c,sn);
      const point=add(root,[x+rx*c,y,z+rz*sn]),normal=unit([c,slope,sn*rx/rz]);
      m.pos.push(...xyz(point));
      m.norm.push(...normal);
      if(material===2){
        m.drape.push(0,0,0);m.drapeNormals.push(0,0,0);
      }else{
        const shape=drape(ring.height,ring.radius,b,a,material!==0);
        m.drape.push(...xyz(sub(shape.bind,point)));
        m.drapeNormals.push(...sub([shape.normal[0],-shape.normal[1],shape.normal[2]],normal));
      }
      // Hand UVs encode distance along the palm or finger for joint shading.
      m.uv.push(j/N,material===2?(ring.finger??(y-F)/100):(y-F)/400);
      const influence=b===b2?0:w;
      m.bones.push(b,influence?b2:0,0,0);m.weights.push(1-influence,influence,0,0);
      const v=start+r*(N+1)+j;
      if(r&&j)m.idx.push(v-N-2,v-N-1,v-1,v-1,v-N-1,v);
    }
  }

  const crease=a=>Math.cos(9*a+.35*Math.sin(4*a));
  function sleeve(y,r,b,slope=0,flute=0,hem=0){
    const ring=a=>{
      const f=crease(a+.026*Math.sin(y*.007)),radius=r+flute*f;
      // The forearm hangs in a broad, flattened bell. A round cylinder
      // makes the frill look like a small tight tube in a frontal view.
      const aspect=1-.25*ease((y-A)/B);
      return [0,y+hem*f,0,radius,radius*aspect,b,b,0,slope];
    };
    return Object.assign(ring,{height:y,radius:r});
  }
  const tube=[sleeve(-18,58,upper),sleeve(80,61,upper,.05,1.2),sleeve(149,72,upper,.1,2),
    sleeve(A-86,84,upper,.09,2)];
  for(let j=1;j<8;j++)tube.push(sleeve(A-86+j*21.5,84+j*.75+3*Math.sin(j*Math.PI/8),local['Elbow'+j],0,1));
  tube.push(sleeve(A+86,90,fore,.10,2),
    sleeve(A+175,103,fore,.15,3),sleeve(F-159,116,fore,.17,4,1),
    sleeve(F-96,128,fore,.18,4,3),sleeve(F-44,138,fore,.18,5,6),sleeve(F-7,142,fore,.18,5,10));
  loft(0,72,tube);
  loft(4,72,[sleeve(F-9,142.8,fore,.18,5,10),sleeve(F-6,142.8,fore,.18,5,10)]);
  loft(1,72,[sleeve(F-42,110,fore,0,5),sleeve(F-9,119,fore,.19,7,3),
    sleeve(F+20,130,fore,.20,7,7),sleeve(F+55,142,fore,.24,8,8)]);
  loft(3,72,[sleeve(F-7,142,fore,0,5,10),sleeve(F-21,106,fore,0,5,4)]);
  loft(3,72,[sleeve(F+55,142,fore,0,8,8),sleeve(F+43,120,fore,0,8,5),
    sleeve(F+22,72,fore,0,6,1),sleeve(F+17,39,fore,0,4,1),sleeve(F+6,10,fore,0,1),sleeve(F+4,.02,fore)]);
  function skin(y,x,z,rx,rz,b,b2=b,w=0,slope=0){
    return ()=>[x,F+y,z,rx,rz,b,b2,w,slope];
  }
  // The soft heel narrows at the wrist. The palm thins toward the web,
  // and the little finger starts farther back than the middle finger.
  loft(2,36,[skin(-144,0,0,31,25,fore),skin(-64,0,0,25,21,fore),
    skin(-35,0,0,22,18,fore),skin(-22,0,0,22,18,fore,hand,.1),
    skin(-11,0,0,23,19,fore,hand,.27),skin(0,0,0,24,20,fore,hand,.5),
    skin(11,-s,0,25,19,fore,hand,.73),skin(23,-s*2,0,26,17,fore,hand,.9),
    skin(40,-s*3,-2,30,15,hand),
    skin(63,0,-1,32.5,13,hand),skin(77,0,0,32,11,hand),
    skin(86,-s*3,0,27,9,hand),skin(92,-s*6,0,16,6,hand),skin(94,-s*7,0,4,3,hand)]);
  for(let i=0;i<5;i++){
    const thumb=i===4,x=[-24,-8,8,23,-21][i]*s,y=[82,86,83,73,31][i];
    const len=[94,104,95,77,75][i],r=[8.6,8.75,8.25,7.5,10.6][i];
    const a=thumb?'Thumb':'Finger'+i,b=thumb?'ThumbTip':'Middle'+i;
    const j=joint(a,'Wrist',[x,F+y,0]),k=joint(b,a,[x,F+y+len*.45,0]);
    const l=thumb?k:joint('Tip'+i,b,[x,F+y+len*.76,0]);
    const ring=(t,size,h,h2=h,w=0,slope=0)=>Object.assign(skin(y+len*t,x,0,r*size,r*size*.92,h,h2,w,slope),{finger:2+t});
    loft(2,16,[ring(-.18,1.15,hand,j,.52),ring(-.02,1.08,j),ring(.19,.99,j),
      ring(.37,.90,j),ring(.445,.96,j,k,.48),ring(.52,.88,k),ring(.68,.78,k),
      ring(.76,.81,k,l,.50),ring(.84,.72,l),ring(.92,.68,l,l,0,-.08),
      ring(.966,.56,l,l,0,-.4),ring(.992,.31,l,l,0,-.75),ring(1,.02,l,l,0,-1)]);
  }
  for(const [material,m] of surfaces.entries()){
    const a={POSITION:accessor(m.pos,'VEC3',5126,true),NORMAL:accessor(m.norm,'VEC3'),
      TEXCOORD_0:accessor(m.uv,'VEC2'),JOINTS_0:accessor(m.bones,'VEC4',5123),WEIGHTS_0:accessor(m.weights,'VEC4')};
    const targets=[{POSITION:accessor(m.drape,'VEC3',5126,true),NORMAL:accessor(m.drapeNormals,'VEC3')}];
    mesh.primitives.push({material,attributes:a,indices:accessor(m.idx,'SCALAR',5123),targets});
  }
  const skinIndex=g.skins.push({joints,skeleton:bones.Upper,inverseBindMatrices:accessor(matrices,'MAT4')})-1;
  const meshNode=g.nodes.push({name:mesh.name,skin:skinIndex,mesh:g.meshes.push(mesh)-1})-1;
  g.scenes[0].nodes.push(meshNode);
  for(const name of Object.keys(bones)){
    const node=g.nodes[bones[name]];
    node.rotation=quat(neutral[name]);
    if(neutral.offset[name])node.translation=neutral.offset[name];
  }
  for(const clip of g.animations){
    // Short direction changes around the cuff and the finger orbit need
    // closer keys than the single-arc reaches.
    const steps=clip.name==='cat'?160:['blade','stow'].includes(clip.name)?120:samples;
    const clock=steps===samples?timelines:accessor(Array.from({length:steps+1},(_,i)=>i/steps),'SCALAR',5126,true);
    const poses=Array.from({length:steps+1},(_,i)=>pose(clip.name,s,i/steps));
    const drapeKeys=poses.map((_,i)=>target(clip.name,s)?1-ease(i/steps/(clip.name==='cat' ? .32 : clip.name==='blade'&&s>0 ? .21 : .55)):1);
    const sampler=clip.samplers.push({input:clock,output:accessor(drapeKeys,'SCALAR'),interpolation:'LINEAR'})-1;
    clip.channels.push({sampler,target:{path:'weights',node:meshNode}});
    for(const [key,node] of Object.entries(bones)){
      const rotations=poses.map(p=>quat(p[key]));
      for(let i=1;i<rotations.length;i++)if(dot(rotations[i],rotations[i-1])<0)rotations[i]=mul(rotations[i],-1);
      const sampler=clip.samplers.push({input:clock,output:accessor(rotations.flat(),'VEC4'),interpolation:'LINEAR'})-1;
      clip.channels.push({sampler,target:{path:'rotation',node}});
      if(neutral.offset[key]){
        const output=accessor(poses.flatMap(p=>p.offset[key]),'VEC3');
        const k=clip.samplers.push({input:clock,output,interpolation:'LINEAR'})-1;
        clip.channels.push({sampler:k,target:{path:'translation',node}});
      }
    }
  }
}
arm(-1);arm(1);
for(const mesh of g.meshes)for(const {attributes,indices,targets} of mesh.primitives){
  g.bufferViews[g.accessors[indices].bufferView].target=34963;
  for(const a of [...Object.values(attributes),...Object.values(targets[0])])g.bufferViews[g.accessors[a].bufferView].target=34962;
}
g.buffers.push({uri:'data:application/octet-stream;base64,'+Buffer.concat(bytes).toString('base64'),byteLength:offset});
fs.writeFileSync(path.join(dir,'Arms.gltf'),JSON.stringify(g)+'\n');
console.log(g.skins.map(s=>s.joints.length),actions,offset);
