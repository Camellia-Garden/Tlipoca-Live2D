// Test the same glTF joints and moving ghost as the player. See tools/face.cjs
// for independent root registration on deformed Cubism geometry in the browser.
const assert=require('node:assert/strict');
const {gestureAmount,createPlayer}=require('../production/preview/animation.js');
const fs=require('node:fs');
const validator=require('gltf-validator');
const {loadArms}=require('../production/preview/armature.js');
const {createCast}=require('../production/preview/ensemble.js');
const parts=require('../production/model/ensemble/cast.json');
const reactions=require('../production/model/ensemble/reactions.json');
const clips=require('../production/model/export/Tlipoca.model3.json').FileReferences.Motions;
const source=fs.readFileSync(require.resolve('../production/model/ensemble/Arms.gltf'),'utf8');
const rig=loadArms(JSON.parse(source));
const model={canvasinfo:{PixelsPerUnit:1,CanvasOriginX:0,CanvasOriginY:0},
  parameters:{ids:['ParamOutfit'],values:[0]},
  drawables:{ids:['Eye_Normal','Eye_Fixed','Maid_Bow','Maid_Dress','Ghost','Reaper_Cape'],
    vertexPositions:Array(6).fill(new Float32Array([0,0,5000,0,0,-5000])),indices:Array(6).fill([0,1,2])}};
const cast=createCast(model,parts,reactions,(rect,...args)=>assert(rect&&args.every(Number.isFinite)),rig);
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const span=(a,b)=>Math.hypot(a.wx-b.wx,a.wy-b.wy);
// Project the skinned cloth itself, not just the wrist or a bounding box
// around both arms. The two bells overlap while the hands stay separate.
function profile(side){
  const shell=rig.g.meshes[side].primitives[0],a=shell.attributes;
  const pos=rig.data(a.POSITION),fall=rig.data(shell.targets[0].POSITION);
  const joint=rig.data(a.JOINTS_0),weights=rig.data(a.WEIGHTS_0);
  const {matrices:m,drape}=rig.sample('',0,side),pivot=side?830:498;
  assert.equal(drape,1);
  const widths=[];
  for(let j=0;j<pos.length/3;j+=73){
    const projected=[],flat=[];
    for(let i=j;i<j+73;i++){
      const b=joint[i*4]*16;
      assert.equal(weights[i*4],1);
      const [x,y,z]=[0,1,2].map(k=>pos[i*3+k]+fall[i*3+k]*drape);
      const v=k=>x*m[b+k]+y*m[b+k+4]+z*m[b+k+8]+m[b+k+12];
      projected.push(pivot+(1000*v(0)-pivot)*5.6/(5.6-v(2)));
      flat.push(pos[i*3]*1000);
    }
    widths.push(Math.round(Math.max(...projected)-Math.min(...projected)));
    if(j+73===pos.length/3)return {widths,min:Math.min(...projected),max:Math.max(...projected),
      raisedWidth:Math.max(...flat)-Math.min(...flat)};
  }
}
// The last phalanx has no child joint. Sample the actual end ring of
// each digit in bind space, then transform it with the last skin matrix.
const endRings=rig.g.meshes.map(mesh=>{
  const attr=mesh.primitives.find(p=>p.material===2).attributes;
  const uv=rig.data(attr.TEXCOORD_0),xyz=rig.data(attr.POSITION),bones=rig.data(attr.JOINTS_0);
  const tips=[];
  for(let i=0;i<uv.length/2;i++)if(uv[i*2+1]===3&&uv[i*2]===0){
    tips.push([16*bones[i*4],...xyz.slice(i*3,i*3+3)]);
  }
  assert.equal(tips.length,5);
  return tips;
});
function fingers(arm,side){
  const m=arm.matrices;
  return endRings[side].map(([b,x,y,z])=>[0,1,2].map(k=>
    x*m[b+k]+y*m[b+k+4]+z*m[b+k+8]+m[b+k+12]));
}
function handGap(l,r){
  let min=Infinity;
  const left=l.positions.slice(9).concat(fingers(l,0)),right=r.positions.slice(9).concat(fingers(r,1));
  for(const a of left)for(const b of right)
    min=Math.min(min,Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])*1000);
  return min;
}
// The distal phalanx and palm should nearly agree on a relaxed open
// hand. Compare their longitudinal axes independently of wrist roll.
function extension(arm,digit){
  const m=arm.matrices,tip=(12+3*digit)*16+4;
  return m[148]*m[tip]+m[149]*m[tip+1]+m[150]*m[tip+2];
}
function inspect(){
  const [left,right]=[0,1].map(profile);
  const overlap=left.max-right.min;
  for(const {widths:w,raisedWidth} of [left,right]){
    assert(w[1]>100&&w[1]<130&&w[7]>175&&w[7]<212&&w.at(-1)>296&&w.at(-1)<333);
    assert(w.every((v,i)=>!i||v>=w[i-1]-1)&&raisedWidth>275&&raisedWidth<305);
  }
  assert(overlap>92&&overlap<143);
  console.log({profile:left.widths,raised:left.raisedWidth,overlap});
  for(const id of ['maidUpper','maidBell','reaperUpper','reaperBell','knuckles','book','laugh','surprised','shyGhost','puffed','dizzy','squint'])
    assert(!parts[id],id+' obsolete sprite');
  for(const [id,{mouth}] of Object.entries(reactions)){
    if(mouth!=='still')assert(parts[mouth],id+' requires lip drawing');
    assert.equal(mouth==='smile',id==='Happy');
  }
  for(const mesh of rig.g.meshes){
    const {attributes,indices}=mesh.primitives[0];
    // Every ring, including both sides of the elbow, is connected in one surface.
    const tris=rig.data(indices),n=rig.data(attributes.POSITION).length/3;
    const parent=Array.from({length:n},(_,i)=>i);
    function find(i){while(parent[i]!==i)i=parent[i];return i}
    for(let i=0;i<tris.length;i+=3){
      const root=find(tris[i]);
      parent[find(tris[i+1])]=root;parent[find(tris[i+2])]=root;
    }
    assert.equal(new Set(parent.map(find)).size,1);
  }
  let minHandGap=Infinity,frames=0,maxWristStep=0,maxGhostStep=0,maxTailStep=0,minClearance=Infinity,maxBoneError=0;
  for(const [action,{onset,release,gesture}] of Object.entries(reactions)){
    const length=require('../production/model/export/'+clips[action][0].File).Meta.Duration;
    for(const outfit of [0,1]){
      model.parameters.values[0]=outfit;
      let previous,angleAtCatch,tipVelocity;
      const orbit=[],pickup=[];
      for(let i=0;i<=Math.round(length*60);i++){
        frames++;
        const time=i/60,amount=gestureAmount(time,length,{onset,release,gesture});
        const scene=cast.prepare({time,action,elapsed:time,length,layers:[{name:action,amount,returning:time>length-release}]});
        cast.lining();cast.underlay();cast.behind();cast.render();cast.handle();if(scene.kitten){cast.haunches();cast.paws()}
        const {arms,spirit:p}=scene,[l,r]=arms;
        const label=[action,outfit,i].join(' ');
        if(action==='Happy'&&[90,114,134,180].includes(i)){
          pickup.push([l.wx,l.wy,r.wx,r.wy]);
          if(i===180){
            const [start,meet,dip,lift]=pickup;
            assert(meet[0]>start[0]+70&&meet[2]<start[2]-45,label+' both hands must approach');
            assert(dip[1]>meet[1]+10&&dip[3]>meet[3]+10,label+' missing give at contact');
            assert(lift[1]<dip[1]-70&&lift[3]<dip[3]-45,label+' one-handed lift');
          }
        }
        if(action==='Happy'&&time>=1.55&&time<=3.8){
          // Palm normal is local -Z. The bind matrices use +Y up, +Z near.
          const m=r.matrices;
          assert(-m[153]>.73&&-m[154]>.18,label+' supporting palm rolled away');
          for(let digit=0;digit<4;digit++)
            assert(extension(r,digit)>(time<2.8 ? .75 : .62),label+' curled before the lift');
          if(time>=3.45){
            const {cx,cy}=scene.kitten;
            assert(Math.abs(r.gx-cx)<100&&Math.abs(r.gy-cy-135)<30,label+' missed kitten support');
          }
        }
        if(action==='Happy'&&time>=2&&time<=3.85){
          const k=scene.kitten;
          assert(k&&k.rise>=previous.rise&&k.rise-previous.rise<.011,label+' uneven emergence');
          if(i===123)assert(Math.abs(l.fx-(r.wx-110))<65&&l.fy>r.wy-25&&l.wx<r.wx-140,label+' missed right sleeve');
        }
        if(action==='Reap'){
          const w=scene.weapon;
          if(time<=onset){
            // Measure both the physical bend and the visible silhouette.
            const p=l.positions,knuckles=[10,13,16,19];
            const project=([x,y,z])=>[(x-.498)/(5.6-z),(y+.951)/(5.6-z)];
            for(const points of [p,p.map(project)]){
              const forearm=points[9].map((v,j)=>v-points[1][j]);
              const palm=points[9].map((v,j)=>knuckles.reduce((a,k)=>a+points[k][j],0)/4-v);
              const dot=forearm.reduce((s,v,j)=>s+v*palm[j],0);
              assert(dot>Math.cos(Math.PI/6)*Math.hypot(...forearm)*Math.hypot(...palm),label+' folded lower grip');
            }
          }
          // A single approach from below, then a pull against the high grip.
          if(i===66)assert(l.wy>1500,label+' early lift during orbit');
          if(time>=1.1&&time<2.59){
            assert(l.wy<=previous.arms[0].wy+1&&l.wx>530,label+' wandering receiving hand');
          }
          if(i===153)assert(extension(l,0)>.75&&extension(l,3)>.45,label+' closed before catch');
          if(time>=2.65&&time<4.4){
            assert(w.caught===1&&dist([l.gx,l.gy],[w.x,w.y])<=1610*w.handle,label+' missed growing shaft');
          }
          if(i===186)assert(extension(l,3)<-.45&&l.wy>1240,label+' missing counter-pull');
          if(w?.cast&&w.orbit>0&&w.orbit<1){
            orbit.push([r.fx,r.fy,r.fx-r.wx,r.fy-r.wy,w.spin]);
            assert(w.spool>0&&dist(w.jewel,[r.fx,r.fy])<48,label+' loose spindle');
            const [cx,cy]=w.seal;
            assert(Math.abs(Math.hypot((r.fx-cx)/104,(r.fy-cy)/93)-1)<.001,label+' circle detached');
          }
          if(i===143){
            const range=k=>Math.max(...orbit.map(p=>p[k]))-Math.min(...orbit.map(p=>p[k]));
            assert(range(0)>172&&range(1)>164&&dist(orbit[0].slice(0,2),orbit.at(-1).slice(0,2))<35,label+' incomplete finger orbit');
            assert(range(2)>90&&range(3)>20&&range(4)>8,label+' rigid wrist or stationary spindle');
          }
          if(w?.caught===1){
            assert(dist([w.x,w.y],[r.gx,r.gy])<.001,label+' upper grip');
            assert(Math.abs((l.gx-w.x)*Math.cos(w.shaft)+(l.gy-w.y)*Math.sin(w.shaft))<.001,label+' lower grip');
          }
          if(time>=4.4&&w)assert(!w.spool&&!w.flare&&!w.sweep,label+' repeated summon');
          if(time<=2.45)assert(!w?.handle&&!w?.blade,label+' weapon before grasp');
          if(w?.handle)assert(dist([w.x,w.y],[r.gx,r.gy])<.001,label+' flying shaft');
          if(w?.blade)assert(w.handle>.45,label+' blade without shaft');
          if(i===265){assert.equal(w.blade,1);assert.equal(w.caught,1);angleAtCatch=w.shaft}
          if(i===383)assert(w.shaft>angleAtCatch+.12,label+' no weight shift');
          if(time<=4.59)assert(!p.behind&&!p.weight('surprised')&&!p.weight('fright'),label+' premature shock');
          if(time>4.96&&time<5.2)assert(!p.behind&&p.weight('surprised')>.95,label+' missing shock');
          if(time>5.80&&time<11.06)assert(p.behind&&p.weight('fright')>.99&&p.x<(outfit?1075:1020),label+' left cover');
          if(time>13)assert(!p.behind,label+' stuck behind');
        }
        if(action==='Pat'&&[144,245,340].includes(i)){
          // Separation across the metacarpals in the projected hand.
          const joints=r.positions;
          const fore=[r.wx-r.x,r.wy-r.y],palm=[r.fx-r.wx,r.fy-r.wy];
          const cosine=(fore[0]*palm[0]+fore[1]*palm[1])/(Math.hypot(...fore)*Math.hypot(...palm));
          assert(cosine>.24,label+' folded wrist '+cosine);
          assert(Math.abs(joints[10][1]-joints[19][1])>.035,label+' edge-on palm');
        }
        if(amount===1){
          const covered=['Dream','Sulky'].includes(action);
          assert.equal(p.y-118*p.sy<574&&p.y+110*p.sy>574&&Math.abs(p.x-665)<95,covered,label+' mouth coverage');
          if(covered)assert(p.y-118*p.sy>515,label+' eye clearance');
          assert.equal(scene.emotion[1],Number(action==='Shy'),label+' flush');
          if(action==='Happy')assert(scene.kitten&&scene.kitten.rise===1&&scene.kitten.nest===1,label+' kitten');
        }
        assert(r.wx-l.wx>115,label+' crossed wrists');
        if(amount>.9&&gesture==='catch')assert(r.wx-l.wx>225,label+' crossed cuffs');
        const gap=dist(l.positions[9],r.positions[9])*1000;
        minClearance=Math.min(minClearance,gap);
        // Neutral wrists meet under the overlapping cloth. Protect the fingers as well.
        const apart=handGap(l,r);
        minHandGap=Math.min(apart,minHandGap);
        assert(apart>24,label+' hands collided '+apart);
        assert(gap>150,label+' wrist clearance '+gap);
        for(const arm of arms){
          const {positions:m,matrices}=arm;
          assert(matrices.every(Number.isFinite));
          maxBoneError=Math.max(maxBoneError,Math.abs(1000*dist(m[0],m[1])-336),Math.abs(1000*dist(m[1],m[9])-398));
          assert(maxBoneError<.001,label+' bone length');
        }
        const [tx,ty]=p.tail,c=Math.cos(p.rotation),s=Math.sin(p.rotation);
        const tail=[p.x+tx*c*p.sx-ty*s*p.sy,p.y+ty*c*p.sy+tx*s*p.sx];
        assert(Math.abs(tx)<182&&ty<333&&ty>0,label+' tail outside surface '+p.tail);
        if(['grip','pinch','cuff'].includes(gesture)&&amount===1)assert(dist(tail,[l.gx+9,l.gy+4])<.001,label+' loose grip');
        const head=[p.x,p.y];
        if(previous){
          const step=Math.max(...arms.map((arm,j)=>span(arm,previous.arms[j])));
          // Smooth wrist positions can hide a discontinuity in palm roll.
          // Compare fingertip velocities across three consecutive frames.
          const velocity=arms.map(({fx,fy},j)=>[fx-previous.arms[j].fx,fy-previous.arms[j].fy]);
          if(tipVelocity){
            const acceleration=Math.max(...velocity.map((v,j)=>dist(v,tipVelocity[j])));
            assert(acceleration<(action==='Reap'?6:3),label+' abrupt fingertip turn '+acceleration);
          }
          tipVelocity=velocity;
          maxWristStep=Math.max(maxWristStep,step);
          maxGhostStep=Math.max(maxGhostStep,dist(head,previous.head));
          maxTailStep=Math.max(maxTailStep,dist(tail,previous.tail));
          assert(step<26&&maxGhostStep<47&&maxTailStep<65,label+' jump '+[step,maxGhostStep,maxTailStep]);
        }
        previous={arms,head,tail,rise:scene.kitten?.rise};
      }
    }
  }
  console.log({frames,minHandGap,minClearance,maxWristStep,maxBoneError,maxGhostStep,maxTailStep});
}
// Run the real player clock from each held pose to every other pose,
// including changes between a two-handed grip and hanging sleeves.
function inspectHandoffs(contact=false){
  const button={addEventListener(){},setAttribute(){}};
  global.document={querySelector:()=>button,querySelectorAll:()=>[],getElementById:()=>button,addEventListener(){}};
  global.window={addEventListener(){}};
  global.requestAnimationFrame=()=>0;
  const motions=Object.fromEntries(Object.entries(clips).map(([id,[ref]])=>
    [id,require('../production/model/export/'+ref.File)]));
  const ids=[...new Set([...motions.Idle.Curves.map(c=>c.Id),
    'ParamCheek','ParamMouthOpenY','ParamMouthForm','ParamBrowLY','ParamBrowRY'])];
  const params={ids,minimumValues:ids.map(()=>-90),maximumValues:ids.map(()=>90),values:[]};
  let scene,frames=0,pairs=0,previous;
  const update=rig.maidSleeves();
  const player=createPlayer({parameters:params},motions,(dt,cue)=>{
    scene=cast.prepare(cue);
    update(scene,dt,cue.seek);
    for(const {cloth} of scene.arms){
      assert(Math.hypot(...cloth.rim)<=72&&Math.hypot(...cloth.fold)<=42&&Math.hypot(...cloth.lace)<=79);
      assert(Math.abs(Math.hypot(...cloth.axis)-1)<.00001);
    }
  },reactions);
  player.state.hold=true;
  const metrics={};
  // Listen, Look and Wink lack an arm track. They must still release
  // every moving grip, and start the next gesture without a discontinuity.
  const all=Object.keys(motions).filter(id=>id!=='Idle');
  // Starting after a look or wink is a complete lift from rest, with no
  // two-way crossfade. Require the exact unblended drape for each frame.
  const resting=new Map();
  for(const id of all){
    const profile=[];
    player.sample(contact?1.9:0);
    player.play(id);
    for(let i=0;i<=108;i++){
      player.tick(i*1000/60);
      profile.push(scene.arms.map(a=>a.drape));
    }
    resting.set(id,profile);
  }
  for(const from of all)for(const to of all){
    if(from===to)continue;
    pairs++;
    const stroke={Moved:3.1,Grab:3.18,Butterfly:3.5,Pat:4,Fluster:4.65};
    const held={Happy:5.84,Reap:6.53};
    player.sample(contact?1.9:0,from,contact?held[from]||stroke[from]||3.1:2.3);
    player.play(to);
    for(let i=0;i<=108;i++){
      frames++;
      player.tick(i*1000/60);
      const {arms,spirit:p}=scene,[l,r]=arms;
      const measure=(key,value,min=false)=>{
        if(!metrics[key]||(min?value<metrics[key][0]:value>metrics[key][0]))metrics[key]=[value,from,to,i];
      };
      measure('minHandGap',handGap(l,r),true);
      measure('minWristGap',r.wx-l.wx,true);
      if(i){
        const tips=arms.flatMap(fingers),old=previous.arms.flatMap(fingers);
        const fingerStep=1000*Math.max(...tips.map((p,i)=>dist(p,old[i])));
        if(from==='Happy'&&to==='Pat')assert(fingerStep<42,'palm flipped after putting kitten away');
        measure('fingerStep',fingerStep);
        measure('wristStep',Math.max(...arms.map((a,j)=>span(a,previous.arms[j]))));
        measure('ghostStep',Math.hypot(p.x-previous.p.x,p.y-previous.p.y));
        measure('rimStep',Math.max(...arms.map((a,j)=>dist(a.cloth.rim,previous.arms[j].cloth.rim))));
        if(!reactions[from])assert.deepEqual(arms.map(a=>a.drape),resting.get(to)[i],from+' to '+to+' drape '+i);
        else measure('hemStep',Math.max(...arms.map((a,j)=>Math.abs(a.drape-previous.arms[j].drape))));
      }
      previous={arms,p};
    }
    assert.equal(player.state.action,to);
    assert.equal(scene.layers.length,reactions[to]?1:0);
    if(reactions[to])assert.equal(scene.layers[0].name,to);
  }
  console.log({contact,pairs,frames,metrics});
  assert(metrics.minHandGap[0]>24&&metrics.minWristGap[0]>115);
  assert(metrics.rimStep[0]<16);
  assert(metrics.wristStep[0]<26&&metrics.ghostStep[0]<42&&metrics.hemStep[0]<.03);
  if(contact)return;
  // Seeded rapid clicks during approach, transfer and settling.
  let top=0,step=0,drift=0,active=0;
  let seed=2;
  const random=k=>{seed=(seed*16807)%2147483647;return Math.floor(seed/2147483647*k)};
  for(let repeat=0;repeat<28;repeat++){
    const actions=Object.keys(reactions);
    player.sample(0);
    let when=0;
    for(let i=0;i<=380;i++){
      if(i===when){
        player.play(actions[random(actions.length)]);
        when+=9+random(49);
      }
      player.tick(i*1000/60);
      const {arms,spirit:p}=scene;
      if(i){
        step=Math.max(step,...arms.map((a,j)=>span(a,previous.arms[j])));
        drift=Math.max(drift,Math.hypot(p.x-previous.p.x,p.y-previous.p.y));
        top=Math.max(top,...arms.map((a,j)=>Math.abs(a.drape-previous.arms[j].drape)));
        active=Math.max(active,scene.layers.length);
      }
      previous={arms,p};
    }
  }
  console.log({interruptedFrames:28*381,wristStep:step,ghostStep:drift,hemStep:top,active});
  assert(step<26&&drift<42&&top<.07);
}
validator.validateString(source).then(({issues,info})=>{
  console.log('glTF',issues.numErrors,'errors',issues.numWarnings,'warnings',info.totalVertexCount,'vertices');
  assert.equal(issues.numErrors+issues.numWarnings,0);
  inspect();inspectHandoffs();inspectHandoffs(true);
}).catch(e=>{console.error(e);process.exitCode=1});
