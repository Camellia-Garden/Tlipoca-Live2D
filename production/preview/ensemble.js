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
  function frame(a,b,x,y){
    return ()=>{
      const [l,t]=a(),[r,u]=b();
      const angle=Math.atan2(u-t,r-l),c=Math.cos(angle),s=Math.sin(angle);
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
  const head=frame(pin('Eye_Normal',581,461),pin('Eye_Fixed',753,461),581,461);
  const shoulder=frame(pin('Maid_Dress',602,1010),pin('Maid_Dress',726,1010),602,1010);
  const waist=frame(pin('Maid_Dress',614,1140),pin('Maid_Dress',714,1140),614,1140);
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
  function registerFace(){
    const {point}=head();
    for(const [i,mesh] of registered.entries()){
      if(!mesh)continue;
      const {points,buffer}=mesh;
      buffer.set(d.vertexPositions[i]);
      for(const {x,y,j,w} of points){
        const [X,Y]=point(x,y);
        buffer[j]+=((X-ci.CanvasOriginX)/U-buffer[j])*w;
        buffer[j+1]+=((ci.CanvasOriginY-Y)/U-buffer[j+1])*w;
      }
    }
  }
  const vertices=i=>registered[i]?.buffer??d.vertexPositions[i];
  const mix=(x,y,t)=>x+(y-x)*t;
  const scene={layers:[],time:0,dx:0,dy:0,wide:0,arms:[]};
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
  function drive(bone,samples,t){
    const dir=bone.dir,side=dir<0?0:1;
    const parts=samples.map(({name,amount,mix,trail,returning})=>{
      const gesture=reactions[name]?.gesture;
      const lead=['hug','grip','cat'].includes(gesture)?-dir:dir;
      const u=gesture?amount+.063*lead*Math.sin(Math.PI*amount)*(1-1.65*(returning||0)):0;
      return {gesture,u,mix,trail,returning};
    });
    const a=parts.reduce((v,p)=>v+p.u*p.mix,0);
    const drag=parts.reduce((v,p)=>v+p.mix*Math.sin(Math.PI*p.u)*(23-43*(p.returning||0)),0)
      +a*2.8*Math.sin(t*3.2+dir);
    const rigPose=rig.combine(parts,side,t);
    const [root]=rigPose.positions,wrist=rigPose.positions[9];
    const reach=(wrist[0]-root[0])*1000;
    const height=smooth((wrist[1]-root[1]+.651+.003*dir)/.85);
    const lift=height*(34+6*Math.sin(3.4*t));
    const opening=Math.sin(Math.PI*height);
    const dx=(reach+dir*92)*.126+dir*opening*13;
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
    return {dir,u,drape,drag:driver.drag,sx,sy,x,y,wx,wy,gx,gy,positions,matrices,origin,rotation:[tip[0]-origin[0],tip[1]-origin[1]]};
  }
  function prepare(cue){
    registerFace();
    const {layers,time,companion=[0,0,0]}=cue;
    const primary=layers[0];
    const samples=primary?.samples||[{name:primary?.name,amount:primary?.amount||0,mix:1,returning:primary?.returning}];
    const reaper=param('ParamOutfit')>.5;
    const drives=bones.map(bone=>drive(bone,samples,time));
    dress(drives);
    const body=shoulder();
    const arms=drives.map(driver=>solve(driver,body));
    const [dx,dy,blink]=companion;
    const cues=samples.filter(v=>v.name&&v.amount>0);
    const wide=cues.reduce((f,v)=>f+(reactions[v.name].gesture==='blade'?v.mix*smooth(v.amount/.70):0),0);
    Object.assign(scene,{layers:cues,time,dx,dy,wide,arms,reaper,blink});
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
  function props(body,gesture,a,weight){
    const {arms,time:t}=scene,bob=Math.sin(t*3.4);
    const prop=(gesture==='book'?smooth((a-.68)/.275):smooth((a-.38)/.34))*smooth((weight-.35)/.55);
    if(gesture==='cat')body('kitten',(arms[0].wx+arms[1].wx)/2-8,arms[1].wy-98,335,prop,-.08+.025*bob);
    if(gesture==='book'){
      const [left,right]=arms;
      const angle=Math.atan2(right.wy-left.wy,right.wx-left.wx);
      body('book',(left.wx+right.wx)/2,(left.wy+right.wy)/2-112,654,prop,angle+.011*bob);
    }
    if(gesture==='blade')scythe(body,a,false,weight);

  }
  function scythe(body,a,behind,weight){
    const [l,r]=scene.arms;
    // Measure both observed grips. Use their slope for the pole and blade.
    const high=[r.gx,r.gy],low=[l.gx,l.gy];
    const shaft=Math.atan2(high[0]-low[0],low[1]-high[1]);
    const alpha=smooth((a-.56)/.29)*smooth((weight-.35)/.55);
    if(!behind){
      const span=Math.hypot(high[0]-low[0],high[1]-low[1]);
      body('pole',high[0],high[1],35,alpha,shaft,.5,300/(span+878),span+878);
      return;
    }
    const angle=shaft-.717,c=Math.cos(angle),s=Math.sin(angle);
    const bx=(950-1095)*1.05,by=(525-1168)*1.05;
    body('blade',high[0]+bx*c-by*s,high[1]+bx*s+by*c,1900*1.05,alpha,angle);
  }
  function behind(){
    for(const cue of scene.layers)if(reactions[cue.name].gesture==='blade')scythe(shoulder(),cue.amount,true,cue.mix);
  }
  function render(){
    const face=head(),body=shoulder(),{x:gx,y:gy}=scene.spirit;
    const t=scene.time,sin=Math.sin;

    for(const {name,amount:phase,mix:weight} of scene.layers){
      const a=phase*weight;
      const {gesture,ghost}=reactions[name];
      const arrive=smooth(phase)*weight,lift=1-phase,bob=sin(t*3.4);
      const accent=id=>name===id?a:0;
      const m=reactions[name].mouth;
      face(m,665,574,m==='smile'?90:77,a);
      if(name==='Dismay'){
        face('shade',669,406,360,.9*a);face('stress',846,305,80,a);
      }
      if(accent('Moved')){
        for(const side of [-1,1]){
          const f=(t*.77+(side>0 ? .5:0))%1;
          face('tear',665+side*(100+7*f),490+f*70,15,Math.sin(f*Math.PI)*accent('Moved'),-side*.13);
        }
      }
      props(body,gesture,phase,weight);
      if(accent('Sulky'))face('anger',391,360+9*bob,97,accent('Sulky'),-.1);
      if(accent('Dream'))face('heart',885,500-14*bob,56,accent('Dream'),.18);
      if(name==='Butterfly'){
        const wing=.36+.64*Math.abs(sin(t*7.4));
        face('butterfly',667+lift*190,243-112*lift+5*bob,146*wing,arrive,-.09,.5,.5,95);
      }
      if(ghost==='dozy'){
        for(let i=0;i<2;i++){
          const f=(t*.55+.5*i)%1;
          face('zed',523-73*f,100-72*f,24+14*f,arrive*sin(f*Math.PI),-.27);
        }
      }
      const floating=frame(()=>[gx,gy],()=>[gx+1,gy],0,0)();
      const shy=ghost==='shyGhost'?scene.spirit.shy*weight:0;
      if(shy)floating('heart',name==='Reach'?67:-112,-163+11*bob,53,shy,-.25);
      if(ghost==='shine'){
        for(let i=0;i<3;i++){
          const v=.5+.5*sin(5*t+2*i);
          floating('star',[-176,-61,85][i],[-86,-206,-166][i],26+25*v,arrive*(.45+.55*v),.22);
        }
        if(name==='Victory')for(const dir of [-1,1])face('star',666+dir*246,303+dir*29,53+11*bob,arrive,.1);
      }
      if(accent('Fluster')){
        const intensity=arrive*accent('Fluster');
        face('alarm',933,319+14*bob,114,intensity,.14);
      }
      if(ghost==='nervous'){
        floating('tear',83,-62+17*bob,32,a,-.27);
        floating('stress',-46,-138,71,a);
        face('tear',823,470+12*bob,18,.75*a,.08);
      }
    }
  }
  return {prepare,render,lining,underlay,vertices,behind};
}
