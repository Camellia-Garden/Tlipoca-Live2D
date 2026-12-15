const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {createServer}=require('../production/preview/serve.cjs');
const {build,output}=require('../production/preview/build-offline.cjs');
const dest=path.resolve(__dirname,'../reports/runtime-v02');
async function ready(page){
  await page.waitForFunction(()=>window.tlipoca?.player.state.time>.08,null,{timeout:12000});
  const startup=await page.evaluate(()=>{
    const {player,model,snapshot}=tlipoca;
    const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl');
    const s=Math.min(canvas.width/1402,canvas.height/1842);
    const rgba=new Uint8Array(4);
    gl.readPixels(Math.floor(canvas.width/2),Math.floor(s*(1770-18-482)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    const finite=snapshot().meshes.every(mesh=>mesh.vertices.every(Number.isFinite));
    window.original=model;player.stop();player.sample(0);
    return {opaque:rgba[3]===255,finite,error:gl.getError()};
  });
  assert.deepEqual(startup,{opaque:true,finite:true,error:0});
  return page.evaluate(()=>tlipoca.snapshot());
}
async function check(){
  fs.mkdirSync(dest,{recursive:true});build();
  const server=createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
    const page=await browser.newPage({viewport:{width:1000,height:810}});
    const errors=[];
    function watch(tab){
      tab.on('pageerror',e=>errors.push(e.message));
      tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
    }
    watch(page);
    await page.goto('http://127.0.0.1:'+server.address().port);
    const initial=await ready(page);
    assert.equal(initial.meshes.length,22);
    assert.equal(initial.params.ParamOutfit,0);assert.equal(initial.params.ParamEyeMode,0);
    const geometry=await page.evaluate(require('./geometry.cjs'));
    for(const [key,value] of Object.entries(geometry.peakPercent))
      assert(value<(key.startsWith('chin')?4:1),key+' '+value+'%');
    assert(geometry.rise.collar>14&&Math.abs(geometry.rise.hem)<3);
    const results=[];
    for(const sample of [[0],[1.74],[2.16],[2.24],[9.83],[4,'Nod',.8],[8,'Listen',1.4],
      [15,'Look',1.3],[16,'Look',3.6],[19,'Wink',1.1],[32]]){
      const states=await page.evaluate(args=>{
        const {player,model,snapshot}=tlipoca;
        player.sample(...args);
        const base=snapshot(),clock=JSON.stringify(player.state);
        const output=[];
        for(const [o,e] of [[0,0],[0,1],[1,1],[1,0],[0,0]]){
          for(const [id,value] of [['ParamOutfit',o],['ParamEyeMode',e]]){
            document.querySelector('[data-id="'+id+'"] button[value="'+value+'"]').click();
          }
          const now=snapshot();
          if(tlipoca.model!==window.original||model!==window.original||clock!==JSON.stringify(player.state))throw Error('reset');
          const expected={...base.params,ParamOutfit:o,ParamEyeMode:e};
          for(const [id,v] of Object.entries(now.params))if(v!==expected[id])throw Error('pose changed '+id);
          const lids={Lid_Left:1-expected.ParamEyeLOpen,Lid_Right:(1-e)*(1-expected.ParamEyeROpen),
            Lid_Twin:e*(1-expected.ParamEyeROpen),Eye_Normal:1-e,Eye_Split:e};
          for(const [i,{id,vertices,opacity}] of now.meshes.entries()){
            if(!vertices.every((v,k)=>v===base.meshes[i].vertices[k]))throw Error('vertices changed '+id);
            const target=id.startsWith('Maid_')?1-o:id.startsWith('Reaper_')?o:lids[id]??1;
            // Core snaps values close to keyforms to the endpoint.
            if(!(Math.abs(opacity-target)<.001))throw Error(id+' '+target+' vs '+opacity);
          }
          output.push({o,e,left:expected.ParamEyeLOpen,right:expected.ParamEyeROpen});
        }
        return output;
      },sample);
      results.push({sample,states});
    }
    assert(results[2].states[0].left>0&&results[2].states[0].left<1);
    for(const i of [3,4,5])assert(results[i].states[0].left<.001);
    assert.equal(results[9].states[0].left,1);assert.equal(results[9].states[0].right,0);
    const getState=()=>page.evaluate(()=>tlipoca.snapshot());
    assert.deepEqual(await getState(),initial);
    await page.evaluate(()=>tlipoca.player.sample(0));
    for(const [o,e] of [[0,0],[0,1],[1,1],[1,0]]){
      await page.locator('[data-id="ParamOutfit"] button[value="'+o+'"]').click();
      await page.locator('[data-id="ParamEyeMode"] button[value="'+e+'"]').click();
      await page.screenshot({path:path.join(dest,'model-'+o+e+'.png')});
    }
    const before=await getState();
    await page.getByText('面部',{exact:true}).click();
    assert.deepEqual(await getState(),before);
    await page.getByText('继续',{exact:true}).click();
    const timing=await page.evaluate(()=>{
      const {player,snapshot}=tlipoca;
      const run=player.tick;
      run(-3);run(-12);run(16);run(50000);
      const afterGap=player.state.time;
      player.pause(true);run(60000);
      if(player.state.time!==afterGap)throw Error('pause');
      player.pause(false);
      let time=62000;
      const step=(n=1)=>{for(let i=0;i<n;i++)run(time+=50)};
      step();
      const c=document.querySelector('canvas'),b=c.getBoundingClientRect();
      c.dispatchEvent(new PointerEvent('pointermove',{clientX:b.right-1,clientY:b.top+3,pointerType:'mouse'}));
      step(20);
      const follow=snapshot().params;
      c.dispatchEvent(new PointerEvent('pointerleave'));
      step(30);
      const reset=snapshot().params;
      for(const key of ['Nod','Look','Listen','Wink']){
        const params=snapshot().params;
        document.querySelector('[data-act="'+key+'"]').click();
        if(player.state.action!==key||JSON.stringify(params)!==JSON.stringify(snapshot().params))throw Error('interruption');
        step(9);
      }
      step(65);
      if(player.state.action!=='')throw Error('recovery');
      c.click();
      if(player.state.action!=='Wink')throw Error('tap');
      step(10);
      const current=JSON.stringify(player.state);
      document.querySelector('[data-id="ParamOutfit"] button[value="0"]').click();
      document.querySelector('[data-id="ParamEyeMode"] button[value="1"]').click();
      if(current!==JSON.stringify(player.state))throw Error('live switch');
      player.pause(true);
      return {afterGap,follow:follow.ParamEyeBallX,reset:reset.ParamEyeBallX,elapsed:player.state.elapsed};
    });
    assert(timing.afterGap>0&&timing.afterGap<=.1&&timing.follow>.9&&Math.abs(timing.reset)<.05&&timing.elapsed>.4,JSON.stringify(timing));
    await page.setViewportSize({width:390,height:844});
    await page.getByText('三眼',{exact:true}).click();
    await page.getByText('死神装',{exact:true}).click();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:path.join(dest,'phone.png')});
    // Exercise several idle cycles without forcing the GPU to render 14,400 frames.
    const autoplay=await page.evaluate(async()=>{
      const {createPlayer,compileClip}=await import('/animation.js');
      const refs=(await (await fetch('Tlipoca.model3.json')).json()).FileReferences;
      const clips={};
      for(const [key,[ref]] of Object.entries(refs.Motions))clips[key]=await (await fetch(ref.File)).json();
      const idle=compileClip(clips.Idle);
      const model=Live2DCubismCore.Model.fromMoc(tlipoca.moc);
      const p=model.parameters,get=id=>p.values[p.ids.indexOf(id)];
      const player=createPlayer(model,clips,()=>model.update());
      player.stop();
      const canvas=document.querySelector('canvas'),rect=canvas.getBoundingClientRect();
      const move=x=>canvas.dispatchEvent(new PointerEvent('pointermove',{
        pointerType:'mouse',clientX:rect.left+x*rect.width,clientY:rect.top+10}));
      move(.04);
      const actions=[];
      let previous='',closed,closedEnd;
      for(let i=0;i<=14400;i++){
        if(i===836)move(.96);
        if(i===838)canvas.dispatchEvent(new PointerEvent('pointerleave'));
        player.tick(i*1000/60);
        const {action,time}=player.state,ref=idle.sample(time);
        if(action&&!previous){
          if(ref.ParamEyeLOpen<=.99||action===actions.at(-1)?.action)throw Error('automatic action collision');
          actions.push({action,time});
        }
        if(i===835||i===838){
          const snap=[get('ParamEyeLOpen'),get('ParamEyeBallX'),get('ParamAngleZ')];
          if(i===835)closed=snap;else closedEnd=snap;
        }
        previous=action;
        for(const key of ['ParamBreath','ParamGhostFloat'])
          if(!(Math.abs(get(key)-ref[key])<1e-6))throw Error('clock drift '+key);
      }
      model.release();
      return {actions,closed,closedEnd};
    });
    assert(autoplay.actions.length>=7&&autoplay.actions[0].time>14);
    assert(autoplay.closed[0]<.001&&autoplay.closedEnd[0]<.001&&autoplay.closedEnd[1]>autoplay.closed[1]);
    assert.notEqual(autoplay.closedEnd[2],autoplay.closed[2]);
    const offline=await browser.newContext({offline:true,viewport:{width:1000,height:810}});
    try{
      for(const file of [output,path.resolve(__dirname,'../production/preview/index.html')]){
        const local=await offline.newPage();
        watch(local);
        local.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
        await local.goto(pathToFileURL(file).href,{waitUntil:'commit'});
        await local.waitForURL(pathToFileURL(output).href);
        assert.deepEqual(await ready(local),initial);
        await local.getByText('死神装',{exact:true}).click();
        await local.getByText('三眼',{exact:true}).click();
        await local.getByText('歪头听',{exact:true}).click();
        const {params,action}=await local.evaluate(()=>({params:tlipoca.snapshot().params,action:tlipoca.player.state.action}));
        assert.equal(params.ParamOutfit,1);assert.equal(params.ParamEyeMode,1);assert.equal(action,'Listen');
        await local.close();
      }
    }finally{await offline.close()}
    assert.deepEqual(errors,[]);
    const result={meshCount:initial.meshes.length,vertexCount:initial.meshes.reduce((n,m)=>n+m.vertices.length/2,0),geometry,timing,autoplay,results,errors};
    fs.writeFileSync(path.join(dest,'verification.json'),JSON.stringify(result,null,2));
    console.log('PASS',result.meshCount,'meshes',result.vertexCount,'vertices',results.length*5,'states',geometry,timing);
  }finally{if(browser)await browser.close();server.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1});
