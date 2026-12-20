// Cubism motion3 evaluator for the linear parameter tracks baked by tools/motions.cjs.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,Number.isFinite(x)?x:0));
const blend=(a,b,t)=>a+(b-a)*t;
function ease(v){const t=clamp(v,0,1);return t*t*(3-2*t)}
export function compileClip(clip){
  const length=clip.Meta.Duration;
  if(!(length>0&&Number.isFinite(length)))throw Error('动作时长错误');
  const tracks=clip.Curves.map(({Id,Segments:s})=>{
    if(['ParamEyeMode','ParamOutfit','ParamCheek','ParamBrowLY','ParamBrowRY'].includes(Id))throw Error('动作禁止修改外观');
    if(!s.every(Number.isFinite)||s[0]!==0||s.at(-2)!==length||(s.length-2)%3)throw Error('无效动作曲线 '+Id);
    for(let i=2;i<s.length;i+=3)if(s[i]!==0||s[i+1]<=s[i-2])throw Error('仅支持递增的线性关键帧');
    return [Id,t=>{
      let lo=0,hi=(s.length-2)/3;
      while(hi-lo>1){const m=(lo+hi)>>1;if(s[m*3]<=t)lo=m;else hi=m}
      const k=lo*3;
      return blend(s[k+1],s[k+4],clamp((t-s[k])/(s[k+3]-s[k]),0,1));
    }];
  });
  return {length,sample(time){
    const safe=Math.max(0,Number.isFinite(time)?time:0);
    const t=clip.Meta.Loop?safe%length:Math.min(length,safe);
    return Object.fromEntries(tracks.map(([id,fn])=>[id,fn(t)]));
  }};
}
export function createPlayer(model,motions,draw,reactions={}){
  const clips=Object.fromEntries(Object.entries(motions).map(([key,m])=>[key,compileClip(m)]));
  const p=model.parameters,index=Object.fromEntries(p.ids.map((id,i)=>[id,i]));
  const state={time:0,paused:false,auto:true,follow:true,action:'',elapsed:0,hold:false,held:false};
  const target={x:0,y:0,inside:false},follow={x:0,y:0,weight:0,tilt:0,lean:0,nod:0};
  const actions=Object.keys(clips).filter(name=>name!=='Idle');
  const automatic=actions.filter(name=>!['Reap','Moved','Dream','Sleep','Grab','Pinch'].includes(name));
  let layers=[],outgoingLayers=[],manual=false,release=0,settle=0,settleLength=0;
  const duration=id=>clips[id].length;
  const holdBox=document.querySelector('#hold'),rest=document.querySelector('#reset');
  let carry=null,next=11.6,previous='',from={},pose={},last=null,frame=0;
  // Keep the companion's last visible offset when a basic motion is cut short.
  let companion=[0,0,0],origin=companion,age=1;
  const label=document.querySelector('#activity');
  const actionButtons=[...document.querySelectorAll('[data-act]')];
  const set=(id,value)=>{
    const i=index[id];
    if(i===undefined||!Number.isFinite(value))throw Error('参数错误 '+id);
    p.values[i]=clamp(value,p.minimumValues[i],p.maximumValues[i]);
  };
  function sync(){
    const current=actionButtons.find(b=>b.dataset.act===state.action);
    for(const b of actionButtons)b.setAttribute('aria-pressed',String(b===current));
    label.textContent=state.paused?'已暂停':current?current.textContent:'待机';
    const pause=document.querySelector('#pause');
    pause.textContent=state.paused?'继续':'暂停';
    pause.setAttribute('aria-pressed',String(state.paused));
  }
  function pause(on){state.paused=on;last=null;sync()}
  function play(action,byHand=true){
    if(!actions.includes(action))return;
    manual=byHand;state.held=false;release=0;
    origin=companion;age=0;
    outgoingLayers=layers.slice();
    // Keep an established grip through a mood change. Unrelated gestures
    // release first, so rapid clicks can never spawn a second pair of arms.
    const old=outgoingLayers[0],spec=reactions[action];
    carry=old?.amount===1&&spec?.gesture&&reactions[old.name].gesture===spec.gesture?
      {weights:old.weights||{[old.name]:1},age:0}:null;
    settleLength=settle=old&&!carry?1.24*Math.sqrt(old.amount):0;
    from={...pose};state.action=action;state.elapsed=carry?spec.onset:0;previous=action;
    if(state.paused)pause(false);else sync();
  }
  function advance(dt,renderDelta=dt){
    state.time+=dt;
    const idle=clips.Idle.sample(state.time);
    for(const key of ['ParamCheek','ParamMouthOpenY','ParamMouthForm','ParamBrowLY','ParamBrowRY'])idle[key]=0;
    if(state.action){
      const wait=Math.min(dt,settle);
      settle-=wait;
      if(wait>0&&!settle)from={};
      state.elapsed+=dt-wait;
      if(carry){
        carry.age+=dt;
        if(carry.age>=.54)carry=null;
      }
      const peak=duration(state.action)*.48;
      state.held=!!(manual&&state.hold&&reactions[state.action]&&state.elapsed>=peak);
      if(state.held)state.elapsed=peak;
      if(state.elapsed>=duration(state.action)){
        state.held=false;outgoingLayers=[];
        state.action='';state.elapsed=0;next=state.time+13+Math.random()*12;sync();
      }
    }else if(!state.paused&&state.auto&&state.time>=next&&!(target.inside&&state.follow)
      &&idle.ParamEyeLOpen>.99&&idle.ParamEyeROpen>.99){
      const options=automatic.filter(name=>name!==previous);
      play(options[Math.floor(Math.random()*options.length)],false);
    }
    const wanted=state.follow&&target.inside;
    const chase=(v,to,lag)=>blend(v,to,1-Math.exp(-dt/lag));
    follow.weight=chase(follow.weight,wanted?1:0,wanted ? .11 : .32);
    follow.x=chase(follow.x,wanted?target.x:0,.105);
    follow.y=chase(follow.y,wanted?target.y:0,.125);
    follow.tilt=chase(follow.tilt,-follow.x*15,.30);
    follow.nod=chase(follow.nod,follow.y*13,.31);
    follow.lean=chase(follow.lean,-follow.x*5.9,.46);
    idle.ParamEyeBallX=blend(idle.ParamEyeBallX,follow.x,follow.weight);
    idle.ParamEyeBallY=blend(idle.ParamEyeBallY,follow.y,follow.weight);
    idle.ParamAngleZ=idle.ParamAngleZ*(1-.62*follow.weight)+follow.tilt;
    idle.ParamAngleY+=follow.nod;
    idle.ParamBodyAngleZ+=follow.lean;
    layers=[];
    // A new action starts at the displayed pose. Breathing and the ghost never rewind.
    if(state.action){
      const clip=clips[state.action],t=state.elapsed;
      const spec=reactions[state.action];
      const remaining=settle>0?ease(settle/settleLength):0;
      if(settle>0){
        const layer=outgoingLayers[0];
        layers.push({...layer,amount:layer.amount*remaining});
      }else if(spec){
        const amount=ease(t/spec.onset)*ease((clip.length-t)/spec.release);
        if(amount>0){
          const layer={name:state.action,amount};
          if(carry){
            // A second interruption starts at the visible mixture of moods.
            const b=ease(carry.age/.54),weights={};
            for(const [id,w] of Object.entries(carry.weights))weights[id]=w*(1-b);
            weights[layer.name]=(weights[layer.name]||0)+b;
            layer.weights=weights;
          }
          layers.push(layer);
        }
      }
      const incoming=carry?ease(carry.age/.54):ease(t/.41),outgoing=ease((t-clip.length+.43)/.43);
      const values=clip.sample(t);
      for(const id of Object.keys(idle)){
        if(id==='ParamBreath'||id==='ParamGhostFloat')continue;
        let v=values[id]??idle[id];
        const eye=id==='ParamEyeLOpen'||id==='ParamEyeROpen';
        if(state.held&&eye)v*=idle[id];
        // Never stretch a blink across the whole arm withdrawal.
        const exit=eye?1-ease((settleLength-settle)/Math.min(.16,settleLength||.16)):remaining;
        const enter=eye?ease((carry?.age??t)/.15):incoming;
        idle[id]=settle>0?blend(idle[id],from[id]??idle[id],exit):
          blend(blend(from[id]??idle[id],v,enter),idle[id],outgoing);
      }
    }
    if(release>0){
      release=Math.max(0,release-dt);
      const a=ease(release/1.3);
      layers=outgoingLayers.map(l=>({...l,amount:l.amount*a})).filter(l=>l.amount>0);
      for(const id of Object.keys(idle)){
        if(id!=='ParamBreath'&&id!=='ParamGhostFloat')idle[id]=blend(idle[id],from[id]??idle[id],id.endsWith('Open')?ease((release-1.12)/.18):a);
      }
    }
    pose=idle;
    for(const [id,value] of Object.entries(pose))set(id,value);
    const {action,elapsed}=state,length=clips[action]?.length||0;
    const lead=ease((elapsed-.16)/.48)*ease((length-elapsed)/.64);
    const offset=action==='Listen'?[-84,-48,0]:action==='Look'?[pose.ParamEyeBallX*42,-pose.ParamEyeBallY*52,0]:
      action==='Wink'?[-48,-74,1]:[0,0,0];
    age+=dt;
    companion=offset.map((v,i)=>blend(origin[i],lead*v,ease(age/.38)));
    draw(renderDelta,{time:state.time,layers,action,elapsed,length,companion});
  }
  function tick(now){
    if(state.paused||document.hidden){last=null;return}
    if(last!==null&&now-last<1000/60-1)return;
    const dt=last===null?0:clamp((now-last)/1000,0,.075);
    last=Number.isFinite(now)?now:null;
    advance(dt);
  }
  function loop(now){tick(now);frame=requestAnimationFrame(loop)}
  function resetTarget(){target.inside=false}
  function pointer(e){
    if(e.pointerType==='touch')return;
    const box=document.querySelector('canvas').getBoundingClientRect();
    target.x=clamp((e.clientX-box.left)/box.width*2-1,-1,1);
    target.y=clamp(.65-2*(e.clientY-box.top)/box.height,-1,1);
    target.inside=true;
  }
  document.addEventListener('visibilitychange',()=>{last=null;resetTarget()});
  window.addEventListener('blur',resetTarget);
  const canvas=document.querySelector('canvas');
  canvas.addEventListener('pointermove',pointer);canvas.addEventListener('pointerleave',resetTarget);
  canvas.addEventListener('click',()=>play('Wink'));
  for(const button of actionButtons){button.disabled=false;button.onclick=()=>play(button.dataset.act)}
  for(const key of ['auto','follow']){
    const el=document.getElementById(key);el.disabled=false;el.checked=state[key];
    el.onchange=()=>{state[key]=el.checked;if(key==='auto')next=state.time+10+Math.random()*7};
  }
  document.querySelector('#pause').disabled=false;
  document.querySelector('#pause').onclick=()=>pause(!state.paused);
  holdBox.disabled=false;
  holdBox.onchange=()=>{state.hold=holdBox.checked};
  rest.disabled=false;
  rest.onclick=()=>{
    manual=false;
    if(state.action){
      origin=companion;age=0;
      from={...pose};outgoingLayers=layers;settle=0;release=1.3;
      state.action='';state.elapsed=0;state.held=false;next=state.time+15;
      if(state.paused)pause(false);else sync();
    }
  };
  sync();advance(0);frame=requestAnimationFrame(loop);
  return {state,play,pause,stop(){cancelAnimationFrame(frame)},
    sample(time,action='',elapsed=0,frameDelta=0){
      age=1;manual=false;carry=null;settle=0;outgoingLayers=[];state.held=false;release=0;
      pause(true);state.time=Math.max(0,Number.isFinite(time)?time:0);
      target.inside=false;for(const key in follow)follow[key]=0;
      state.action=actions.includes(action)?action:'';from=clips.Idle.sample(state.time);
      state.elapsed=Math.max(0,Number.isFinite(elapsed)?elapsed:0);advance(0,frameDelta);sync();
    },tick};
}
