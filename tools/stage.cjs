// Exercise the actual controls in the offline build, including constrained layouts.
const assert=require('node:assert/strict');

module.exports=async function stage(page){
  const click=id=>page.locator('#'+id).click();
  const state=()=>page.evaluate(()=>tlipoca.player.state);
  const sizes=[[1440,900],[1280,720],[1000,810],[844,390],[740,360],[667,375],
    [568,320],[768,1024],[430,932],[390,844],[360,720],[375,667],[320,568]];
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    const layout=await page.evaluate(()=>{
      const panel=document.querySelector('aside'),c=document.querySelector('canvas');
      const image=c.getBoundingClientRect(),menu=panel.getBoundingClientRect();
      const overflow=[...panel.querySelectorAll('button,label')].filter(el=>el.scrollWidth>el.clientWidth+1);
      const bg=getComputedStyle(document.querySelector('.night'),'::before').backgroundImage;
      return {
        overlap:image.right>menu.left+1&&image.bottom>menu.top+1,
        overflow:overflow.map(el=>el.textContent),
        scroll:panel.scrollHeight-panel.clientHeight,
        fits:document.documentElement.scrollWidth<=innerWidth&&panel.scrollWidth<=panel.clientWidth+1,
        icons:panel.querySelectorAll('[data-act] svg').length,offline:bg.startsWith('url("data:image/png;base64,')
      };
    });
    assert(layout.fits&&!layout.overlap&&layout.offline&&layout.icons===22,JSON.stringify({width,height,layout}));
    assert.deepEqual(layout.overflow,[],width+'×'+height);
    if(width>=360)assert(layout.scroll<=1,width+'×'+height+' requires scrolling by '+layout.scroll);
  }
  // The shortest screen scrolls inside the panel. Both ends must remain operable.
  await click('auto');await click('follow');await click('hold');
  const s=await state();
  assert(!s.auto&&!s.follow&&s.hold);
  await page.getByRole('button',{name:'指尖蝶',exact:true}).click();
  await click('pause');
  assert((await state()).paused);
  const frozen=await state();
  await click('focus');
  assert(await page.locator('aside').isHidden());
  assert.deepEqual(await state(),frozen);
  await page.keyboard.press('Escape');
  assert(await page.locator('aside').isVisible());
  assert.deepEqual(await state(),frozen);
  await click('pause');await click('reset');
  assert(!(await state()).action);
  await page.locator('canvas').focus();await page.keyboard.press('Enter');
  assert.equal((await state()).action,'Wink');
  await page.setViewportSize({width:1366,height:768});
  const full=await page.evaluate(()=>document.fullscreenEnabled);
  if(full){
    await click('fullscreen');
    await page.waitForFunction(()=>document.getElementById('fullscreen').getAttribute('aria-pressed')==='true');
    await click('fullscreen');
    await page.waitForFunction(()=>!document.fullscreenElement);
  }
  await click('follow');
  // Check both cameras away from the saturated edges. The direction at
  // mid-height changes because the face close-up moves the eye line.
  const tracking=await page.evaluate(()=>{
    const {player,snapshot}=tlipoca;
    const c=document.querySelector('canvas');
    return [0,1].map(zoom=>{
      document.querySelector('[data-id="zoom"] button[value="'+zoom+'"]').click();
      player.sample(0);player.pause(false);
      const box=c.getBoundingClientRect();
      c.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',
        clientX:box.x+box.width*.72,clientY:box.y+box.height*.5}));
      for(let i=0;i<=24;i++)player.tick(i*50);
      const target=snapshot().params;
      c.dispatchEvent(new PointerEvent('pointerleave'));
      for(let i=25;i<=54;i++)player.tick(i*50);
      return {x:target.ParamEyeBallX,y:target.ParamEyeBallY,tilt:target.ParamAngleZ,
        reset:snapshot().params.ParamEyeBallX};
    });
  });
  assert(tracking.every(v=>v.x>.62&&v.tilt<-10&&Math.abs(v.reset)<.02),JSON.stringify(tracking));
  assert(tracking[0].y<-.55&&tracking[1].y>.1,JSON.stringify(tracking));
  console.log('Tracking',tracking);
  console.log('Stage',sizes.length,'layouts, fullscreen',full);
};
