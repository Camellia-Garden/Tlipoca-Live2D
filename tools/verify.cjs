const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {createServer}=require('../production/preview/serve.cjs');
const {build,output}=require('../production/preview/build-offline.cjs');
const dest=path.resolve(__dirname,'../reports/runtime');
async function check(){
  fs.mkdirSync(dest,{recursive:true});
  const server=createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
    const page=await browser.newPage({viewport:{width:1000,height:760}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.waitForFunction(()=>window.tlipoca,{},{timeout:12000});
    await page.evaluate(()=>{window.initialModel=window.tlipoca.model});
    const initial=await page.evaluate(()=>window.tlipoca.snapshot());
    assert.equal(initial.meshes.length,19);
    assert.equal(initial.params.ParamOutfit,0);assert.equal(initial.params.ParamEyeMode,0);
    const results=[];
    for(const [o,e] of [[0,0],[0,1],[1,1],[1,0],[0,0],[1,0],[1,1],[0,1],[0,0]]){
      for(const [key,value] of [['ParamOutfit',o],['ParamEyeMode',e]]){
        const b=page.locator('[data-id="'+key+'"] button[value="'+value+'"]');
        if(await b.getAttribute('aria-pressed')!=='true')await b.click();
      }
      const state=await page.evaluate(()=>window.tlipoca.snapshot());
      assert(await page.evaluate(()=>window.initialModel===window.tlipoca.model));
      assert.deepEqual(state.params,{...initial.params,ParamOutfit:o,ParamEyeMode:e});
      for(const [i,m] of state.meshes.entries()){
        assert.deepEqual(m.vertices,initial.meshes[i].vertices,m.id);
        const expected=m.id.startsWith('Maid_')?1-o:m.id.startsWith('Reaper_')?o:
          m.id==='Eye_Normal'?1-e:m.id==='Eye_Split'?e:1;
        assert.equal(m.opacity,expected,m.id);
      }
      results.push({outfit:o,eyeMode:e,visible:state.meshes.filter(m=>m.opacity).map(m=>m.id)});
      if(results.length<=4)await page.screenshot({path:path.join(dest,'model-'+o+e+'.png')});
    }
    await page.getByText('面部',{exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>window.tlipoca.snapshot()),initial);
    await page.setViewportSize({width:390,height:844});
    await page.getByText('三眼',{exact:true}).click();
    await page.getByText('死神装',{exact:true}).click();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:path.join(dest,'phone.png')});
    build();
    const offline=await browser.newContext({offline:true,viewport:{width:1000,height:760}});
    try{
      for(const file of [output,path.resolve(__dirname,'../production/preview/index.html')]){
        const local=await offline.newPage();
        local.on('pageerror',e=>errors.push(e.message));
        local.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
        await local.goto(pathToFileURL(file).href,{waitUntil:'commit'});
        await local.waitForURL(pathToFileURL(output).href);
        await local.waitForFunction(()=>window.tlipoca,{},{timeout:12000});
        assert.deepEqual(await local.evaluate(()=>window.tlipoca.snapshot()),initial);
        await local.getByText('死神装',{exact:true}).click();
        await local.getByText('三眼',{exact:true}).click();
        const state=await local.evaluate(()=>window.tlipoca.snapshot());
        assert.deepEqual(state.meshes.filter(m=>m.opacity).map(m=>m.id),results[2].visible);
        await local.close();
      }
    }finally{await offline.close()}
    assert.deepEqual(errors,[]);
    const result={meshCount:initial.meshes.length,vertexCount:initial.meshes.reduce((n,m)=>n+m.vertices.length/2,0),results,errors};
    fs.writeFileSync(path.join(dest,'verification.json'),JSON.stringify(result,null,2));
    console.log('PASS',result.meshCount,'meshes',result.vertexCount,'vertices',results.length,'states');
  } finally{if(browser)await browser.close();server.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1});
