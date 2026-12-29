// The sleeve simulator lives in portrait space, upstream of projection.
// Give it a known wrist path, then check the actual composited frames in Edge.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {build,output}=require('../production/preview/build-offline.cjs');
const {maidSleeves}=require('../production/preview/armature.js');
function pulse(rate){
  const update=maidSleeves(),result=[];
  const positions=Array.from({length:10},()=>[0,0,0]);
  positions[1]=[0,-.398,0];
  for(let i=0;i<=2*rate;i++){
    const time=i/rate;
    const arm={rotation:[1,0],origin:[Math.min(time,.5)*630,0],positions};
    update({arms:[arm],time},1/rate);
    if(i%(rate/30)===0)result.push(arm.cloth.rim[0]);
    if(i===rate/2){
      assert(arm.cloth.rim[0]<arm.cloth.fold[0]&&arm.cloth.fold[0]<0);
      const v=arm.cloth;
      update({arms:[arm],time},0);
      assert.equal(v,arm.cloth);
    }
  }
  assert(result[15]<-30&&Math.max(...result.slice(15))>6);
  assert(Math.abs(result.at(-1))<.5);
  return result;
}
async function check(){
  const a=pulse(30),b=pulse(60),c=pulse(120);
  assert(a.every((v,i)=>Math.abs(v-b[i])+Math.abs(v-c[i])<1e-6));
  console.log({stop:a[15],rebound:Math.max(...a),settled:a.at(-1)});
  build();
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1000,height:850}});
    await page.goto(pathToFileURL(output).href);
    await page.waitForFunction(()=>window.tlipoca);
    // Compare untouched idle and expression-only animations to the last
    // version. The optional full comparison is for identical geometry.
    const control=process.env.TLIPOCA_V21_HTML;
    const oldFile=control||process.env.TLIPOCA_V20_HTML;
    if(oldFile){
      await page.evaluate(html=>{
        const iframe=document.createElement('iframe');
        iframe.style.cssText='position:absolute;left:-1100px;top:0;width:1000px;height:850px';
        iframe.srcdoc=html;document.body.append(iframe);
      },fs.readFileSync(oldFile,'utf8'));
      await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.tlipoca);
    }
    const stats=await page.evaluate(control=>{
      const old=document.querySelector('iframe')?.contentWindow;
      const {player}=tlipoca;
      const read=view=>{
        const {model,player}=view.tlipoca;
        player.stop();
        const canvas=view.document.querySelector('canvas');
        canvas.style.cssText='width:384px;height:504px';
        const gl=canvas.getContext('webgl');
        return (id,t,outfit,dt=0)=>{
          model.parameters.values[model.parameters.ids.indexOf('ParamOutfit')]=outfit;
          player.sample(t,id,t,dt);
          const bytes=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
          if(gl.getError())throw Error('WebGL read failed');
          return new Uint32Array(bytes.buffer);
        };
      };
      const current=read(window),prior=old&&read(old);
      const diff=(a,b)=>{
        if(a.length!==b.length)throw Error('Viewport mismatch');
        let n=0;
        for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;
        return n;
      };
      let frames=0,changed=0;
      const mismatches=[];
      if(prior){
        const cases=control?['Listen','Look','Wink','Amazed','Nervous','Victory','Sleep']:Object.keys(tlipoca.reactions);
        for(const id of cases)for(const t of [.67,2.2,3.8]){
          const a=current(id,t,0),b=prior(id,t,0),n=diff(a,b);
          if(n){
            const i=a.findIndex((v,k)=>v!==b[k]);
            mismatches.push([id,t,n,i,a[i].toString(16),b[i].toString(16)]);
          }
          changed+=n;
          frames++;
        }
        if(diff(current('',0,0),prior('',0,0)))throw Error('Neutral maid pose drifted');
      }
      current('',0,0);
      let peak=0;
      for(let i=1;i<47;i++){
        player.sample(i/60,'Reach',i/60,1/60);
        peak=Math.max(peak,Math.hypot(...tlipoca.scene.arms[1].cloth.rim));
      }
      const moving=current('Reach',47/60,0,1/60);
      const lag=JSON.stringify(tlipoca.scene.arms[1].cloth);
      const p=tlipoca.model.parameters,index=p.ids.indexOf('ParamOutfit');
      // Even a legacy integration writing the former costume parameter
      // must leave both the rendered dress and its momentum unchanged.
      if(index>=0)p.values[index]=1;
      tlipoca.draw();
      if(tlipoca.scene.reaper||index>=0&&p.values[index]!==0)throw Error('Outfit override accepted');
      if(JSON.stringify(tlipoca.scene.arms[1].cloth)!==lag)throw Error('Redraw advanced simulation');
      // Check the same trajectory with an attempted mid-motion override.
      // The first visible frame back in the maid costume must match.
      current('',0,0);
      for(let i=1;i<47;i++){
        if(index>=0)p.values[index]=Number(i>12);
        player.sample(i/60,'Reach',i/60,1/60);
      }
      const back=current('Reach',47/60,0,1/60);
      if(diff(moving,back))throw Error('Override changed the sleeve trajectory');
      const frozen=current('Reach',47/60,0);
      const response=diff(moving,frozen);
      if(tlipoca.scene.arms[1].cloth.rim.some(v=>v!==0))throw Error('Seek retained velocity');
      return {frames,changed,peak,response,mismatches};
    },!!control);
    console.log(stats);
    assert.equal(stats.changed,0,'Maid pose changed');
    assert(stats.peak>25&&stats.peak<=72&&stats.response>350);
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
