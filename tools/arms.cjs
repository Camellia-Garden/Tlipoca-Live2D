// Test the same glTF joints and moving ghost as the player. See tools/face.cjs
// for independent root registration on deformed Cubism geometry in the browser.
const assert=require('node:assert/strict');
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
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const span=(a,b)=>Math.hypot(a.wx-b.wx,a.wy-b.wy);
function inspect(){
  for(const id of ['maidUpper','maidBell','reaperUpper','reaperBell','knuckles','surprised','shyGhost','puffed','dizzy','squint'])
    assert(!parts[id],id+' obsolete sprite');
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
  let frames=0,maxWristStep=0,maxGhostStep=0,maxTailStep=0,minClearance=Infinity,maxBoneError=0;
  for(const [action,{onset,release,gesture}] of Object.entries(reactions)){
    const length=require('../production/model/export/'+clips[action][0].File).Meta.Duration;
    for(const outfit of [0,1]){
      model.parameters.values[0]=outfit;
      let previous;
      for(let i=0;i<=Math.round(length*60);i++){
        frames++;
        const time=i/60,amount=ease(time/onset)*ease((length-time)/release);
        const scene=cast.prepare({time,action,elapsed:time,length,layers:[{name:action,amount}]});
        cast.lining();cast.underlay();cast.behind();cast.render();
        const {arms,spirit:p}=scene,[l,r]=arms;
        const label=[action,outfit,i].join(' ');
        assert(r.wx>l.wx,label+' crossed wrists');
        if(gesture==='shy'||gesture==='palms')assert(r.wx-l.wx>192,label+' crossed cuffs');
        const gap=dist(l.positions[9],r.positions[9])*1000;
        minClearance=Math.min(minClearance,gap);
        assert(gap>190,label+' wrist clearance '+gap);
        for(const arm of arms){
          const {positions:m,matrices}=arm;
          assert(matrices.every(Number.isFinite));
          maxBoneError=Math.max(maxBoneError,Math.abs(1000*dist(m[0],m[1])-336),Math.abs(1000*dist(m[1],m[9])-398));
          assert(maxBoneError<.001,label+' bone length');
        }
        const [tx,ty]=p.tail,c=Math.cos(p.rotation),s=Math.sin(p.rotation);
        const tail=[p.x+tx*c*p.sx-ty*s*p.sy,p.y+ty*c*p.sy+tx*s*p.sx];
        assert(Math.abs(tx)<182&&ty<333&&ty>0,label+' tail outside surface '+p.tail);
        if(gesture==='grip'&&amount===1)assert(dist(tail,[l.gx+9,l.gy+4])<.001,label+' loose grip');
        const head=[p.x,p.y];
        if(previous){
          const step=Math.max(...arms.map((arm,j)=>span(arm,previous.arms[j])));
          maxWristStep=Math.max(maxWristStep,step);
          maxGhostStep=Math.max(maxGhostStep,dist(head,previous.head));
          maxTailStep=Math.max(maxTailStep,dist(tail,previous.tail));
          assert(step<26&&maxGhostStep<47&&maxTailStep<65,label+' jump '+[step,maxGhostStep,maxTailStep]);
        }
        previous={arms,head,tail};
      }
    }
  }
  console.log({frames,minClearance,maxWristStep,maxBoneError,maxGhostStep,maxTailStep});
}
validator.validateString(source).then(({issues,info})=>{
  console.log('glTF',issues.numErrors,'errors',issues.numWarnings,'warnings',info.totalVertexCount,'vertices');
  assert.equal(issues.numErrors+issues.numWarnings,0);
  inspect();
}).catch(e=>{console.error(e);process.exitCode=1});
