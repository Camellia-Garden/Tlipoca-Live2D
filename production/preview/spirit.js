// One persistent contour, ribbon and facial rig. All measurements below are
// in the original portrait's local units. The tail follows the hand with a lag.
const spiritEase=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
export function spiritPose(scene,body,head,home,reactions){
  const cues=scene.layers;
  const rest=Math.max(0,1-cues.reduce((v,item)=>v+item.mix,0));
  const phases=cues.map(item=>[item.mix,trajectory(item,scene,body,head,home,reactions)]);
  if(rest>.000001)phases.push([rest,trajectory({},scene,body,head,home,reactions)]);
  if(phases.length===1)return shelter(phases[0][1],body,scene);
  // Move a single silhouette along the blended trajectory. Releasing the
  // tail and grabbing it again never duplicates the ghost or its ribbon.
  const avg=get=>phases.reduce((v,[w,p])=>v+w*get(p),0);
  const state={};
  for(const k of Object.keys(phases[0][1]))if(!['weight','tail'].includes(k))state[k]=avg(p=>p[k]);
  state.weight=k=>avg(p=>p.weight(k));
  state.tail=[0,1].map(i=>avg(p=>p.tail[i]));
  // Route the flight to the sleeping spot around the side of the head.
  // Pairwise offsets keep the trajectory continuous even on a third click.
  for(const [w,p] of phases)for(const [v,q] of phases){
    if(!p.perch||q.perch)continue;
    const turn=w*v*p.perch;
    if(!turn)continue;
    const side=1-2*spiritEase(q.grip*1.5);
    const distance=1.48-.82*Math.min(1,Math.abs(q.x-p.x)/504);
    state.x+=side*turn*1050*distance;
    state.y-=turn*520;
  }
  // When changing grasps, retain the overlap until the hand has cleared
  // the companion instead of sweeping a clip line through the fingers.
  state.contact-=.14*state.hug*(1-state.hug);
  const centre=avg(p=>p.x),variance=avg(p=>(p.x-centre)**2);
  state.y+=Math.min(82,variance*.00029)*(1-state.perch);
  return shelter(state,body,scene);
}
// Route behind the moving shoulder ONLY through open space to its right.
// On a direct handoff the companion retraces that arc before the next catch.
function shelter(p,body,{arms,reaper}){
  const {hide,t}=p;
  const h=hide*spiritEase((p.blade-.59)/.41);
  p.behind=p.blade>.58&&hide>0;
  if(hide>0){
    const outside=hide*spiritEase(p.blade/.56);
    // Peek under the shaft, following the upper grip as the scythe rocks.
    // The cape extends farther than the puff sleeve. Tuck the tail behind
    // each silhouette, then lean out as the hand moves away to stow it.
    const {gx,gy}=arms[1];
    const tuck=spiritEase((1080-gy)/118),release=spiritEase((gx-864)/98);
    const [x,y]=body.point((reaper?1051-15*tuck:999-13*tuck)+49*release,
      reaper?1002-41*tuck:1039-63*tuck);
    const shake=(.73+.27*Math.sin(5*t))*(7*Math.sin(43*t)+4*Math.sin(57*t));
    p.x+=(1214-p.x)*outside+(x-1214+shake)*h;
    p.y+=(925-p.y)*outside+(y-925+5*Math.sin(35*t))*h+72*Math.sin(Math.PI*h);
    p.rotation+=h*(.5+.056*Math.sin(43*t))-.42*Math.sin(Math.PI*h);
    p.tail[0]+=h*(-70+15*Math.sin(31*t));
    p.tail[1]-=h*105;
  }
  return p;
}
function trajectory(layer,scene,body,head,home,reactions){
  const {arms,time:t,dx,dy,blink}=scene;
  const {name,amount:a=0,beat=0,elapsed=0}=layer;
  const {gesture,ghost,arm}=reactions[name]||{};
  const mix=(v,w,f)=>v+(w-v)*f;
  const [gx,gy]=home,sin=Math.sin;
  const mood=gesture==='pat'?spiritEase((a-.68)/.32)*spiritEase((elapsed-1.9)/.48):spiritEase((a-.04)/.82);
  const settle=name==='Fluster'?spiritEase((elapsed-3.1)/1.45):0;
  const ramp=(start,span)=>spiritEase((elapsed-start)/span);
  const recoil=ramp(4.61,.34),scared=ghost==='fright'?recoil*spiritEase(a/.63):0;
  const hide=ghost==='fright'?ramp(5.25,.52)*spiritEase((a-.21)/.53):0;
  // The handle disappears at .57 on the return. Wait another beat, then
  // take one breath on the way home. A held pose has no running timer.
  const settleFear=ghost==='fright'?spiritEase((.54-a)/.22):0;
  const relief=recoil*settleFear*spiritEase(a/.10);
  const breath=spiritEase((.40-a)/.385);
  const delight=ramp(4.42,.82)*(1-ramp(6.89,.82))+ramp(8.32,.82);
  const nod=ramp(1.22,.64)*(1-ramp(2.13,.7))+.72*ramp(4.18,.53)*(1-ramp(4.94,.71));
  const weight=k=>{
    if(ghost==='adoring')return mood*(k==='shine'?1-delight:k==='content'?delight:0);
    if(ghost==='pledge')return mood*(k==='content'?nod:k==='pledge'?1:0);
    if(ghost==='fright'){
      if(k==='relief')return relief;
      if(k==='exhale')return relief*breath;
      return scared*(1-settleFear)*(k==='surprised'?1-hide:k==='fright'?hide:0);
    }
    return mood*((ghost===k?1-settle:0)+(k==='content'?settle:0));
  };
  const pat=gesture==='pat',caught=gesture==='catch';
  const hug=gesture==='hug',grip=gesture==='grip'||gesture==='pinch',cuff=gesture==='cuff',nap=ghost==='dozy';
  const f=a,travel=ghost==='fright'?0:sin(Math.PI*f);
  const wave=sin(3.4*t);
  const proud=weight('proud'),tear=weight('teary');
  const [left,right]=arms;
  let [x,y]=[gx+dx,gy+dy];
  let end=[x,y],size=1,tilt=0;
  const shy=weight('shyGhost'),dizzy=weight('dizzy'),puff=weight('puffed'),dozy=weight('dozy');
  if(hug){
    end=body.point((left.wx+right.wx)/2+28,(left.wy+right.wy)/2-193);
    size=1.53;tilt=.18+.045*wave+.091*dizzy*sin(8*t)+.024*puff*sin(23*t);
    if(arm==='shelter'){
      // Seat the ghost over the lips, well below the lower eye in split mode.
      // Only the final approach is head-relative. The forearms carry the tail.
      const cheek=head.point(name==='Sulky'?611:642,709);
      const close=spiritEase((a-.63)/.37);
      end=end.map((p,i)=>mix(p,cheek[i],close));
      size=1.43;tilt+=.12*puff;
    }
  }else if(pat){
    const touch=spiritEase((a-.82)/.18)*spiritEase((beat-.2)/.7)*spiritEase(((layer.mix??1)-.74)/.26);
    const [px,py]=body.point(right.fx-20,right.fy+101);
    end=[mix(1182,px,touch),mix(790+8*wave+74*spiritEase((1-a)/.19),py,touch)];
    tilt=-.11+.11*beat;size=1.01;
  }else if(caught){
    const bounce=spiritEase((elapsed-2.14)/.53)*spiritEase((3.33-elapsed)/.66);
    const centre=body.point((left.wx+right.wx)/2+11,(left.wy+right.wy)/2-132);
    const lock=spiritEase((a-.45)/.53);
    end=[mix(862,centre[0],lock)+29*bounce,mix(588,centre[1],lock)-77*bounce];
    size=1.16;tilt=-.32*bounce+.08*wave;
  }else if(grip||cuff){
    end=body.point(left.gx-(grip?94:54),left.gy-(grip?262:242));
    tilt=-.23+.087*wave+.17*beat;
    size=grip?1.07:1.12;
    if(arm==='bashful'){end[0]+=24;end[1]-=20;tilt+=.29;size=1.13}
  }else if(nap){
    end=head.point(679,86);size=.82;tilt=.06*wave;
  }else if(ghost==='fright'){
    const jump=Math.sin(Math.PI*recoil);
    end=[gx-14*recoil-18*jump,gy+138*recoil-74*jump];
    tilt=.26*jump-.13*recoil;size=1+.105*jump-.08*hide;
  }else if(ghost==='adoring'){
    // Watch the cat being raised, then bob in for a closer look.
    end=[gx-27-72*delight+18*wave,gy-102+56*delight+31*sin(2.82*t)];
    tilt=-.22-.24*delight+.093*wave;size=1+.065*delight;
  }else if(ghost==='pledge'){
    end=[gx-42-32*nod,gy-55+94*nod+11*wave];
    tilt=-.32*nod+.067*wave;size=1+.068*nod;
  }else if(name){
    end=[gx-(name==='Victory'?44:name==='Reach'?-8:20)+12*weight('nervous')*sin(27*t),gy-36+13*wave];
    end[1]+=tear*(18+7*sin(7*t))-proud*(74+13*wave);
    tilt=-.31*shy-.25*proud+.105*wave+.075*weight('surprised')*sin(12*t);
  }
  x=mix(x,end[0],f);
  // Approach the hands at chest height. The target follows the hand
  // only near arrival, so a descending wrist cannot drag the ghost away.
  if(grip||cuff||hug){
    const join=spiritEase((f-.36)/.62);
    const chest=body.point(664,hug?884:856);
    y=mix(y,mix(chest[1],end[1],join),f)+travel*(hug?26:49);
    x+=travel*(hug?45:28);
  }else{
    y=mix(y,end[1],f)+(nap?-71:caught?-108:26)*travel;
    if(nap)x+=travel*133;
  }
  // Rise a little on the inhale, soften and sink on the exhale. The tail
  // follows the body instead of sharing the same squash and stretch.
  // Pass over the raised hand on the way to the pinching fingers.
  const pass=arm==='bashful'?spiritEase((a-.25)/.28)*spiritEase((.88-a)/.20):0;
  y-=108*pass;
  y+=relief*(-47+124*breath);
  const rotation=f*tilt+.036*sin(2.2*t)+relief*(.19*breath-.075),scale=mix(1,size,f);
  const squeeze=.105*travel-(pat ? .064*beat:0)+.10*dizzy*sin(8.2*t)+.065*puff+relief*(.055-.135*breath);
  const sx=scale*(1-squeeze),sy=scale*(1+squeeze*.72-.33*dozy);
  const c=Math.cos(rotation),s=Math.sin(rotation);
  const relative=([px,py])=>[((px-x)*c+(py-y)*s)/sx,((py-y)*c-(px-x)*s)/sy];
  const lock=spiritEase((a-.72)/.24);
  const tail=[11+25*sin(2.92*t-.75)+travel*37,265+9*sin(3*t-.5)];
  tail[0]+=relief*(27-52*breath);
  tail[1]-=relief*26*Math.sin(breath*Math.PI);
  const held=grip||cuff?body.point(left.gx+9,left.gy+4):body.point(right.gx-12,right.gy+20);
  const [tx,ty]=relative(held);
  if(grip||cuff||hug||caught){
    tail[0]=mix(tail[0],Math.min(160,Math.max(-160,tx)),lock);tail[1]=mix(tail[1],Math.min(308,Math.max(65,ty)),lock);
  }
  // Curl the tip up over the approaching bell, then settle into the
  // supporting palm. The tip retraces this arc when the hands open.
  if(hug)tail[1]-=104*spiritEase((a-.34)/.28)*spiritEase((.96-a)/.16);
  tail[1]-=90*pass;
  tail[0]=mix(tail[0],90,dozy);tail[1]=mix(tail[1],116,dozy);
  // Texture-space cut line for the fingers. Keep the face protected
  // even when interrupting the pickup with another gesture.
  const contact=caught?1-.57*spiritEase((f-.5)/.4):hug?1-.68*spiritEase((f-.3)/.32):
    grip||cuff?1-.44*spiritEase((f-.53)/.25):1;
  return {x,y,sx,sy,rotation,tail,hide,blade:Number(ghost==='fright'),blink,t,shy,dizzy,puff,dozy,weight,travel,contact,
    perch:nap?f:0,hug:hug?mood:0,grip:grip||cuff?mood:0};
}

export function spiritSurface(){
  const surface=document.createElement('canvas');
  surface.width=480;surface.height=640;
  const g=surface.getContext('2d');
  const ink='#594f54';
  function path(d,fill,stroke=ink,width=3){
    const p=new Path2D(d);if(fill){g.fillStyle=fill;g.fill(p)}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke(p)}
  }
  function oval(x,y,w,h,color,angle=0){
    g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,angle,0,Math.PI*2);g.fill();
  }
  return state=>{
    const {t,weight,shy,dizzy,puff,dozy,hug,grip,travel,blink}=state;
    const [x,y]=state.tail;
    const proud=weight('proud'),tear=weight('teary');
    const shine=weight('shine'),content=weight('content'),gloom=weight('gloom'),
      surprise=weight('surprised'),squint=weight('squint'),nervous=weight('nervous');
    // Normalize by this pose's contribution so blending out into another
    // gesture fades the puff in place rather than running it backwards.
    const relief=weight('relief'),breath=relief?weight('exhale')/relief:0;
    g.resetTransform();g.clearRect(0,0,480,640);g.translate(240,216);g.scale(1.25,1.25);
    g.lineJoin=g.lineCap='round';
    const bob=Math.sin(t*3.4),lag=Math.sin(2.92*t-1.4);
    const r=116+5*bob*puff,base=99+9*hug;
    const bend=1-1.75*hug-.33*grip;
    const a=76*bend+13*lag;
    // Two curves on the far and near sides share the exact same free tip.
    // Split the upper curves near their midpoints. Round out the cheeks as
    // the angry face forms without changing the points at the forehead.
    const cheek=22*puff;
    const body='M-115 5 C'+(-115-cheek)+' -30 '+(-102.25-cheek)+' -60.75 -80.25 -82.75 '+
      'C-58.25 -104.75 -27 -118 10 -118 C45 -118 '+(42.5+r*.25)+' -105.25 '+(31.25+r*.5)+' -83.25 '+
      'C'+(20+r*.75+cheek)+' -61.75 '+(r+cheek)+' -30 '+r+' 7 '+
      'C'+r+' '+(base+21)+' '+(x+74+18*bend)+' '+(y-54)+' '+x+' '+y+
      ' C'+(x+a)+' '+(y-109+50*dozy)+' -115 '+(base+36)+' -115 5Z';
    const fill=g.createLinearGradient(-20,-94,56,268);
    fill.addColorStop(0,'#fff');fill.addColorStop(.32,'#fcfbfb');
    fill.addColorStop(.58,'#eceae9');fill.addColorStop(.91,'#b3aaa8');fill.addColorStop(1,'#897f80');
    path(body,fill,ink,3.1);
    g.save();g.clip(new Path2D(body));
    const fear=weight('fright'),pledge=weight('pledge');
    if(gloom||fear){
      const dim=g.createLinearGradient(0,-117,0,31);
      dim.addColorStop(0,'#615666');dim.addColorStop(1,'#77687800');
      g.globalAlpha=gloom+.54*fear;g.fillStyle=dim;g.fillRect(-120,-130,240,165);g.globalAlpha=1;
    }
    g.restore();
    if(pledge){
      g.save();g.globalAlpha=pledge;
      const paw=g.createLinearGradient(0,21,0,83);
      paw.addColorStop(0,'white');paw.addColorStop(1,'#e4dede');
      for(const d of [1,-1]){
        g.save();g.translate(-17+d*(72-45*pledge),77-27*pledge+3*bob);
        g.scale(d*pledge,pledge);g.rotate(-.26);
        path('M37 4 Q18 -11 -6 -22 C-36 -34 -43 -9 -31 6 Q-15 24 23 22',paw,'#bca9ac',3.1);
        g.restore();
      }
      g.restore();
    }
    // Two little forepaws tucked into the puffed body in portrait 3183.
    if(puff){
      for(const side of [-1,1]){
        g.save();g.translate(side<0?-100:42,(side<0?32:55)+5*bob*side);g.rotate(-.31+.06*lag);
        g.scale(puff,puff);g.globalAlpha=puff;
        const paw=g.createLinearGradient(0,-9,0,30);
        paw.addColorStop(0,'#f8f7f600');paw.addColorStop(.5,'#f9f8f7');paw.addColorStop(1,'#eeeae9');
        path('M-18 -8 C-50 29 -26 47 15 17 Q28 9 30 -1',paw,'#a8999a',2.6);
        g.restore();
      }
    }
    g.save();
    const bow=.51+.44*hug+.28*weight('content')*(1-hug)+.16*proud-.11*tear+.15*grip+.064*bob+.08*travel;
    g.translate(103*Math.sin(bow),-104*Math.cos(bow));g.rotate(bow+.09*lag);
    path('M0 -6 Q-22 -24 -39 -22 Q-47 -9 -36 12 Q-20 14 0 5 Q21 16 37 12 Q48 -5 39 -23 Q17 -24 0 -6Z','#f6d6d8','#bd9297',2.6);
    path('M-6 -7 Q0 -10 6 -6 L7 6 Q-1 10 -7 6Z','#f3bdc3','#bc878b',2.3);
    g.restore();
    g.save();g.translate(-26+26*hug+32*grip+13*shy+77*fear,-35+6*hug+14*dozy+8*grip+7*fear);
    g.rotate(.04-.08*hug+.15*shy+.058*relief);
    if(puff||shy){
      g.globalAlpha=puff;
      oval(0,-8,36,9,'#e6dcdf',.03);
      g.globalAlpha=shy;
      oval(0,-8,36,9,'#f5d6d8',.03);
    }
    g.globalAlpha=Math.min(1,hug+shy+.57*tear+.34*proud+.35*shine+.42*surprise)*Math.max(0,1-puff-shy);
    for(const dir of [-1,1])oval(dir*66,29,17,6,'#f6c7ce');
    g.globalAlpha=1;
    for(const d of [-1,1]){
      g.save();g.translate((46-9*shy-14*fear)*d,0);
      const wink=d===1?blink:0;
      const curve=content+dozy+gloom+squint+wink+proud+fear+relief;
      const radius=1-.86*curve-.8*surprise-.72*puff-.55*shy;
      // The long axis swings down into a curved lid. Sharp and spiral
      // expressions grow from the same pupil, without replacing its sprite.
      const angle=.18*(1-puff)+d*(-1.06*shy+.99*puff+.63*nervous+.34*proud-.25*tear)+curve*1.38;
      g.rotate(angle);
      const radiusX=7.1*radius+1.2+1.2*puff;
      g.globalAlpha=(1-.17*puff-.17*shy)*(1-spiritEase(fear/.63));
      g.beginPath();
      g.moveTo(0,-12-4*curve);g.quadraticCurveTo(1+curve*13-20*dozy,0,0,12+4*curve);
      g.strokeStyle=ink;g.lineWidth=Math.max(1,2*radiusX)*(1-.81*dizzy-.7*shine);
      g.stroke();g.restore();
      g.save();g.translate((46-14*fear)*d,0);
      if(fear>0){
        g.save();g.globalAlpha=spiritEase((fear-.22)/.64);
        g.scale(-d,.34+.66*fear);
        path('M-17 -13 L13 0 L-17 12',null,ink,5);
        oval(2,14,11,5,'#a9d6ec');g.restore();
      }
      if(proud>0){
        g.globalAlpha=proud;g.rotate(-d*.23);
        path('M-14 -21 Q0 -26 15 -23',null,ink,3.4);
      }
      if(relief>0){
        g.save();g.globalAlpha=relief;g.rotate(d*(.41-.25*breath));
        path('M-14 -24 Q0 -19 14 -23',null,'#968889',3);
        g.restore();
      }
      if(tear>0){
        g.globalAlpha=tear;
        oval(0,12,16,8,'#b8ddec');
        const drip=(t*.91+(d===1 ? .54:0))%1;
        g.globalAlpha*=Math.sin(drip*Math.PI);
        oval(4*d,17+drip*56,8,9+5*drip,'#97c8e7',d*.13);
      }
      if(dizzy>0){
        g.beginPath();
        for(let i=0;i<=54;i++){
          const theta=i*.256*dizzy,rho=i*.42*dizzy;
          g.lineTo(rho*Math.cos(theta+t*3),rho*Math.sin(theta+t*3));
        }
        g.lineWidth=5*dizzy;g.strokeStyle='#927d81';g.stroke();
      }
      if(shine>0){
        g.scale(shine,shine);
        path('M0 -27 Q4 -4 20 0 Q4 4 0 27 Q-4 4 -20 0 Q-4 -4 0 -27Z','#ffdd8e','#876454',3);
      }
      if(surprise>0){
        g.globalAlpha=surprise*(1-spiritEase(fear/.54));g.beginPath();g.ellipse(0,0,6+8*surprise,16,0,0,6.284);
        g.fillStyle='white';g.fill();g.lineWidth=2.5;g.strokeStyle='#857174';g.stroke();
      }
      if(squint>0){
        g.globalAlpha=Math.min(1,squint);g.rotate(.26*d);
        path('M-14 2 Q0 -6 14 4',null,ink,4.2);
      }
      g.restore();
    }
    const speak=pledge+fear+proud+tear+nervous+shy+content+dizzy+puff+gloom+surprise+shine+dozy+squint;
    g.globalAlpha=Math.min(1,speak);
    if(speak){
      const k=7*proud-6*tear-4*nervous+5*content+6*shine-5*puff-6*gloom-4*shy;
      g.globalAlpha*=Math.max(0,1-puff-shy-fear);
      path('M-8 26 Q0 '+(26+k*2)+' 8 26',null,'#8b696b',2.4);
      if(fear){
        g.globalAlpha=fear;
        path('M-16 26 Q-10 15 -5 26 Q0 35 5 26 Q10 15 16 26',null,ink,3);
      }
      if(puff){
        g.globalAlpha=puff;
        path('M-14 14 Q-6 8 6 15 Q8 10 14 10 M6 15 Q1 19 1 24',null,'#966e76',3.8);
      }
      if(shy){
        g.globalAlpha=shy;
        path('M-54 26 Q-39 5 -15 13 Q-10 29 -36 52 M15 13 Q35 5 54 26 M15 13 Q10 29 36 52',null,'#a47980',3.5);
      }
      g.globalAlpha=Math.min(1,speak);
      if(surprise+dizzy>0)oval(0,29,5*(surprise+dizzy),7*(surprise+dizzy),'#b67b79');
    }
    if(relief>0){
      g.save();
      g.globalAlpha=relief;
      const puffOut=Math.sin(Math.PI*breath);
      oval(-4,28,9+3*puffOut,4+8*puffOut,'#876c70');
      oval(-4,31,6,2+3*puffOut,'#e9b1ac');
      // A single bead slips down the temple as the tension leaves.
      g.save();g.globalAlpha*=1-spiritEase((breath-.42)/.54);
      g.translate(108,-21+47*breath);g.rotate(-.16);
      path('M0 -24 C-7 -10 -15 -4 -15 6 A15 15 0 0 0 15 6 C15 -4 7 -10 0 -24Z','#b3dfea','#759ba9',2.7);
      oval(-6,4,3.2,6,'#fff',.28);g.restore();
      if(breath>0&&breath<1){
        g.globalAlpha*=spiritEase(breath/.17)*(1-spiritEase((breath-.70)/.30));
        g.translate(-34-82*breath,40+42*breath-30*breath*breath);
        g.scale(.34+.72*breath,.34+.72*breath);g.rotate(-.18);
        path('M33 -9 Q17 -10 10 -16 C-5 -39 -40 -22 -35 -2 C-51 14 -25 36 -10 23 C7 29 18 12 16 4Z','#fffdfa','#b399a2',3);
      }
      g.restore();
    }
    g.restore();return surface;
  };
}
