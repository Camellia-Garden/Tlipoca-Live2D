// Run against an existing offline build. Override sample times in seconds, e.g.
// node tools/prop-audit.cjs --happy=1.8,2,2.2 --reap=1,1.5,2 --switch=.3,.7,1.1
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const {values}=parseArgs({options:{
  happy:{type:'string'},reap:{type:'string'},switch:{type:'string'},
  html:{type:'string',default:'Tlipoca.html'},tag:{type:'string',default:''},
  baseline:{type:'boolean',default:false},
  stride:{type:'string',default:'6'}
}});
if(!/^[\w-]*$/.test(values.tag))throw Error('Invalid tag');
const stride=Number(values.stride);
if(!Number.isInteger(stride)||stride<1)throw Error('Expected a positive pixel sampling interval in frames');
const out=path.resolve(__dirname,'../reports/runtime-v16');
const file=name=>path.join(out,'prop-'+(values.tag?values.tag+'-':'')+name);
const schedule={
  Happy:[1.2,1.55,1.72,1.88,2.04,2.22,2.41,2.58,2.76,2.94,3.1,3.24,3.4,3.58,3.76,3.92,4.12,4.33,4.58,5.53],
  Reap:[.44,.8,1,1.15,1.3,1.45,1.6,1.75,1.9,2.05,2.2,2.4,2.6,2.9,3.35,3.78,4.15,4.5,4.85,5.64],
  Switch:[.05,.3,.55,.75,.95,1.2,1.45,1.75,2.1,2.65,3.4,4.55]
};
for(const key of Object.keys(schedule)){
  const times=values[key.toLowerCase()];
  if(times)schedule[key]=times.split(',').map(Number);
  if(schedule[key].some((v,i,a)=>!(v>=0&&Number.isFinite(v))||i&&v<=a[i-1]))throw Error('Expected increasing times for '+key);
}

async function capture({first,outfit,schedule,stride}){
  const {player,draw,model}=window.tlipoca;
  const c=document.querySelector('canvas'),gl=c.getContext('webgl');
  player.stop();player.state.auto=false;player.state.follow=false;
  c.style.cssText='width:400px;height:526px';
  model.parameters.values[model.parameters.ids.indexOf('ParamOutfit')]=outfit;
  player.sample(0);
  const {width:w,height:h}=c,base=gl.getParameter(gl.CURRENT_PROGRAM);
  // Discover both glTF skin index buffers once. The side is the shoulder
  // on screen, even when a hand reaches across the torso.
  const elements=gl.drawElements,bind=gl.bindBuffer,hands=new Map();
  gl.drawElements=function(...args){
    const program=gl.getParameter(gl.CURRENT_PROGRAM);
    const u=id=>gl.getUniform(program,gl.getUniformLocation(program,id));
    if(program!==base&&u('material')===2)
      hands.set(gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING),Number(u('pivot')[0]>600));
    elements.apply(gl,args);
  };
  try{draw()}finally{gl.drawElements=elements}
  if(new Set(hands.values()).size!==2)throw Error('Could not identify both skin meshes');
  const normal=new Uint8Array(w*h*4),marked=new Uint8Array(normal.length);
  const sample=bytes=>gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  const blend=['BLEND_SRC_RGB','BLEND_DST_RGB','BLEND_SRC_ALPHA','BLEND_DST_ALPHA'].map(k=>gl.getParameter(gl[k]));
  const color=gl.getParameter(gl.BLEND_COLOR);
  // Eight-connected islands expose broken outlines, even when the total
  // visible area of the hand looks plausible. A cuff can split them by design.
  const pitch=w+2,mask=new Uint8Array(pitch*(h+2)),queue=new Int32Array(mask.length);
  const offsets=[-pitch-1,-pitch,-pitch+1,-1,1,pitch-1,pitch,pitch+1];
  function largestIsland(){
    const largest=[0,0];
    for(let pos=0;pos<mask.length;pos++){
      const id=mask[pos];
      if(!id)continue;
      let n=1;
      queue[0]=pos;mask[pos]=0;
      for(let j=0;j<n;j++)for(const delta of offsets){
        const k=queue[j]+delta;
        if(mask[k]===id){queue[n++]=k;mask[k]=0}
      }
      largest[id-1]=Math.max(largest[id-1],n);
    }
    return largest;
  }
  // Draw the identical pose once more. Suppress only red on the screen-left
  // hand and green on the right. Preserve depth writes, alpha and all masks.
  // The difference counts visible pixels after sleeve and prop occlusion.
  function visibility(){
    sample(normal);
    let side;
    gl.bindBuffer=function(target,buffer){
      if(target===gl.ELEMENT_ARRAY_BUFFER)side=hands.get(buffer);
      bind.call(gl,target,buffer);
    };
    gl.drawElements=function(...args){
      if(side===undefined)return elements.apply(gl,args);
      gl.blendColor(side,1-side,1,1);
      gl.blendFuncSeparate(gl.CONSTANT_COLOR,blend[1],blend[2],blend[3]);
      elements.apply(gl,args);
      gl.blendFuncSeparate(...blend);
    };
    try{draw();sample(marked)}finally{
      gl.bindBuffer=bind;gl.drawElements=elements;gl.blendColor(...color);gl.blendFuncSeparate(...blend);
    }
    const visible=[0,0];
    for(let i=0,y=1;y<=h;y++)for(let x=1;x<=w;x++,i+=4){
      const r=normal[i]-marked[i],g=normal[i+1]-marked[i+1];
      if(Math.max(r,g)>24){
        const hand=Number(g>r);
        visible[hand]++;mask[y*pitch+x]=hand+1;
      }
    }
    return {visible,largest:largestIsland()};
  }
  const hz=60,stages=[];
  let clock=0;
  for(const action of [first,first==='Happy'?'Reap':'Happy']){
    const switched=action!==first,name=switched?first+'-to-'+action:action;
    const frames=new Set(schedule[switched?'Switch':action].map(t=>Math.round(t*hz)));
    const close=action==='Happy'&&!switched;
    const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
    const width=close?340:252,height=close?288:332;
    sheet.width=width*4;sheet.height=(height+23)*Math.ceil(frames.size/4);
    ctx.fillStyle='#22212a';ctx.fillRect(0,0,sheet.width,sheet.height);
    const rows=[];
    player.play(action);
    const end=Math.max(...frames);
    for(let frame=0,cell=0;frame<=end;frame++){
      if(frame)clock++;
      if(!frame&&switched)draw();
      else player.tick(1000*clock/hz);
      const {arms,kitten,weapon}=tlipoca.scene;
      const t=frame/hz;
      const row={t,arms:arms.map(a=>({wrist:[a.wx,a.wy],grip:[a.gx,a.gy],index:[a.fx,a.fy]}))};
      if(kitten)row.cat=[kitten.cx,kitten.cy,kitten.rise,kitten.nest];
      if(weapon){
        row.scythe=[weapon.x,weapon.y,weapon.shaft];
        row.summon=[weapon.orbit,weapon.handle,weapon.blade,weapon.caught];
      }
      rows.push(row);
      if(frames.has(frame)){
        const x=(cell%4)*width,y=Math.floor(cell++/4)*(height+23);
        ctx.fillStyle='#958fa2';ctx.fillRect(x,y,width-1,height);
        if(close)ctx.drawImage(c,w*.06,h*.336,w*.88,w*.88*height/width,x,y,width-1,height);
        else ctx.drawImage(c,x,y,width-1,height);
      }
      if(frames.has(frame)||frame%stride===0){
        Object.assign(row,visibility());
        if(frames.has(frame)){
          const x=((cell-1)%4)*width,y=Math.floor((cell-1)/4)*(height+23);
          ctx.fillStyle='#fff7f2';ctx.font='14px monospace';
          ctx.fillText(t.toFixed(2)+'s   L '+row.visible[0]+'   R '+row.visible[1],x+8,y+height+17);
        }
      }
    }
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error during '+name);
    stages.push({name,rows,jpg:sheet.toDataURL('image/jpeg',.95).split(',')[1]});
  }
  return {w,h,hz,stages};
}

// Exercise the reset button during contact, the finger orbit and the hold.
// Like capture(), advance the real animation clock at 60 Hz.
function checkReset(){
  const {player,model}=window.tlipoca;
  player.stop();player.state.auto=false;
  const gl=document.querySelector('canvas').getContext('webgl');
  const cuts={Happy:[1.82,2.32,2.86,3.19,4.12,5.84],Reap:[1.45,2.12,2.48,2.9,3.4,6.53]};
  const results=[];
  for(const outfit of [0,1])for(const [id,times] of Object.entries(cuts))for(const at of times){
    model.parameters.values[model.parameters.ids.indexOf('ParamOutfit')]=outfit;
    player.sample(0);player.play(id);
    let frame=0;
    for(;frame<=Math.round(at*60);frame++)player.tick(frame*1000/60);
    document.querySelector('#reset').click();
    let maxStep=0,prev=tlipoca.scene.arms.map(a=>[a.wx,a.wy]);
    for(let j=0;j<=190;j++){
      player.tick((j+frame)*1000/60);
      const {arms,weapon:w}=tlipoca.scene;
      if(w?.handle&&Math.hypot(w.x-arms[1].gx,w.y-arms[1].gy)>.01)throw Error('Lost grip on reset '+at);
      if((w?.handle||w?.blade)&&at<2.35)throw Error('Weapon after cancelling the orbit '+at);
      const next=arms.map(a=>[a.wx,a.wy]);
      next.forEach(([x,y],i)=>{maxStep=Math.max(maxStep,Math.hypot(x-prev[i][0],y-prev[i][1]))});
      prev=next;
    }
    const scene=tlipoca.scene;
    if(gl.getError()||scene.weapon||scene.kitten||scene.pickup||player.state.action)
      throw Error('Stale prop or drawing error on reset '+id+' '+at);
    results.push({outfit,id,at,maxStep});
  }
  return results;
}

async function main(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:960,height:840}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(__dirname,'..',values.html)).href);
    await page.waitForFunction(()=>window.tlipoca);
    const report={schedule,stride,coordinates:'Shoulder frame, screen left then right. Visible area and largest connected area in framebuffer pixels.',runs:{}};
    for(const outfit of [0,1])for(const first of ['Happy','Reap']){
      const {w,h,hz,stages}=await page.evaluate(capture,{first,outfit,schedule,stride});
      Object.assign(report,{w,h,hz});
      for(const {name,rows,jpg} of stages){
        const key=(outfit?'reaper-':'maid-')+name;
        fs.writeFileSync(file(key+'.jpg'),Buffer.from(jpg,'base64'));
        report.runs[key]=rows;
        const measured=rows.filter(r=>r.visible);
        const pickup=measured.filter(r=>r.t>=1.55&&r.t<=4.5);
        const focus=name==='Happy'&&pickup.length?pickup:measured;
        const ranges=[0,1].map(i=>{
          const areas=focus.map(r=>r.visible[i]);
          return {min:Math.min(...areas),max:Math.max(...areas),hidden:focus.filter(r=>!r.visible[i]).map(r=>+r.t.toFixed(2))};
        });
        console.log(key,JSON.stringify(ranges));
      }
    }
    if(!values.baseline){
      report.resets=await page.evaluate(checkReset);
      const peak=Math.max(...report.resets.map(r=>r.maxStep));
      console.log('Resets',report.resets.length,'max wrist step',peak);
      if(!(peak<32))throw Error('Abrupt reset '+JSON.stringify(report.resets));
    }
    if(errors.length)throw Error(errors.join('\n'));
    fs.writeFileSync(file('audit.json'),JSON.stringify(report,(_,v)=>typeof v==='number'?Number(v.toFixed(4)):v));
    // The reference tuck deliberately covers both wrists. Only require
    // continuous hand visibility through extraction and the lift.
    if(!values.baseline){
      for(const [name,rows] of Object.entries(report.runs)){
        if(name.includes('-to-'))continue;
        for(const row of rows){
          const t=row.t;
          if(name.endsWith('Happy')&&t>=1.55&&t<=4.5&&row.largest?.some(n=>n<30))
            throw Error('Lost hand during pickup '+name+' '+t);
          if(name.endsWith('Reap')&&row.summon){
            const [,handle,blade]=row.summon;
            if(t<2.45&&(handle||blade))throw Error('Premature weapon '+t);
            if(handle&&Math.hypot(...row.arms[1].grip.map((x,i)=>x-row.scythe[i]))>.01)
              throw Error('Lost grip '+name+' '+t);
          }
        }
      }
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
