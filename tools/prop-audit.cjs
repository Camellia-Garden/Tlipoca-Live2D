// Run against an existing offline build. Override sample times in seconds, e.g.
// node tools/prop-audit.cjs --happy=1.8,2,2.2 --reap=1,1.5,2 --switch=.3,.7,1.1
// Compare the same poses at 60 Hz with a previous build:
// node tools/prop-audit.cjs --html=reports/runtime-v22/v21.html --tag=v21 --baseline --stride=1
// node tools/prop-audit.cjs --tag=v22 --stride=1
// --all also scans the full timeline of each action, including both ends.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const {values}=parseArgs({options:{
  happy:{type:'string'},reap:{type:'string'},switch:{type:'string'},
  html:{type:'string',default:'Tlipoca.html'},tag:{type:'string',default:''},
  all:{type:'boolean',default:false},baseline:{type:'boolean',default:false},
  stride:{type:'string',default:'6'}
}});
if(!/^[\w-]*$/.test(values.tag))throw Error('Invalid tag');
const stride=Number(values.stride);
if(!Number.isInteger(stride)||stride<1)throw Error('Expected a positive pixel sampling interval in frames');
const out=path.resolve(__dirname,'../reports/runtime-v22');
const file=name=>path.join(out,'prop-'+(values.tag?values.tag+'-':'')+name);
const schedule={
  Happy:[1.2,1.55,1.72,1.88,2.04,2.22,2.41,2.58,2.76,2.94,3.1,3.24,3.4,3.58,3.76,3.92,4.12,4.33,4.58,5.53],
  Reap:[.44,.8,1,1.15,1.3,1.45,1.6,1.75,1.9,2.05,2.2,2.4,2.6,2.9,3.35,3.78,4.15,4.5,4.85,5.64],
  Switch:[.05,.3,.46,.55,.62,.7,.8,.95,1.2,1.45,1.75,2.1,2.65,3.4,4.55,5.1]
};
for(const key of Object.keys(schedule)){
  const times=values[key.toLowerCase()];
  if(times)schedule[key]=times.split(',').map(Number);
  if(schedule[key].some((v,i,a)=>!(v>=0&&Number.isFinite(v))||i&&v<=a[i-1]))throw Error('Expected increasing times for '+key);
}

// Label only the spare blue channel during the diagnostic repaint. Preserve
// the production vertex shader, depth, alpha, masking and original RG test.
// The hand UV in tools/armature.cjs is distance from the wrist / 100;
// finger geometry has its own range above 1.5.
function instrumentSkin(){
  const proto=WebGLRenderingContext.prototype,source=proto.shaderSource;
  proto.shaderSource=function(shader,code){
    if(this.getShaderParameter(shader,this.SHADER_TYPE)===this.FRAGMENT_SHADER&&
       /uniform float material[,;]/.test(code)&&code.includes('varying vec2 uv;')){
      code=code.replace(/void\s+main\s*\(\s*\)/,'uniform float auditSkin; void paintArm()')+`
        void main(){
          paintArm();
          if(auditSkin>.5&&material==2.){
            float tag=uv.y<-.6?12.:(uv.y<-.2?32.:(uv.y<.2?96.:(uv.y<1.5?160.:224.)));
            gl_FragColor.b=stroke>0.?0.:tag/255.;
          }
        }`;
    }
    if(this.getShaderParameter(shader,this.SHADER_TYPE)===this.FRAGMENT_SHADER&&
       code.includes('uniform vec4 sleeveLip,')){
      // Blue labels only the haunches on repaint. The shoulders and paws
      // can touch a wrist long before the hand actually carries the body.
      code=code.replace(/void\s+main\s*\(\s*\)/,'uniform float auditBody; void paintScene()')+`
        void main(){
          paintScene();
          if(auditBody>.5&&part== -6.&&haunches.w>0.)gl_FragColor.b=gl_FragColor.a;
        }`;
    }
    source.call(this,shader,code);
  };
}

async function capture({first,schedule,stride,full=false}){
  const {player,draw}=window.tlipoca;
  const c=document.querySelector('canvas'),gl=c.getContext('webgl');
  player.stop();player.state.auto=false;player.state.follow=false;
  c.style.cssText='width:400px;height:526px';
  player.sample(0);
  const {width:w,height:h}=c,base=gl.getParameter(gl.CURRENT_PROGRAM);
  // Discover both glTF skin index buffers once. The side is the shoulder
  // on screen, even when a hand reaches across the torso.
  const elements=gl.drawElements,bind=gl.bindBuffer,hands=new Map();
  let tag;
  gl.drawElements=function(...args){
    const program=gl.getParameter(gl.CURRENT_PROGRAM);
    const u=id=>gl.getUniform(program,gl.getUniformLocation(program,id));
    if(program!==base&&u('material')===2){
      tag??=gl.getUniformLocation(program,'auditSkin');
      hands.set(gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING),Number(u('pivot')[0]>600));
    }
    elements.apply(gl,args);
  };
  try{draw()}finally{gl.drawElements=elements}
  if(new Set(hands.values()).size!==2)throw Error('Could not identify both skin meshes');
  if(!tag)throw Error('Missing diagnostic skin uniform');
  const bodyTag=gl.getUniformLocation(base,'auditBody');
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
      gl.uniform1f(tag,1);
      gl.blendColor(side,1-side,1,1);
      gl.blendFuncSeparate(gl.CONSTANT_COLOR,blend[1],blend[2],blend[3]);
      elements.apply(gl,args);
      gl.blendFuncSeparate(...blend);
      gl.uniform1f(tag,0);
    };
    gl.uniform1f(bodyTag,1);
    try{draw();sample(marked)}finally{
      gl.uniform1f(bodyTag,0);
      gl.bindBuffer=bind;gl.drawElements=elements;gl.blendColor(...color);gl.blendFuncSeparate(...blend);
    }
    const visible=[0,0],deep=[0,0],bounds=[null,null],support=new Set();
    const parts=[0,1].map(()=>({forearm:0,wrist:0,palm:0,fingers:0}));
    const names=['forearm','wrist','palm','fingers'];
    for(let i=0,y=1;y<=h;y++)for(let x=1;x<=w;x++,i+=4){
      const r=normal[i]-marked[i],g=normal[i+1]-marked[i+1];
      if(Math.max(r,g)>24){
        const hand=Number(g>r);
        visible[hand]++;mask[y*pitch+x]=hand+1;
        // readPixels is bottom to top. Look for the belly no more than
        // two pixels directly above each visible supporting finger.
        if(hand&&[i+4*w+2,i+8*w+2].some(j=>marked[j]-normal[j]>128))support.add(x);
        const box=bounds[hand]??=[w,h,0,0];
        box[0]=Math.min(box[0],x-1);box[1]=Math.min(box[1],h-y);
        box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],h-y+1);
        // Reject outline and mixed edge samples from the region counts.
        const blue=marked[i+2],region=blue>>6;
        if(marked[i+hand]<=1){
          if(Math.abs(blue-12)<=2){deep[hand]++;parts[hand].forearm++}
          else if(Math.abs(blue-(32+64*region))<=2)parts[hand][names[region]]++;
        }
      }
    }
    return {visible,deep,largest:largestIsland(),bounds,parts,support:support.size};
  }
  function joints(a){
    const p=a.positions,elbow=p[1],wrist=p[9];
    // The average of the four knuckles defines the palm axis, independent
    // of finger curl. Use 3D bones to avoid interpreting foreshortening as flexion.
    const fore=wrist.map((x,i)=>x-elbow[i]);
    const palm=wrist.map((x,i)=>(p[10][i]+p[13][i]+p[16][i]+p[19][i])/4-x);
    const cosine=fore.reduce((v,x,i)=>v+x*palm[i],0)/(Math.hypot(...fore)*Math.hypot(...palm));
    const bend=Math.acos(Math.min(1,Math.max(-1,cosine)))*180/Math.PI;
    const tip=[a.fx-a.wx,a.fy-a.wy];
    return {wrist:[a.wx,a.wy],grip:[a.gx,a.gy],index:[a.fx,a.fy],bend,tip};
  }
  const hz=60,stages=[];
  let clock=0;
  for(const action of full?[first]:[first,first==='Happy'?'Reap':'Happy']){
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
      const {arms,kitten,weapon,reaper}=tlipoca.scene;
      if(reaper)throw Error('Costume changed during '+name);
      const t=frame/hz;
      const row={t,arms:arms.map(joints)};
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
  // Keep the original live switch at the end of the lift. Replay
  // separately through the return so the hidden arm can be checked too.
  if(!full&&first==='Happy'){
    player.sample(0);player.play(first);
    const rows=[];
    for(let i=0;i<=738;i++){
      player.tick(i*1000/hz);
      if(i>=665||i>=300&&i<=636&&i%12===0)rows.push({t:i/hz,...visibility()});
    }
    stages[0].returnRows=rows;
  }
  return {w,h,hz,stages};
}

// Exercise the reset button during contact, the finger orbit and the hold.
// Like capture(), advance the real animation clock at 60 Hz.
function checkReset(){
  const {player}=window.tlipoca;
  player.stop();player.state.auto=false;
  const gl=document.querySelector('canvas').getContext('webgl');
  const cuts={Happy:[1.82,2.32,2.86,3.19,4.12,5.84],Reap:[1.45,2.12,2.48,2.9,3.4,6.53]};
  const results=[];
  for(const [id,times] of Object.entries(cuts))for(const at of times){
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
    results.push({id,at,maxStep});
  }
  return results;
}

// Keep the measurements descriptive. A hidden forearm may be intentional,
// especially when the large cuff turns away or the kitten is tucked in.
function rightHand(rows){
  if(!rows.length)return null;
  const sampled=rows.filter(r=>r.parts);
  const arm=rows.map(r=>r.arms[1]),bend=arm.map(a=>a.bend);
  const span=values=>Math.max(...values)-Math.min(...values);
  const step=values=>values.map((v,i)=>i?Math.abs(v-values[i-1]):0);
  const bearing=[0];
  for(let j=1;j<arm.length;j++){
    const [x,y]=arm[j-1].tip,[u,v]=arm[j].tip;
    bearing.push(bearing[j-1]+180/Math.PI*Math.atan2(x*v-y*u,x*u+y*v));
  }
  const parts={};
  for(const key of ['forearm','wrist','palm','fingers']){
    const a=sampled.map(r=>r.parts[1][key]).sort((x,y)=>x-y);
    if(a.length)parts[key]={min:a[0],median:a[Math.floor(a.length/2)],max:a.at(-1),zero:a.filter(v=>!v).length};
  }
  const flex=step(bend),turn=step(bearing);
  const peakBendStep=Math.max(...flex),peakTipAngleStep=Math.max(...turn);
  return {time:[rows[0].t,rows.at(-1).t],frames:rows.length,pixelFrames:sampled.length,parts,
    bendRange:[Math.min(...bend),Math.max(...bend)],
    peakBendStep,peakBendTime:rows[flex.indexOf(peakBendStep)].t,
    peakTipAngleStep,peakTipAngleTime:rows[turn.indexOf(peakTipAngleStep)].t,
    relativeTipSpan:[0,1].map(k=>span(arm.map(a=>a.tip[k]))),relativeTipAngle:span(bearing)};
}

async function main(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:960,height:840}});
    await page.addInitScript(instrumentSkin);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(__dirname,'..',values.html)).href);
    await page.waitForFunction(()=>window.tlipoca);
    const report={schedule,stride,coordinates:'Shoulder frame, screen left then right. Visible area and largest connected area in framebuffer pixels.',
      bounds:'Hand extent [left,top,right,bottom) in framebuffer pixels, top-left origin. Null if hidden.',
      parts:'Visible interior pixels per skin region. Forearm below -20, wrist -20 to +20, palm above +20 model units in bind pose. Fingers counted separately.',
      angles:'Degrees. Bend is elbow-wrist to wrist-knuckles in 3D. Tip is projected index relative to wrist in shoulder coordinates. Relative tip angle is the unwrapped bearing span.',
      support:'Columns with visible kitten belly within two pixels above the right hand.',
      right:{},runs:{},returns:{}};
    if(values.all){
      const motions=require('../production/model/export/Tlipoca.model3.json').FileReferences.Motions;
      const names=await page.locator('[data-act]').evaluateAll(all=>all.map(b=>b.dataset.act));
      const data={};
      for(const first of names){
        const length=require('../production/model/export/'+motions[first][0].File).Meta.Duration;
        const {stages:[{rows}]}=await page.evaluate(capture,{first,stride,full:true,schedule:{[first]:[0,length-1/60]}});
        const visible=rows.filter(r=>r.visible);
        data[first]=visible;
        const split=[0,1].map(j=>{
          const score=r=>r.visible[j]-r.largest[j];
          const worst=visible.reduce((a,b)=>score(a)>score(b)?a:b);
          return score(worst)+' at '+worst.t.toFixed(3);
        });
        const buried=[0,1].map(j=>Math.max(...visible.map(r=>r.deep[j])));
        // Hands may intentionally disappear behind the kitten. Outside
        // the two prop actions, check both islands and exposed deep skin.
        if(!values.baseline)for(const r of visible){
          if(first==='Happy'){
            if(r.deep[1]>4)throw Error('Forearm through supporting sleeve at '+r.t);
            if(r.t>1.55&&r.t<3.8&&r.arms[0].bend>80)throw Error('Bent reaching wrist at '+r.t);
          }else if(first!=='Reap'&&r.visible.some((n,j)=>n-r.largest[j]>32||r.deep[j]>4))
            throw Error('Split hand or exposed forearm '+first+' '+r.t);
        }
        console.log(first,visible.length,'pixels outside largest hand component',...split,'deep forearm',...buried);
      }
      fs.writeFileSync(file('hands.json'),JSON.stringify(data,(_,v)=>typeof v==='number'?Number(v.toFixed(4)):v));
    }
    for(const first of ['Happy','Reap']){
      const {w,h,hz,stages}=await page.evaluate(capture,{first,schedule,stride});
      Object.assign(report,{w,h,hz});
      for(const {name,rows,jpg,returnRows} of stages){
        const key='maid-'+name;
        fs.writeFileSync(file(key+'.jpg'),Buffer.from(jpg,'base64'));
        report.runs[key]=rows;
        if(returnRows)report.returns[key]=returnRows;
        const measured=rows.filter(r=>r.visible);
        const pickup=measured.filter(r=>r.t>=1.55&&r.t<=4.5);
        const focus=name==='Happy'&&pickup.length?pickup:measured;
        const ranges=[0,1].map(i=>{
          const areas=focus.map(r=>r.visible[i]);
          return {min:Math.min(...areas),max:Math.max(...areas),hidden:focus.filter(r=>!r.visible[i]).map(r=>+r.t.toFixed(2))};
        });
        console.log(key,JSON.stringify(ranges));
        if(name==='Happy'||name==='Reap'){
          const subset=rows.filter(r=>name==='Happy'?r.t>=1.55&&r.t<=4.5:r.summon?.[0]>0&&r.summon[0]<1);
          report.right[key]=rightHand(subset);
          console.log(key,'right',JSON.stringify(report.right[key],(_,v)=>typeof v==='number'?+v.toFixed(2):v));
        }
      }
    }
    if(!values.baseline){
      for(const [name,rows] of Object.entries(report.returns)){
        const lift=report.runs[name].filter(r=>r.visible&&r.t>=3.3&&r.t<=4.2);
        const lower=rows.filter(r=>r.t>=11.2&&r.t<=12.25);
        const hold=rows.filter(r=>r.t>=5&&r.t<=10.6);
        for(const r of [...lift,...lower])if(!r.support)throw Error('Lost kitten support '+name+' '+r.t);
        for(const r of hold)if(r.largest[1]>10)throw Error('Fingers through cuff '+name+' '+r.t);
        const transfer=report.runs[name+'-to-Reap'].filter(r=>r.visible&&r.cat?.[2]>.7&&r.cat[3]<.22);
        for(const r of transfer)if(!r.support)throw Error('Dropped kitten while switching '+name+' '+r.t);
        console.log(name,'supported lift/return/switch, tucked hand',lift.length,lower.length,transfer.length,hold.length);
      }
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
          if(name.endsWith('Happy')&&t>=1.55&&t<=4.5&&
            (row.arms[1].bend>45||row.parts?.[1].wrist<35))throw Error('Folded or hidden supporting wrist '+name+' '+t);
          if(name.endsWith('Happy')&&t>=4.1&&t<=4.4&&row.parts?.[1].wrist<95)
            throw Error('Narrow wrist during inward roll '+name+' '+t);
          if(name.endsWith('Reap')&&row.summon){
            const [orbit,handle,blade]=row.summon;
            if(orbit>0&&orbit<1&&row.parts){
              const {wrist,forearm}=row.parts[1];
              if(wrist<110||forearm<270)throw Error('Cuff covers the casting wrist '+name+' '+t);
            }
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
