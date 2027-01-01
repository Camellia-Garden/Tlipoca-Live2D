const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {createServer}=require('../production/preview/serve.cjs');
const {build,output}=require('../production/preview/build-offline.cjs');
const dest=path.resolve(__dirname,'../reports/runtime-v23');
async function ready(page){
  await page.waitForFunction(()=>window.tlipoca?.player.state.time>.08,null,{timeout:12000});
  assert.equal(await page.locator('#outfit, [data-id="ParamOutfit"]').count(),0);
  assert.equal(await page.getByText(/^(衣装|死神装)$/).count(),0);
  const startup=await page.evaluate(()=>{
    const {player,model,snapshot}=tlipoca;
    const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl');
    const s=Math.min(canvas.width/1402,canvas.height/1842);
    const rgba=new Uint8Array(4);
    gl.readPixels(Math.floor(canvas.width/2),Math.floor(s*(1770-482)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    const finite=snapshot().meshes.every(mesh=>mesh.vertices.every(Number.isFinite));
    window.original=model;player.stop();player.sample(0);
    // A stale integration can still write the retained native outfit parameter.
    // A single redraw must restore the maid layers before either renderer runs.
    const p=model.parameters,index=p.ids.indexOf('ParamOutfit');
    if(index<0||p.values[index]!==0)throw Error('Expected the maid outfit on startup');
    p.values[index]=1;tlipoca.draw();
    if(p.values[index]!==0||tlipoca.scene.reaper)throw Error('Outfit override escaped the preview lock');
    for(const {id,opacity} of snapshot().meshes){
      if(id.startsWith('Reaper_')&&opacity>.001||id.startsWith('Maid_')&&opacity<.999)
        throw Error('Garment visible state '+id+' '+opacity);
    }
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
    const face=await page.evaluate(require('./face.cjs'));
    console.log('Face registration',face);
    const geometry=await page.evaluate(require('./geometry.cjs'));
    for(const [key,value] of Object.entries(geometry.peakPercent))
      assert(value<(key.startsWith('chin')?4:1),key+' '+value+'%');
    assert(geometry.rise.collar>14&&Math.abs(geometry.rise.hem)<3);
    const castNames=await page.evaluate(()=>Object.keys(tlipoca.reactions));
    assert.equal(castNames.length,19);
    assert(!castNames.includes('Read')&&!castNames.includes('Pinch')&&castNames.includes('Pat'));
    assert.equal(await page.locator('#actions [role=group]').count(),1);
    assert.equal(await page.locator('#action-grid [data-act]').count(),22);
    assert.equal(new Set(await page.locator('#action-grid button').allTextContents()).size,22);
    assert(!fs.existsSync(path.resolve(__dirname,'../production/model/export/motions/Read.motion3.json')));
    assert.deepEqual(await page.locator('[data-act]').evaluateAll(nodes=>nodes.map(n=>n.dataset.act)),['Listen','Look','Wink',...castNames]);
    const eyeCheck=await page.evaluate(()=>{
      const {model,player,draw}=tlipoca;
      const select=(id,value)=>document.querySelector('[data-id="'+id+'"] button[value="'+value+'"]').click();
      const choose=value=>select('ParamEyeMode',value);
      const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl');
      select('zoom',1);
      const w=canvas.width,h=canvas.height,scale=Math.min(w/850,h/860);
      const read=()=>{
        const pixels=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      };
      const offset=(x,y)=>4*(Math.floor(w/2+(x-666)*scale)+w*Math.floor(h/2+(403-y)*scale));
      player.sample(0);
      player.pause(false);
      const start=read();
      choose(1);
      const stages=[];
      for(let frame=1;frame<=12;frame++){
        draw(.03);
        const pixels=read();
        let changed=0,red=0,drop=0;
        for(let j=0;j<pixels.length;j+=4){
          if(pixels[j]===start[j]&&pixels[j+1]===start[j+1]&&pixels[j+2]===start[j+2]&&pixels[j+3]===start[j+3])continue;
          const x=666+(j/4%w-w/2)/scale,y=403-(Math.floor(j/4/w)-h/2)/scale;
          if(x<510||x>661||y<392||y>547)throw Error('Outside eye '+x+','+y);
          drop=Math.max(drop,start[j+3]-pixels[j+3]);
          if(y>486&&x>550&&x<610&&pixels[j]>pixels[j+1]+70)red++;
          changed++;
        }
        if(drop>1)throw Error('Eye alpha changed by '+drop);
        stages.push({phase:tlipoca.eyePhase,changed,red,drop});
      }
      const end=read();
      if(end[offset(585,438)+1]<175||end[offset(581,489)+1]<115)throw Error('Missing catchlight');
      if(stages[3].red>=stages.at(-1).red||stages[3].red<1||stages.at(-1).phase<.999)throw Error('Reveal '+JSON.stringify(stages));
      choose(0);draw(.15);
      const middle=tlipoca.eyePhase;
      choose(1);
      if(middle!==tlipoca.eyePhase||middle<=0||middle>=1)throw Error('Reverse jump');
      draw(.05);
      if(tlipoca.eyePhase<=middle)throw Error('Reverse failed');
      choose(0);draw(.36);
      if(!read().every((v,i)=>start[i]===v))throw Error('Eye did not return to baseline');
      // A switch requested during the closed part of a wink waits for reopening.
      player.sample(1,'Wink',1);player.pause(false);choose(1);
      player.tick(0);player.tick(50);
      if(tlipoca.eyePhase!==0)throw Error('Wink interrupted');
      for(let i=2;i<32;i++)player.tick(50*i);
      if(tlipoca.eyePhase!==1||tlipoca.model!==model||player.state.action!=='Wink')throw Error('Wink recovery');
      player.sample(0);choose(0);select('zoom',0);
      return stages;
    });
    const facialPixels=await page.evaluate(require('./face-pixels.cjs'));
    console.log('Face pixels',facialPixels);
    const ghostCoverage=await page.evaluate(require('./ghost.cjs'));
    console.log('Ghost coverage',ghostCoverage);
    const duet=await page.evaluate(()=>{
      const {player,model,reactions,snapshot}=tlipoca;
      const select=(id,value)=>document.querySelector('[data-id="'+id+'"] button[value="'+value+'"]').click();
      const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl');
      const result={combinations:0,actions:[],maxLayers:0};
      for(const name of Object.keys(reactions)){
        player.sample(1.2,name,Math.max(2.3,reactions[name].onset));
        const current=JSON.stringify(player.state),params=snapshot().params;
        if(tlipoca.layers.length!==1||tlipoca.layers[0].name!==name||tlipoca.layers[0].amount<.99)
          throw Error('Missing cue '+name);
        for(const eye of [1,0]){
          select('ParamEyeMode',eye);
          const after=snapshot().params;
          if(tlipoca.eyePhase!==eye||after.ParamOutfit!==0||JSON.stringify(player.state)!==current)
            throw Error('Switch interrupted '+name);
          for(const [k,v] of Object.entries(params)){
            if(k!=='ParamEyeMode'&&after[k]!==v)throw Error('Changed '+k);
          }
          if(gl.getError()!==gl.NO_ERROR||model!==tlipoca.model)throw Error('Render '+name);
          result.combinations++;
        }
        result.actions.push(name);
      }
      player.sample(0);
      const click=id=>document.getElementById(id).click();
      let now=0;
      const step=n=>{
        for(let i=0;i<n;i++){
          player.tick(now+=50);
          result.maxLayers=Math.max(result.maxLayers,tlipoca.layers.length);
          if(tlipoca.layers.length>1)throw Error('Overlapping gestures');
        }
      };
      click('hold');
      for(const id of ['Listen','Look','Wink','Pat','Moved','Butterfly','Fluster','Happy','Reap']){
        player.play(id);step(id==='Happy'?126:id==='Reap'?141:112);
        const at=player.state.elapsed;
        step(4);
        if(!player.state.held||at!==player.state.elapsed)throw Error('Hold failed '+id);
        if(id==='Wink'&&snapshot().params.ParamEyeROpen!==0)throw Error('Wink hold failed');
      }
      click('reset');step(28);
      document.querySelector('[data-act="Sulky"]').click();step(89);
      if(!player.state.held)throw Error('Did not hold');
      const at=player.state.elapsed,before=snapshot().params;
      select('ParamEyeMode',1);step(13);
      if(tlipoca.eyePhase!==1||at!==player.state.elapsed||before.ParamBreath===snapshot().params.ParamBreath)
        throw Error('Held expression froze breathing or eye mode');
      for(const hug of ['Spin','Cuddle','Dream','Sulky']){
        player.play(hug);
        for(let i=0;i<17;i++){
          step(1);
          if(tlipoca.layers.length!==1||tlipoca.layers[0].name!==hug||tlipoca.layers[0].amount!==1)
            throw Error('Dropped the ghost '+hug);
        }
      }
      // Check held changes, including a second click half way through a blend.
      // Read the ghost itself from the composited frame, not just its track.
      let previous=null;
      const ghost=result.spirit={frames:0,maxMoodStep:0,maxCentreStep:0,minOpacity:255};
      for(const [id,count] of [['Cuddle',38],['Spin',10],['Sulky',8],['Dream',39],['Sulky',44]]){
        player.play(id);
        for(let i=0;i<count;i++){
          player.tick(now+=1000/60);
          const p=tlipoca.scene.spirit,arms=tlipoca.scene.arms;
          const moods=['content','dizzy','puffed'].map(k=>p.weight(k));
          if(Math.abs(moods.reduce((a,b)=>a+b)-1)>1e-6)throw Error('Lost expression');
          const s=Math.min(canvas.width/1402,canvas.height/1842);
          // Sample the forehead above the eyes. The geometric centre can contain the mouth.
          const fx=p.x+73*p.sy*Math.sin(p.rotation),fy=p.y-73*p.sy*Math.cos(p.rotation);
          const cx=Math.round(canvas.width/2+(fx-676)*s),cy=Math.round((1770-fy)*s);
          const rgba=new Uint8Array(4);
          gl.readPixels(cx,cy,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
          ghost.frames++;
          ghost.minOpacity=Math.min(ghost.minOpacity,rgba[3]);
          if(rgba[3]<250||Math.min(...rgba.slice(0,3))<165)throw Error('Lost spirit body '+[id,i,rgba]);
          if(previous){
            ghost.maxCentreStep=Math.max(ghost.maxCentreStep,Math.hypot(p.x-previous.p.x,p.y-previous.p.y));
            ghost.maxMoodStep=Math.max(ghost.maxMoodStep,...moods.map((v,j)=>Math.abs(v-previous.moods[j])));
            if(ghost.maxCentreStep>6||ghost.maxMoodStep>.055||arms[0].wx>=arms[1].wx)throw Error('Jump during '+id);
          }
          previous={p,moods};
        }
      }
      player.play('Grab');step(9);
      const handoff=tlipoca.layers[0];
      if(handoff?.name!=='Grab'||handoff.amount!==1||
        !['Sulky','Grab'].every(id=>handoff.samples.some(p=>p.name===id&&p.mix>.2))||
        tlipoca.scene.arms.some(a=>a.wy>1250))throw Error('Hands dropped during direct handoff');
      player.play('Butterfly');step(60);
      if(tlipoca.layers[0]?.name!=='Butterfly')throw Error('Lost next gesture');
      click('reset');step(28);
      if(tlipoca.layers.length||player.state.action||snapshot().params.ParamCheek!==0)throw Error('Stale layer');
      click('hold');
      for(const id of ['Reap','Spin','Grab','Shy','Butterfly','Wink']){
        player.play(id);step(6);
        if(player.state.action!==id||gl.getError()!==gl.NO_ERROR)throw Error('Cannot interrupt '+id);
      }
      step(118);
      if(tlipoca.layers.length||player.state.action)throw Error('Stale action');
      // Read real composited pixels during hand-off.
      result.minAlpha=255;
      for(const t of [0,.07,.13,.18,.23,.38,.58,.83,1.2,2,3.6,4.45,4.51]){
        player.sample(t,'Shy',t);
        const m=Math.min(canvas.width/1402,canvas.height/1842);
        const w=Math.floor(m*330),h=Math.floor(m*620),data=new Uint8Array(w*h*4);
        gl.readPixels(Math.floor(canvas.width/2-w/2),Math.floor(52*m),w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
        for(let i=3;i<data.length;i+=4)result.minAlpha=Math.min(result.minAlpha,data[i]);
        if(result.minAlpha<245||gl.getError()!==gl.NO_ERROR)throw Error('Garment gap '+[t,result.minAlpha]);
      }
      player.sample(0);select('ParamEyeMode',0);
      return result;
    });
    assert.equal(duet.combinations,castNames.length*2);
    const results=[];
    for(const sample of [[0],[1.74],[2.16],[2.24],[9.83],[2.38],[8,'Listen',1.4],
      [15,'Look',1.3],[16,'Look',5.6],[19,'Wink',.88],[32]]){
      const states=await page.evaluate(args=>{
        const {player,model,snapshot}=tlipoca;
        player.sample(...args);
        const base=snapshot(),clock=JSON.stringify(player.state);
        const output=[];
        for(const e of [0,1,0]){
          document.querySelector('[data-id="ParamEyeMode"] button[value="'+e+'"]').click();
          const now=snapshot();
          if(tlipoca.model!==window.original||model!==window.original||clock!==JSON.stringify(player.state))throw Error('reset');
          const expected={...base.params,ParamOutfit:0,ParamEyeMode:e};
          for(const [id,v] of Object.entries(now.params))if(v!==expected[id])throw Error('pose changed '+id);
          const lids={Lid_Left:1-expected.ParamEyeLOpen,Lid_Right:(1-e)*(1-expected.ParamEyeROpen),
            Lid_Twin:e*(1-expected.ParamEyeROpen),Eye_Normal:1-e,Eye_Split:e};
          for(const [i,{id,vertices,opacity}] of now.meshes.entries()){
            if(!vertices.every((v,k)=>v===base.meshes[i].vertices[k]))throw Error('vertices changed '+id);
            const target=id.startsWith('Reaper_')?0:lids[id]??1;
            // Core snaps values close to keyforms to the endpoint.
            if(!(Math.abs(opacity-target)<.001))throw Error(id+' '+target+' vs '+opacity);
          }
          output.push({e,left:expected.ParamEyeLOpen,right:expected.ParamEyeROpen});
        }
        return output;
      },sample);
      results.push({sample,states});
    }
    assert(results[2].states[0].left>0&&results[2].states[0].left<1);
    for(const i of [3,4])assert(results[i].states[0].left<.001);
    assert.equal(results[9].states[0].left,1);assert.equal(results[9].states[0].right,0);
    const getState=()=>page.evaluate(()=>tlipoca.snapshot());
    assert.deepEqual(await getState(),initial);
    await page.evaluate(()=>tlipoca.player.sample(0));
    for(const e of [1,0]){
      await page.locator('[data-id="ParamEyeMode"] button[value="'+e+'"]').click();
      await page.screenshot({path:path.join(dest,'model-'+e+'.png')});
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
      for(const key of ['Look','Listen','Wink']){
        const params=snapshot().params;
        document.querySelector('[data-act="'+key+'"]').click();
        if(player.state.action!==key||JSON.stringify(params)!==JSON.stringify(snapshot().params))throw Error('interruption');
        step(9);
      }
      step(111);
      if(player.state.action!=='')throw Error('recovery');
      c.click();
      if(player.state.action!=='Wink')throw Error('tap');
      step(10);
      const current=JSON.stringify(player.state);
      document.querySelector('[data-id="ParamEyeMode"] button[value="1"]').click();
      if(current!==JSON.stringify(player.state)||snapshot().params.ParamEyeMode!==1||snapshot().params.ParamOutfit!==0)
        throw Error('live switch');
      player.pause(true);
      return {afterGap,follow:follow.ParamEyeBallX,reset:reset.ParamEyeBallX,elapsed:player.state.elapsed};
    });
    assert(timing.afterGap>0&&timing.afterGap<=.1&&timing.follow>.9&&Math.abs(timing.reset)<.05&&timing.elapsed>.4,JSON.stringify(timing));
    await page.setViewportSize({width:390,height:844});
    await page.getByText('三眼',{exact:true}).click();
    assert.equal(await page.locator('[data-id="ParamOutfit"]').count(),0);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:path.join(dest,'phone-face.png')});
    await page.getByText('半身',{exact:true}).click();
    assert.equal(await page.evaluate(()=>tlipoca.snapshot().params.ParamOutfit),0);
    await page.screenshot({path:path.join(dest,'phone.png')});
    // Exercise several idle cycles without forcing the GPU to render 18,000 frames.
    const autoplay=await page.evaluate(async()=>{
      const {createPlayer,compileClip}=await import('/animation.js');
      const refs=(await (await fetch('Tlipoca.model3.json')).json()).FileReferences;
      const clips={};
      for(const [key,[ref]] of Object.entries(refs.Motions))clips[key]=await (await fetch(ref.File)).json();
      if(Object.keys(clips).join()!==['Idle','Listen','Look','Wink',...Object.keys(tlipoca.reactions)].join())throw Error('Unexpected motion list');
      const idle=compileClip(clips.Idle);
      const model=Live2DCubismCore.Model.fromMoc(tlipoca.moc);
      const p=model.parameters,get=id=>p.values[p.ids.indexOf(id)];
      const player=createPlayer(model,clips,(dt,{time,breathTrail})=>{
        model.update();
        const air=idle.sample(time).ParamBreath;
        for(const [i,delay] of [.145,.29].entries()){
          const past=idle.sample(time+idle.length-delay).ParamBreath;
          if(!(Math.abs(past-air-breathTrail[i])<1e-6))throw Error('Secondary breath drift');
        }
      },tlipoca.reactions);
      player.stop();
      const canvas=document.querySelector('canvas'),rect=canvas.getBoundingClientRect();
      const move=x=>canvas.dispatchEvent(new PointerEvent('pointermove',{
        pointerType:'mouse',clientX:rect.left+x*rect.width,clientY:rect.top+10}));
      move(.04);
      const actions=[];
      let previous='',closed,closedEnd;
      for(let i=0;i<=18000;i++){
        if(i===836)move(.96);
        if(i===838)canvas.dispatchEvent(new PointerEvent('pointerleave'));
        player.tick(i*1000/60);
        const {action,time}=player.state,ref=idle.sample(time);
        if(action&&!previous){
          if(ref.ParamEyeLOpen<=.99||action===actions.at(-1)?.action)throw Error('automatic action collision');
          if(!['Listen','Look','Vow','Victory','Butterfly'].includes(action))throw Error('Unexpected idle gesture '+action);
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
        await local.evaluate(()=>tlipoca.player.pause(false));
        await local.getByText('三眼',{exact:true}).click();
        const phase=await local.evaluate(()=>{
          const {player}=tlipoca;
          player.tick(0);player.tick(50);player.tick(100);
          const partial=tlipoca.eyePhase;
          for(let i=3;i<=8;i++)player.tick(i*50);
          return [partial,tlipoca.eyePhase];
        });
        assert(phase[0]>0&&phase[0]<1&&phase[1]===1);
        await local.getByText('歪头听',{exact:true}).click();
        const {params,action}=await local.evaluate(()=>({params:tlipoca.snapshot().params,action:tlipoca.player.state.action}));
        assert.equal(params.ParamOutfit,0);assert.equal(params.ParamEyeMode,1);assert.equal(action,'Listen');
        await local.getByText('抱紧',{exact:true}).click();
        await local.evaluate(()=>{for(let i=1;i<=28;i++)tlipoca.player.tick(400+i*50)});
        assert.equal(await local.evaluate(()=>tlipoca.layers[0]?.name),'Cuddle');
        if(file===output)await require('./stage.cjs')(local);
        await local.close();
      }
    }finally{await offline.close()}
    assert.deepEqual(errors,[]);
    const result={meshCount:initial.meshes.length,vertexCount:initial.meshes.reduce((n,m)=>n+m.vertices.length/2,0),face,facialPixels,ghostCoverage,geometry,timing,eyeCheck,duet,autoplay,results,errors};
    fs.writeFileSync(path.join(dest,'verification.json'),JSON.stringify(result,null,2));
    console.log('PASS',result.meshCount,'meshes',result.vertexCount,'vertices',results.reduce((n,r)=>n+r.states.length,0),'states',geometry,timing);
  }finally{if(browser)await browser.close();server.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1});
