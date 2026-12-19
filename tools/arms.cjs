// Exercise the actual attachment renderer with stable, identity Cubism landmarks.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PNG}=require('pngjs');
const atlas=PNG.sync.read(fs.readFileSync(require.resolve('../production/model/ensemble/cast.png')));
const {createCast,sleevePoint}=require('../production/preview/ensemble.js');
const parts=require('../production/model/ensemble/cast.json');
const actions=require('../production/model/ensemble/reactions.json');
const names=new Map(Object.entries(parts).map(([name,rect])=>[rect,name]));
const model={canvasinfo:{PixelsPerUnit:1,CanvasOriginX:0,CanvasOriginY:0},
  parameters:{ids:['ParamOutfit','ParamCheek'],values:[0,0]},
  drawables:{ids:['Eye_Normal','Eye_Fixed','Maid_Bow','Maid_Dress','Ghost','Reaper_Cape'],
    vertexPositions:Array(6).fill(new Float32Array([0,0,5000,0,0,-5000])),indices:Array(6).fill([0,1,2])}};
let list=[];
const cast=createCast(model,parts,actions,(rect,...args)=>{
  assert(args.slice(0,8).every(Number.isFinite)&&(!args[8]||args[8].every(Number.isFinite)),names.get(rect));
  list.push({name:names.get(rect),args});
});
function sample(name,amount,outfit,time=2){
  list=[];model.parameters.values[0]=outfit;
  const scene=cast.prepare({time,layers:[{name,amount}],action:name,elapsed:time,length:6});
  cast.lining();cast.underlay();cast.upper();cast.render();
  return {list,scene:{...scene}};
}
for(const [id,{gesture}] of Object.entries(actions)){
  if(!gesture)continue;
  const reaper=sample(id,1,1).list.map(p=>p.name);
  const maid=sample(id,1,0).list.map(p=>p.name);
  assert(reaper.some(n=>n.startsWith('reaper'))&&!reaper.some(n=>n.startsWith('maid')),id+' 死神装 '+reaper);
  assert(maid.some(n=>n.startsWith('maid'))&&!maid.some(n=>n.startsWith('reaper')),id+' 女仆装 '+maid);
}
// Use the nontransparent texels in the emitted quads, including the same
// UV strip bend as viewer.js. Shared pivots alone cannot detect cutout gaps.
const cloud=new Map();
function samples(part){
  if(!cloud.has(part.name)){
    const [tx,ty,w,h]=parts[part.name],uv=[];
    for(let y=1;y<h;y+=3)for(let x=1;x<w;x+=3){
      if(atlas.data[4*((ty+y)*atlas.width+tx+x)+3]>190)uv.push([x/w,y/h]);
    }
    cloud.set(part.name,uv);
  }
  return cloud.get(part.name);
}
function mask(part){
  const [x,y,w,h,angle,ax,ay,,bend]=part.args,c=Math.cos(angle),s=Math.sin(angle);
  const occupied=new Set();
  for(const [i,j] of samples(part)){
    const dx=(i-ax)*w,dy=(j-ay)*h;
    const row=bend?j/(1-.295*bend[2]):j;
    if(row>1)continue;
    const [xx,yy]=bend?sleevePoint(i,row,w,h,c,s,ax,ay,bend):[c*dx-s*dy,s*dx+c*dy];
    const X=x+xx,Y=y+yy;
    occupied.add(Math.floor(X/6)+1024*Math.floor(Y/6));
  }
  return occupied;
}
function checkSleeve(part,label){
  const [,,w,h,angle,ax,ay,,bend]=part.args,c=Math.cos(angle),s=Math.sin(angle);
  const signed=(a,b,c)=>((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))*Math.sign(w);
  let prev;
  for(let k=0;k<=16;k++){
    const row=[0,1].map(i=>sleevePoint(i,k/16,w,h,c,s,ax,ay,bend));
    if(prev)assert(signed(prev[0],prev[1],row[0])>0&&signed(row[0],prev[1],row[1])>0,label+' sleeve flip '+k);
    prev=row;
  }
}
function overlaps(a,b){
  let count=0;
  for(const k of a)if(b.has(k))count++;
  return count;
}
let frames=0,maxStep=0,maxTurn=0,minWrist=Infinity,minElbow=Infinity,contacts=0;
const clips=require('../production/model/export/Tlipoca.model3.json').FileReferences.Motions;
const ease=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
for(const [id,{gesture,onset,release}] of Object.entries(actions)){
  if(!gesture)continue;
  const duration=require('../production/model/export/'+clips[id][0].File).Meta.Duration;
  let prev;
  for(let i=0;i<=duration*60;i++){
    const t=i/60,amount=ease(t/onset)*ease((duration-t)/release);
    const pair=[0,1].map(outfit=>sample(id,amount,outfit,t));
    assert.deepEqual(pair[0].scene.arms,pair[1].scene.arms);
    for(const [outfit,{list,scene}] of pair.entries()){
      frames++;
      const prefix=outfit?'reaper':'maid',other=outfit?'maid':'reaper';
      assert(!list.some(p=>p.name.startsWith(other)),id+' mixed wardrobe');
      const upper=list.filter(p=>p.name===prefix+'Upper'),bells=list.filter(p=>p.name===prefix+'Bell');
      assert.equal(bells.length,2);assert.equal(upper.length,2);
      for(const [index,r] of scene.arms.entries()){
        const label=[id,prefix,i,index].join(' ');
        if(prev){
          const q=prev[index];
          const step=Math.hypot(q.wx-r.wx,q.wy-r.wy);
          const turn=Math.acos(Math.min(1,Math.max(-1,Math.cos(q.angle-r.angle))));
          maxStep=Math.max(maxStep,step);maxTurn=Math.max(maxTurn,turn);
          assert(step<30&&turn<.21,label+' motion step '+step+' '+turn);
        }
        assert(Math.abs(Math.hypot(r.x-r.sx,r.y-r.sy,r.upperDepth)-336)<.001,label+' upper length');
        assert(Math.abs(Math.hypot(r.wx-r.x,r.wy-r.y,r.foreDepth)-398)<.001,label+' forearm length');
        const bell=bells.find(p=>Math.sign(p.args[2])===-r.dir);
        const arm=upper.find(p=>Math.sign(p.args[2])===-r.dir);
        const matching=p=>Math.hypot(p.args[0]-bell.args[0],p.args[1]-bell.args[1])<.001;
        const hand=list.find(p=>p.name===r.hand&&matching(p))||
          (r.u<.12&&list.find(p=>p.name==='knuckles'&&matching(p)));
        assert(arm&&bell.args[7]===1,label);
        checkSleeve(bell,label);
        assert(hand,label);
        contacts++;
        const cloth=mask(bell);
        const wrist=overlaps(mask(hand),cloth),elbow=overlaps(mask(arm),cloth);
        minWrist=Math.min(minWrist,wrist);minElbow=Math.min(minElbow,elbow);
        assert(wrist>=3&&elbow>=10,label+' contact cells '+wrist+' '+elbow);
      }
    }
    prev=pair[0].scene.arms;
  }
}
console.log('Paired gesture frames',frames,{maxStep,maxTurn,minWrist,minElbow,contacts});
