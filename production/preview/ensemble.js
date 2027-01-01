import {spiritPose} from './spirit.js';
// All attachments are expressed in the neutral 1352 x 1770 canvas. The frame of
// each joint comes from two actual Cubism landmarks, not screen coordinates.
export function createCast(model,regions,reactions,emit,rig){
  const d=model.drawables,p=model.parameters,ci=model.canvasinfo,U=ci.PixelsPerUnit;
  const param=id=>p.values[p.ids.indexOf(id)];
  function pin(id,x,y,skinned=false){
    const i=d.ids.indexOf(id),tri=d.indices[i];
    let v=d.vertexPositions[i];
    const X=k=>ci.CanvasOriginX+v[k*2]*U,Y=k=>ci.CanvasOriginY-v[k*2+1]*U;
    for(let j=0;j<tri.length;j+=3){
      const a=tri[j],b=tri[j+1],c=tri[j+2];
      const det=(Y(b)-Y(c))*(X(a)-X(c))+(X(c)-X(b))*(Y(a)-Y(c));
      if(Math.abs(det)<1e-6)continue;
      const u=((Y(b)-Y(c))*(x-X(c))+(X(c)-X(b))*(y-Y(c)))/det;
      const w=((Y(c)-Y(a))*(x-X(c))+(X(a)-X(c))*(y-Y(c)))/det;
      if(Math.min(u,w,1-u-w)>=-1e-4)return ()=>{
        if(skinned)v=vertices(i);
        return [X,Y].map(f=>u*f(a)+w*f(b)+(1-u-w)*f(c));
      };
    }
    throw Error('未找到挂点 '+id);
  }
  function frame(a,b,x,y,roll=0,rise){
    return ()=>{
      let [l,t]=a();
      const [r,u]=b(),base=Math.atan2(u-t,r-l);
      const angle=base+roll,c=Math.cos(angle),s=Math.sin(angle);
      if(rise)t-=rise();
      if(roll){
        // Rotate the whole eye line around the lower face, including all attachments.
        l+=(665-x)*(Math.cos(base)-c)-(550-y)*(Math.sin(base)-s);
        t+=(550-y)*(Math.cos(base)-c)+(665-x)*(Math.sin(base)-s);
      }
      const draw=(name,px,py,width,alpha=1,rotation=0,ax=.5,ay=.5,height)=>{
        if(alpha<.001)return;
        const rect=regions[name];
        if(!rect)throw Error('缺少补层 '+name);
        const h=height??Math.abs(width)*rect[3]/rect[2];
        const X=l+(px-x)*c-(py-y)*s,Y=t+(py-y)*c+(px-x)*s;
        emit(rect,X,Y,width,h,angle+rotation,ax,ay,alpha);
      };
      draw.point=(px,py)=>[l+(px-x)*c-(py-y)*s,t+(py-y)*c+(px-x)*s];
      draw.local=(px,py)=>[x+(px-l)*c+(py-t)*s,y+(py-t)*c-(px-l)*s];
      return draw;
    };
  }
  const near=pin('Eye_Normal',581,461),far=pin('Eye_Fixed',753,461);
  let inclination=0,headLift=0,shoulderLift=0,waistLift=0;
  const head=()=>frame(near,far,581,461,inclination,()=>headLift)();
  const shoulder=frame(pin('Maid_Dress',602,1010),pin('Maid_Dress',726,1010),602,1010,0,()=>shoulderLift);
  const waist=frame(pin('Maid_Dress',614,1140),pin('Maid_Dress',714,1140),614,1140,0,()=>waistLift);
  const spirit=pin('Ghost',1218,787);
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};

  // Fit a single rigid frame through the eye line. The neutral jaw, cheek
  // mark, mouth, brows, eye rims and lids share it at every pose. Keep Core
  // buffers untouched so pin sampling can never feed back into itself.
  const registered=d.ids.map((id,i)=>{
    const face=/^(Face_Base|Brow_[AB]|Eye_.*|Mouth|Cheek_Mark|Lid_.*)$/.test(id);
    if(!face&&!['Maid_Hair','Maid_Dress','Maid_CurlA','Maid_CurlB','Reaper_Hood','Reaper_Cape'].includes(id))return null;
    const v=d.vertexPositions[i];
    const points=[];
    for(let j=0;j<v.length;j+=2){
      const x=ci.CanvasOriginX+U*v[j],y=ci.CanvasOriginY-U*v[j+1];
      // Follow the inner hairline and chin, fading to the native cloth and hair deformation.
      const w=face?1:smooth((340-Math.abs(x-665))/125)*smooth((776-y)/113)*smooth((y-105)/130);
      if(w)points.push({x,y,j,w});
    }
    return points.length?{points,buffer:v.slice()}:null;
  });
  // The native breath already lifts the whole upper body. Keep the
  // expansion near the sternum and ease it out towards the sleeve seams.
  const torso=y=>1-smooth((y-1110)/660);
  const chest=y=>smooth((y-586)/242)*(1-smooth((y-895)/280));
  const sideFalloff=(x,y)=>smooth((Math.abs(x-665)-44)/136)*smooth((y-732)/189);
  const airWeights=d.ids.map((id,i)=>{
    if(!/^Maid_|^Reaper_/.test(id))return null;
    const curl=/^Maid_Curl/.test(id),hair=id==='Maid_Hair'||curl;
    const v=d.vertexPositions[i],points=[];
    for(let j=0;j<v.length;j+=2){
      const x=ci.CanvasOriginX+v[j]*U,y=ci.CanvasOriginY-v[j+1]*U;
      const side=Math.sign(x-665),width=smooth(Math.abs(x-665)/186);
      const end=curl?smooth((y-450)/394):0;
      const outer=sideFalloff(x,y);
      points.push({j,w:hair?1:torso(y),ch:hair?0:chest(y),outer,
        out:hair?0:side*width*chest(y)*(1-.57*outer),end,side});
    }
    return points;
  });
  function registerFace([lag=0,drift=0]=[],reach=0){
    const air=param('ParamBreath')||0;
    headLift=-6.2*air+5.5*lag;
    // In a two-hand hold retain a common rise for shoulders, wrists
    // and the prop. Free arms hang from the sides of the ribcage.
    const open=1-smooth(reach/.42);
    const fill=(1.5+10.9*open)*air-headLift;
    const height=y=>torso(y)*headLift+chest(y)*fill;
    shoulderLift=height(1010);waistLift=height(1140);
    const expand=(.7+7.1*open)*air;
    const {point}=head();
    for(const [i,mesh] of registered.entries()){
      if(!mesh)continue;
      const {points,buffer}=mesh;
      buffer.set(d.vertexPositions[i]);
      const weights=airWeights[i];
      if(weights)for(const {j,w,ch,out,end,side,outer} of weights){
        buffer[j]+=(out*expand+side*end*(2.2*air-7*drift))/U;
        buffer[j+1]+=(w*headLift+ch*fill*(1-.93*open*outer)+end*6*(drift-lag))/U;
      }
      for(const {x,y,j,w} of points){
        const [X,Y]=point(x,y);
        buffer[j]+=((X-ci.CanvasOriginX)/U-buffer[j])*w;
        buffer[j+1]+=((ci.CanvasOriginY-Y)/U-buffer[j+1])*w;
      }
    }
  }
  const vertices=i=>registered[i]?.buffer??d.vertexPositions[i];
  const mix=(x,y,t)=>x+(y-x)*t;
  const scene={layers:[],time:0,dx:0,dy:0,arms:[]};
  // Neutral garment coordinates. Both portraits are registered to the same anatomy.
  const bones=[-1,1].map(dir=>{
    const x=664+dir*166,y=951;
    return {dir,x,y,maid:pin('Maid_Dress',x,y,true),cape:pin('Reaper_Cape',x,y,true)};
  });
  // Couple the garment meshes to the clavicles. Motion falls off smoothly
  // toward the waist, neckline and far shoulder. Neither head nor eyes are
  // part of this field. Rebuild from fresh Core vertices on every update.
  const garments=d.ids.map((id,i)=>{
    if(!/^(Maid_Dress|Maid_Sleeves|Maid_Bow|Reaper_Cape|Reaper_Ties|Reaper_Hood)$/.test(id))return null;
    const v=d.vertexPositions[i],weights=[];
    if(!registered[i])registered[i]={points:[],buffer:v.slice()};
    for(let j=0;j<v.length;j+=2){
      const x=ci.CanvasOriginX+v[j]*U,y=ci.CanvasOriginY-v[j+1]*U;
      const shoulder=smooth((y-650)/257)*smooth((1510-y)/500);
      if(!shoulder)continue;
      const right=smooth((x-485)/358);
      const influence=shoulder*(.32+.68*smooth(Math.abs(x-664)/155));
      weights.push({j,l:(1-right)*influence/U,r:right*influence/U});
    }
    return weights;
  });
  function dress(drives){
    const [left,right]=drives;
    for(const [i,weights] of garments.entries()){
      if(!weights)continue;
      const v=registered[i].buffer;
      for(const {j,l,r} of weights){
        v[j]+=l*left.dx+r*right.dx;
        v[j+1]-=l*left.dy+r*right.dy;
      }
    }
  }
  // Local seconds since the gesture started, captured with each source on
  // interruption. Brushing, letting go and catching have different rhythms.
  function contactBeat(name,t){
    const beat=(at,down,hold,up)=>smooth((t-at)/down)*smooth((at+down+hold+up-t)/up);
    switch(name){
      case 'Reap':return beat(4.96,1.29,.45,1.62)-.58*beat(8.33,1.17,.2,1.38);
      case 'Pat':return beat(1.76,.57,.19,.62)+beat(3.27,.63,.4,.57)+beat(5.08,.49,.24,.65);
      case 'Grab':return beat(1.78,1.07,.67,1.29)+.42*beat(5.03,.6,.19,.75);
      case 'Butterfly':return beat(1.47,.91,1.92,.87)+.84*beat(5.36,.79,.85,.83);
      case 'Moved':return beat(2.05,.88,.39,.96)+beat(4.98,.74,.45,.98);
      case 'Fluster':return beat(1.86,.83,.18,.64)+.82*beat(3.58,.85,1.1,1.02);
      default:return 0;
    }
  }
  function drive(bone,samples,t,relax){
    const dir=bone.dir,side=dir<0?0:1;
    const parts=samples.flatMap(({name,amount,mix,trail=mix,returning,beat})=>{
      const gesture=reactions[name]?.gesture;
      const lead=['hug','grip','pinch','cat'].includes(gesture)?-dir:dir;
      const split=gesture==='cat'||gesture==='blade'?0:gesture==='hug' ? .072:.054;
      const u=gesture?amount+split*lead*Math.sin(Math.PI*amount)*(1-1.65*(returning||0)):0;
      const part={gesture:reactions[name]?.arm||gesture,u,mix,trail,returning};
      if(gesture==='blade'){
        part.balance=u**3*(beat+.17*Math.sin(1.82*t-.4));
        if(!returning)return [part];
        return [part,{...part,gesture:'stow'}].map((v,i)=>{
          const f=i?Number(returning):1-Number(returning);
          return {...v,mix:mix*f,trail:trail*f};
        }).filter(v=>v.mix||v.trail);
      }
      const detail=reactions[name]?.detail;
      if(!detail||!beat)return [part];
      return [{...part,mix:mix*(1-beat),trail:trail*(1-beat)},
        {...part,gesture:detail,mix:mix*beat,trail:trail*beat}];
    });
    const a=parts.reduce((v,p)=>v+p.u*p.mix,0);
    const drag=parts.reduce((v,p)=>v+p.mix*Math.sin(Math.PI*p.u)*(23-43*(p.returning||0)),0)
      +a*2.8*Math.sin(t*3.2+dir);
    // The palms follow the same path into and out of the sleeve. The
    // fabric still trails in the direction of travel through drag above.
    const grips=parts.map(p=>p.gesture==='cat'&&p.returning?
      {...p,returning:p.returning*(1-smooth((p.u-.12)/.18))}:p);
    const rigPose=rig.combine(grips,side,t,relax);
    const [root]=rigPose.positions,wrist=rigPose.positions[9];
    const reach=(wrist[0]-root[0])*1000;
    const height=smooth((wrist[1]-root[1]+.651+.003*dir)/.85);
    const lift=height*(34+6*Math.sin(3.4*t));
    const opening=Math.sin(Math.PI*height);
    const dx=(reach+dir*87)*.126+dir*opening*13;
    const dy=-lift+5*Math.sin(2*Math.PI*height)+5*a*(1-smooth(height/.12));
    return {bone,u:a,drag,dx,dy,rigPose};
  }
  function solve(driver,body){
    const {bone,u,rigPose}=driver,{dir}=bone;
    const [ml,mt]=bone.maid(),[cl,ct]=bone.cape();
    const origin=[(ml+cl)/2,(mt+ct)/2];
    const [sx,sy]=body.local(...origin);
    const tip=body.point(sx+1,sy);
    const {positions,matrices,drape}=rigPose;
    const project=([x,y,z])=>[sx+(x*1000-bone.x)*5.6/(5.6-z),sy+(-y*1000-bone.y)*5.6/(5.6-z)];
    const [x,y]=project(positions[1]),[wx,wy]=project(positions[9]);
    const [gx,gy]=project(positions[16]);
    const [fx,fy]=project(rigPose.tip);
    return {dir,u,drape,fx,fy,drag:driver.drag,sx,sy,x,y,wx,wy,gx,gy,positions,matrices,origin,rotation:[tip[0]-origin[0],tip[1]-origin[1]]};
  }
  const cheekAngles={Happy:-.082,Cuddle:-.047,Dream:-.073,Shy:.057,Sulky:-.103,Grab:.043,Pat:.046,Reap:-.084,Victory:-.044,Nervous:.036,Moved:.027,Fluster:.039,Butterfly:-.055};
  function prepare(cue){
    const {layers,time,companion=[0,0,0]}=cue;
    const primary=layers[0];
    const raw=primary?.samples||[{name:primary?.name,amount:primary?.amount||0,mix:1,returning:primary?.returning}];
    const samples=raw.map(v=>{
      const elapsed=v.elapsed??cue.elapsed??time;
      return {...v,elapsed,beat:contactBeat(v.name,elapsed)};
    });
    // Let the cheek meet the prop during the last part of the lift.
    inclination=0;
    for(const {name,amount,mix} of samples){
      const angle=cheekAngles[name]||0;
      inclination+=angle*smooth((amount-.51)/.49)*mix*(1+.065*Math.sin(time*2.2));
    }
    const reach=samples.reduce((v,c)=>v+(reactions[c.name]?.gesture?c.mix*c.amount:0),0);
    registerFace(cue.breathTrail,reach);
    const reaper=param('ParamOutfit')>.5;
    const air=param('ParamBreath')||0,lag=cue.breathTrail?.[0]||0;
    const relax=(air-.42*lag)*(1-smooth(reach/.32));
    const drives=bones.map(bone=>drive(bone,samples,time,relax));
    dress(drives);
    const body=shoulder();
    const arms=drives.map(driver=>solve(driver,body));
    const [dx,dy,blink]=companion;
    const cues=samples.filter(v=>v.name&&v.amount>0);
    Object.assign(scene,{layers:cues,time,dx,dy,arms,reaper,blink});
    // Accumulate expression controls on the same continuous weights as the arms.
    scene.expression=[0,0,0,0];
    scene.emotion=[0,0,0,0];
    scene.weapon=weaponPose(cues,arms,body);
    scene.kitten=null;
    const pickup=cues.reduce((v,p)=>v+(p.name==='Happy'?p.mix*p.amount:0),0);
    scene.pickup=pickup;
    scene.scoop=smooth((pickup-.08)/.16)*smooth((.78-pickup)/.21);
    // Under the kitten's weight the whole near lip yields slightly.
    const give=24*smooth((pickup-.465)/.19);
    scene.opening=body.point(arms[1].wx-110,arms[1].wy+12+give);
    for(const {name,amount,mix} of cues){
      const {drop,slope,shadow,mouth}=reactions[name];
      const strength=mix*smooth(amount/.86);
      scene.expression[0]+=drop*strength;
      scene.expression[1]+=slope*strength;
      scene.expression[2]+=shadow*strength;
      if(name==='Sulky')scene.emotion[0]+=strength;
      if(name==='Shy')scene.emotion[1]+=strength;
      if(['Amazed','Butterfly','Moved'].includes(name))scene.emotion[2]+=strength;
      if(name==='Moved')scene.emotion[3]+=strength;
      if(mouth==='smile')scene.expression[3]+=strength;
    }
    scene.spirit=spiritPose(scene,body,head(),spirit(),reactions);
    return scene;
  }
  function lining(){
    // The native sleeves leave cutouts in the base dress. Keep an opaque
    // lining behind the shoulder and apron throughout motion.
    const base=waist();
    if(scene.reaper)base('reaperLining',664,1368,480,1,0,.5,.5,840);
    else base('apron',666,997,605,1,0,.5,0,810);
  }
  function underlay(){
    if(!scene.arms.length||scene.reaper)return;
    waist()('apron',666,997,611,1,0,.5,0,810);
  }
  function kitten(body){
    // Use one lift track even when the same button is pressed mid-action.
    // The moving sleeve opening occludes the cat. Never fade it into view.
    const amount=scene.pickup;
    if(amount<=.29)return;
    const [hand,sleeve]=scene.arms,t=scene.time;
    const rise=Math.max(0,Math.min(1,(amount-.348)/.365));
    const nest=smooth((amount-.731)/.269);
    const [x,y]=body.local(...head().point(451,737));
    const lip=scene.opening;
    // Hand off the load to the palm while the paws clear the far rim.
    const free=smooth((rise-.39)/.58);
    // Turn the kitten toward the reaching palm as its chin clears
    // the rim. Leave space for the raised fingers beside the eye.
    const lean=24*smooth((rise-.15)/.32)*smooth((.89-rise)/.29);
    const liftX=(sleeve.wx-110)*(1-free)+(hand.wx+181)*free-lean;
    const up=smooth((rise-.60)/.40);
    // Once the rump clears the sleeve, follow the supporting knuckles.
    // As the hand turns around the flank the other wrist takes over.
    const support=smooth((rise-.62)/.29)*smooth((.866-amount)/.108);
    const seat=hand.wy-40;
    const palm=seat+(sleeve.gy-135-seat)*support;
    const reachY=(sleeve.wy+229-387*rise)*(1-up)+palm*up;
    const liftY=(reachY+y+Math.hypot(reachY-y,43))*.5;
    const cx=liftX+(x-liftX)*nest,cy=liftY+(y-liftY)*nest;
    // Tip the raised paw over the rim first, then straighten on the palm.
    const tip=.153*smooth((rise-.22)/.35)*smooth((.9-rise)/.28);
    const angle=-.045+.034*Math.sin(t*2.35)*nest+.097*Math.sin(Math.PI*rise)+tip;
    const scale=1+.12*smooth(rise);
    const draw=(name,dx,dy,width,turn=0,ax=.5,ay=.5)=>{
      const c=Math.cos(angle),s=Math.sin(angle);
      body(name,cx+(c*dx-s*dy)*scale,cy+(s*dx+c*dy)*scale,width*scale,1,angle+turn,ax,ay);
    };
    scene.kitten={rise,nest,lip,draw,angle,cx,cy};
  }
  function haunches(){
    // The hind leg stays tucked under the chest until it clears the
    // opening, then swings out over the palm as the kitten settles.
    const {draw,nest,rise}=scene.kitten;
    const tuck=.56*(1-smooth((rise-.737)/.263));
    draw('kittenBody',0,0,360,.04*(1-nest)*Math.sin(scene.time*3.1)-tuck);
  }
  // Keep the origin of the summon at the knuckles. The shaft extends from
  // the grip, followed by the blade from its socket out to the cutting tip.
  function weaponPose(cues,[low,high],body){
    const a=cues.reduce((v,p)=>v+(p.name==='Reap'?p.amount*p.mix:0),0);
    if(!a)return null;
    const ink=p=>p.name==='Reap'?p.mix*(1-(p.returning||0))*smooth((p.amount-.16)/.04)*smooth((.71-p.amount)/.095):0;
    const cast=cues.reduce((v,p)=>v+ink(p),0);
    const trace=cast?cues.reduce((v,p)=>v+ink(p)*p.amount,0)/cast:0;
    const orbit=smooth((trace-.2)/.30);
    const theta=2*Math.PI*orbit-Math.PI/2;
    // The high hand rolls the little spindle over its index finger,
    // winds back, then pulls up. The other hand catches the long end.
    const grip=Math.atan2(high.gx-low.gx,low.gy-high.gy);
    // A held scythe can be interrupted. A falling blend weight must
    // never replay the summoning flash as it passes the draw threshold.
    const outward=cues.reduce((v,p)=>v+(p.name==='Reap'?p.mix*(1-(p.returning||0))*
      (1-smooth((p.amount-.963)/.037)):0),0);
    // Aim before the growing end reaches the palm. Keep the stow
    // release separate so the lower hand can open as the pole recedes.
    // Spread the turn over the full collapse of the shaft. Even a
    // quick switch can now let the low hand slide clear before stowing.
    const caught=mix(smooth((a-.57)/.262),smooth((a-.566)/.047),outward);
    const shaft=mix(mix(.28,1.04,outward),grip,caught);
    const handle=smooth((a-.57)/.144),blade=smooth((a-.648)/.244);
    const x=high.gx,y=high.gy;
    const close=smooth((trace-.5)/.09);
    const seal=body.point((high.fx-104*Math.cos(theta))*(1-close)+x*close,
      (high.fy-93*Math.sin(theta))*(1-close)+y*close);
    const gripPoint=body.point(x,y),end=body.point(x+1,y);
    const tilt=Math.atan2(end[1]-gripPoint[1],end[0]-gripPoint[0]);
    const turn=smooth((trace-.183)/.392);
    const spool=cast*smooth((trace-.17)/.047)*(1-smooth((a-.59)/.037));
    const catchAt=smooth((trace-.495)/.076);
    const jewel=body.point(mix(mix(high.fx,high.wx,.205),x,catchAt),
      mix(mix(high.fy,high.wy,.205),y,catchAt));
    const spin=tilt+shaft+(turn-1)*Math.PI*3.86;
    const flare=outward*smooth((a-.477)/.108)*(1-smooth((a-.634)/.113));
    const sweep=outward*smooth((a-.59)/.059)*(1-smooth((a-.872)/.123));
    return {x,y,shaft,caught,cast,orbit,theta,handle,blade,seal,grip:gripPoint,close,
      tilt,spool,jewel,spin,turn,flare,sweep,phase:a};
  }
  function scythe(body,behind){
    if(!scene.weapon)return;
    const {x,y,shaft,handle,blade}=scene.weapon;
    if(!behind){
      if(handle>0){
        const top=300*Math.min(1,handle*3),bottom=1610*handle;
        body('pole',x,y,35,1,shaft,.5,top/(top+bottom),top+bottom);
      }
      return;
    }
    if(!blade)return;
    const angle=shaft-.717,c=Math.cos(angle),s=Math.sin(angle);
    const bx=(950-1095)*.94,by=(525-1168)*.94;
    body('blade',x+bx*c-by*s,y+bx*s+by*c,1900*.94,1,angle);
  }
  function behind(){
    scythe(shoulder(),true);
  }
  function render(){
    const face=head(),body=shoulder(),{x:gx,y:gy}=scene.spirit;
    const t=scene.time,sin=Math.sin;

    kitten(body);
    // Composite weighted mouth drawings without duplicating the neutral lip.
    let remaining=1;
    const lips=[];
    for(const {name,amount,mix,elapsed} of scene.layers){
      const mouth=reactions[name].mouth;
      if(mouth==='still')continue;
      const settle=name==='Fluster'?1-smooth((elapsed-3.1)/1.45):1;
      const alpha=mix*settle*(mouth==='smile'?smooth((amount-.71)/.29):smooth((amount-.12)/.8));
      lips.push([mouth,Math.min(1,alpha/Math.max(remaining,.0001))]);
      remaining-=alpha;
    }
    for(const [mouth,alpha] of lips.reverse())face(mouth,665,574,74,alpha);
    for(const {name,amount:phase,mix:weight,elapsed} of scene.layers){
      const a=phase*weight;
      const {gesture,ghost}=reactions[name];
      const arrive=smooth(phase)*weight,bob=sin(t*3.4);
      const accent=id=>name===id?a:0;
      if(name==='Dismay'){
        face('shade',669,406,360,.9*a);face('stress',846,305,80,a);
      }
      if(name==='Butterfly'){
        // Two landings. Only the feet follow the index finger, so opening
        // the wings cannot make the butterfly slide off the fingertip.
        const {fx,fy}=scene.arms[0];
        const rise=smooth((elapsed-4.18)/.96),exit=smooth((elapsed-6.9)/1.34);
        const land=smooth((elapsed-1.05)/1.28)*(1-rise)+smooth((elapsed-5.11)/1.13)*(1-exit);
        const flight=1-land;
        const wing=.32+.68*Math.abs(sin(t*7+flight*2));
        const x=fx+(176-339*exit+58*sin(4*elapsed))*flight;
        const y=fy+3-(231+82*sin(2.26*elapsed))*flight;
        body('butterfly',x,y,147*wing,arrive,-.14+.26*flight*sin(5*t),.5,.875,90);
      }
      if(name==='Moved'){
        const fall=smooth((elapsed-1.23)/1.66);
        const drop=fall*(1-smooth((elapsed-2.7)/.29));
        face('tear',776-6*fall,506+31*fall,17+4*fall,drop*arrive,-.07);
      }
      if(ghost==='dozy'){
        for(let i=0;i<2;i++){
          const f=(t*.55+.5*i)%1;
          face('zed',523-73*f,100-72*f,24+14*f,arrive*sin(f*Math.PI),-.27);
        }
      }
      const floating=frame(()=>[gx,gy],()=>[gx+1,gy],0,0)();
      if(name==='Reap'){
        const shock=smooth((elapsed-4.61)/.15)*(1-smooth((elapsed-5.23)/.28))*weight*smooth(phase/.64);
        if(shock){
          const pop=1+.26*sin(13*(elapsed-4.68))*(1-smooth((elapsed-4.76)/.43));
          floating('shock',-18,-219,105*pop,shock,.23);
          for(const wait of [4.68,4.90]){
            const v=smooth((elapsed-wait)/.54);
            floating('echo',-18,-216,147+99*v,shock*sin(v*Math.PI),.23);
          }
        }
        const tremble=scene.spirit.weight('fright');
        if(tremble)floating('shiverLines',164+6*sin(38*t),-27,96,tremble*(.71+.27*sin(8*t)),-.17);
      }
      if(name==='Happy'){
        for(const start of [4.74,5.32,8.46,8.97]){
          const v=smooth((elapsed-start)/1.63);
          floating('heart',-69-46*v,-117-136*v,38+36*v,arrive*sin(Math.PI*v),-.3+.23*v);
        }
      }
      if(name==='Pat'){
        // A single small response after the second stroke.
        const f=smooth((elapsed-3.86)/1.52);
        floating('heart',96-14*f,-99-98*f,35+18*f,arrive*sin(Math.PI*f),.21);
      }
      if(accent('Sulky')){
        const mark=smooth((phase-.29)/.51)*weight;
        face('anger',(scene.reaper?179:257)+4*sin(16*t),308+6*bob,98*mark,mark,.04*sin(9*t));
      }
      if(accent('Shy')){
        const flush=weight*smooth((phase-.23)/.69)*(.48+.064*sin(3.1*t));
        face('flush',580,520,118,flush);
        face('flush',745,527,123,flush);
      }
      if(accent('Dream'))floating('heart',208,-101-11*bob,59,a,.18);
      if(accent('Fluster'))floating('alarm',-125,-113+7*bob,85,arrive*(1-smooth((elapsed-2.1)/.9)),.12);
      const shy=ghost==='shyGhost'?scene.spirit.shy*weight:0;
      if(shy&&name!=='Shy')floating('heart',name==='Reach'?67:-112,-163+11*bob,53,shy,-.25);
      if(ghost==='shine'){
        for(let i=0;i<3;i++){
          const v=.5+.5*sin(5*t+2*i);
          floating('star',[-176,-61,85][i],[-86,-206,-166][i],26+25*v,arrive*(.45+.55*v),.22);
        }
      }
      if(ghost==='nervous'){
        floating('tear',83,-62+17*bob,32,a,-.27);
        floating('stress',-46,-138,71,a);
      }
    }
  }
  function paws(){
    const {draw,nest}=scene.kitten,t=scene.time;
    const bob=.031*nest*Math.sin(t*2.35-.86);
    draw('kitten',0,0,360,bob);
  }
  function handle(){scythe(shoulder(),false)}
  return {prepare,render,lining,underlay,vertices,behind,handle,haunches,paws};
}
