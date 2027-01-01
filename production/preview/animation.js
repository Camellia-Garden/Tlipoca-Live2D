// Cubism motion3 evaluator for the linear parameter tracks baked by tools/motions.cjs.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,Number.isFinite(x)?x:0));
const blend=(a,b,t)=>a+(b-a)*t;
function ease(v){const t=clamp(v,0,1);return t*t*(3-2*t)}
// Shared with the offline pose and silhouette checks.
export function gestureAmount(t,length,spec){
  const arrival=clamp(t/spec.onset,0,1),back=clamp((length-t)/spec.release,0,1);
  // Constant speed through the sleeve opening, quadratic run-in and run-out.
  const lift=v=>v<.16?v*v/.2688:v>.84?1-(1-v)**2/.2688:(v-.08)/.84;
  if(spec.gesture==='cat'||spec.gesture==='blade')return lift(arrival)*lift(back);
  return ease(arrival+.055*Math.sin(Math.PI*arrival))*ease(back-.038*Math.sin(Math.PI*back));
}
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
  const target={x:0,y:0,inside:false},follow={x:0,y:0,weight:0,focus:0,tilt:0,lean:0,nod:0};
  const actions=Object.keys(clips).filter(name=>name!=='Idle');
  // Leave large prop entrances and strong reactions to explicit selection.
  const automatic=actions.filter(name=>['Listen','Look','Vow','Victory','Butterfly'].includes(name));
  let layers=[],manual=false,release=0,releaseLength=1.3;
  let sequence=0,samples=[],source=[],velocity={},initialVelocity={};
  const duration=id=>clips[id].length;
  // Freeze at a meaningful contact or a steady gaze, never mid blink.
  const holdAt={Listen:1.8,Look:5.3,Wink:.9,Vow:2.03,Happy:5.84,Pat:4.02,Grab:3.17,Butterfly:3.36,Moved:2.85,Fluster:4.62};
  const holdBox=document.querySelector('#hold'),rest=document.querySelector('#reset');
  let setDown=0,exchange=0,next=11.6,previous='',from={},pose={},last=null,frame=0;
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
    pause.textContent=pause.title=state.paused?'继续':'暂停';
    pause.setAttribute('aria-pressed',String(state.paused));
  }
  function pause(on){state.paused=on;last=null;sync()}
  function play(action,byHand=true){
    if(!actions.includes(action))return;
    sequence++;manual=byHand;state.held=false;release=0;
    origin=companion;age=0;
    // Cross the actual joint poses. Keep current positions and velocities
    // even if a second button is pressed before this transition completes.
    source=samples;initialVelocity=velocity;
    const old=layers[0],spec=reactions[action];
    const a=reactions[old?.name],b=spec;
    const mask=g=>!g?0:['wave','vow','pat','wipe'].includes(g)?2:['cuff','perch','grip'].includes(g)?1:3;
    const same=a?.gesture&&a.gesture===b?.gesture&&old.amount>.94&&old.samples.length===1;
    const fly=a?.ghost==='dozy'||b?.ghost==='dozy';
    const change=mask(a?.gesture)!==mask(b?.gesture);
    // Crossing from the outstretched left grip to the right temple takes
    // longer than exchanging two holds on the same side.
    const across=(from,to)=>['grip','pinch','cuff'].includes(from?.gesture)&&['pat','wipe'].includes(to?.gesture);
    const crossBody=across(a,b)||across(b,a);
    exchange=!old?0:action==='Reap'?1.68:old.name==='Reap'||action==='Happy'||old.name==='Happy'?1.76:same ? (a.arm===b.arm ? .56:1.14):crossBody?1.76:change?1.42:fly?1.29:a?.gesture?1.16:.74;
    // A crossfade alone splits the palms while the kitten is still
    // visible. Lead the exchange with the return through the same cuff.
    const height=source.reduce((a,p)=>a+(p.name==='Happy'?p.mix*p.amount:0),0);
    setDown=Math.min(exchange*.42,.62*clamp((height-.29)/.71,0,1));
    from={...pose};state.action=action;
    // Let the hand finish the entire summon, even after a held pose.
    state.elapsed=exchange&&spec&&!['Reap','Happy'].includes(action)?Math.min(spec.onset,.86*duration(action)*.48):0;
    previous=action;
    if(state.paused)pause(false);else sync();
  }
  function advance(dt,renderDelta=dt){
    state.time+=dt;
    const idle=clips.Idle.sample(state.time);
    for(const key of ['ParamCheek','ParamMouthOpenY','ParamMouthForm','ParamBrowLY','ParamBrowRY'])idle[key]=0;
    if(state.action){
      state.elapsed+=dt;
      const peak=holdAt[state.action]??duration(state.action)*.48;
      state.held=!!(manual&&state.hold&&state.elapsed>=peak);
      if(state.held)state.elapsed=peak;
      if(state.elapsed>=duration(state.action)){
        state.held=false;source=[];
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
    // Extra eye travel belongs to pointer tracking, never to a scripted gaze.
    follow.focus=chase(follow.focus,wanted&&!state.action&&!release?1:0,.14);
    follow.x=chase(follow.x,wanted?target.x:0,.105);
    follow.y=chase(follow.y,wanted?target.y:0,.125);
    follow.tilt=chase(follow.tilt,-follow.x*22,.26);
    follow.nod=chase(follow.nod,follow.y*20,.27);
    follow.lean=chase(follow.lean,-follow.x*7.6,.44);
    idle.ParamEyeBallX=blend(idle.ParamEyeBallX,follow.x,follow.weight);
    idle.ParamEyeBallY=blend(idle.ParamEyeBallY,follow.y,follow.weight);
    idle.ParamAngleZ=idle.ParamAngleZ*(1-.62*follow.weight)+follow.tilt;
    idle.ParamAngleY+=follow.nod;
    idle.ParamBodyAngleZ+=follow.lean;
    age+=dt;
    const inertia=age*Math.exp(-age/.125);
    const prior=id=>(from[id]??idle[id])+inertia*(initialVelocity[id]||0);
    const contributors=[];
    const previousSamples=samples;
    const addSource=(weight,returning=false,tailWeight=weight)=>{
      for(const item of source){
        const position=clamp(item.amount+inertia*item.speed,0,1);
        const lower=!returning&&setDown>0&&item.name==='Happy'?ease(age/(setDown+.36)):0;
        const amount=blend(position,Math.min(position,.37),lower);
        const influence=Math.max(0,item.mix+inertia*item.rate);
        const trail=Math.max(0,item.trail+inertia*item.tailRate)*(returning?1:tailWeight);
        if(Math.max(influence*weight,trail)>.00001)contributors.push({...item,elapsed:(item.elapsed??0)+inertia*(item.advancing||0),amount:returning?amount*weight:amount,
          trail,mix:returning?influence:influence*weight});
      }
    };
    if(state.action){
      const clip=clips[state.action],t=state.elapsed,spec=reactions[state.action];
      const fade=exchange?ease((age-setDown)/(exchange-setDown)):1;
      // A second envelope keeps the fingers and ruffle trailing the upper arm.
      // Both envelopes are captured if a new motion interrupts the turn.
      const trail=fade-.54*fade*(1-fade);
      if(fade<1)addSource(1-fade,false,1-trail);
      if(spec){
        // The approach accelerates early. The return takes a softer route
        // and gives the fabric time to drop after the fingers relax.
        const amount=gestureAmount(t,clip.length,spec);
        if(amount>0&&fade>0)contributors.push({name:state.action,elapsed:t,advancing:state.held?0:1,sequence,amount,mix:fade,trail,returning:Number(t>clip.length-spec.release)});
      }else if(fade<1)contributors.push({name:'',sequence,amount:0,mix:fade,trail});
      const outgoing=ease((t-clip.length+.43)/.43);
      const values=clip.sample(t);
      for(const id of Object.keys(idle)){
        if(id==='ParamBreath'||id==='ParamGhostFloat')continue;
        let v=values[id]??idle[id];
        const eye=id.endsWith('Open'),look=id.startsWith('ParamEyeBall');
        if(state.held&&eye)v*=idle[id];
        const enter=ease(age/(eye ? .18 : look ? .31 : exchange ? Math.min(exchange,.79):.41));
        const start=eye?(from[id]??idle[id]):prior(id);
        idle[id]=blend(blend(start,v,enter),idle[id],outgoing);
      }
    }
    if(release>0){
      release=Math.max(0,release-dt);
      const a=ease(release/releaseLength);
      addSource(a,true);
      for(const id of Object.keys(idle)){
        if(id!=='ParamBreath'&&id!=='ParamGhostFloat')idle[id]=blend(idle[id],prior(id),id.endsWith('Open')?ease(1-age/.18):a);
      }
    }
    const total=contributors.reduce((v,item)=>v+item.mix,0)||1;
    const tailTotal=contributors.reduce((v,item)=>v+item.trail,0)||1;
    samples=contributors.map(item=>{
      const mix=item.mix/total,trail=item.trail/tailTotal;
      const prev=previousSamples.find(v=>v.sequence===item.sequence);
      return {...item,mix,trail,tailRate:dt?clamp((trail-(prev?.trail??trail))/dt,-3,3):0,
        speed:prev&&dt?clamp((item.amount-prev.amount)/dt,-1.4,1.4):0,
        rate:dt?clamp((mix-(prev?.mix??mix))/dt,-2.8,2.8):0,returning:Math.max(item.returning||0,release>0?ease(age/(item.name==='Reap' ? .41 : .24)):0)};
    });
    const amount=samples.reduce((sum,p)=>sum+p.amount*p.mix,0);
    layers=amount>.00001?[{name:reactions[state.action]?state.action:samples.find(v=>v.name).name,
      amount:Math.abs(1-amount)<1e-7?1:amount,samples}]:[];
    velocity=Object.fromEntries(Object.keys(idle).map(id=>[id,dt?clamp((idle[id]-(pose[id]??idle[id]))/dt,-55,55):0]));
    pose=idle;
    for(const [id,value] of Object.entries(pose))set(id,value);
    const {action,elapsed}=state,length=clips[action]?.length||0;
    const lead=ease((elapsed-.16)/.48)*ease((length-elapsed)/.64);
    const offset=action==='Listen'?[-84,-48,0]:action==='Look'?[pose.ParamEyeBallX*42,-pose.ParamEyeBallY*52,0]:
      action==='Wink'?[-48,-74,1]:[0,0,0];
    companion=offset.map((v,i)=>blend(origin[i],lead*v,ease(age/.38)));
    // Sample secondary movement on the breathing clock, even during holds.
    // Use the previous cycle for negative offsets so seeking and wrapping
    // produce exactly the same pose as continuous playback.
    const air=clips.Idle,phase=state.time%air.length;
    const past=delay=>air.sample(phase+air.length-delay).ParamBreath;
    const breathTrail=[past(.145)-idle.ParamBreath,past(.29)-idle.ParamBreath];
    draw(renderDelta,{seek:state.paused&&renderDelta===0,time:state.time,layers,action,elapsed,length,companion,breathTrail,focus:follow.focus});
  }
  function tick(now){
    if(state.paused||document.hidden){last=null;return}
    if(last!==null&&now<=last)return;
    const dt=last===null?0:clamp((now-last)/1000,0,.075);
    last=Number.isFinite(now)?now:null;
    advance(dt);
  }
  function loop(now){tick(now);frame=requestAnimationFrame(loop)}
  function resetTarget(){target.inside=false}
  function pointer(e){
    if(e.pointerType==='touch')return;
    const box=document.querySelector('canvas').getBoundingClientRect();
    // Aim from the painted eyes, including the bottom-aligned framing
    // on tall canvases. Ease into the limits before the pointer hits an edge.
    const close=document.querySelector('[data-id="zoom"] [aria-pressed="true"]')?.value==='1';
    const scale=close?Math.min(box.width/850,box.height/860):Math.min(box.width/1402,box.height/1842);
    if(!(scale>0))return;
    const eyeY=close?box.height/2+58*scale:box.height-(1770-461)*scale;
    const dx=e.clientX-box.left-box.width/2,dy=eyeY-(e.clientY-box.top);
    target.x=Math.tanh(1.85*dx/Math.min(box.width*.5,(close?420:730)*scale));
    target.y=Math.tanh(1.7*dy/Math.max(1,dy>0?eyeY:Math.min(box.height-eyeY,740*scale)));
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
      from={...pose};initialVelocity=velocity;source=samples;exchange=0;
      // A kitten at cheek height travels farther than one just peeking
      // above the cuff. Leave time to lower it before dropping the arms.
      const lifted=source.reduce((s,c)=>s+(c.name==='Happy'?c.mix*c.amount:0),0);
      // A startled companion needs time to peek out and exhale after
      // the shaft is gone. An interrupted wind-up has no recovery beat.
      const startled=source.reduce((s,c)=>s+(c.name==='Reap'?
        c.mix*c.amount*ease((c.elapsed-4.61)/.34):0),0);
      release=releaseLength=1.3+1.6*lifted+1.24*startled;
      state.action='';state.elapsed=0;state.held=false;next=state.time+15;
      if(state.paused)pause(false);else sync();
    }
  };
  sync();advance(0);frame=requestAnimationFrame(loop);
  return {state,play,pause,stop(){cancelAnimationFrame(frame)},
    sample(time,action='',elapsed=0,frameDelta=0){
      sequence++;age=1;manual=false;exchange=0;source=[];samples=[];initialVelocity={};state.held=false;release=0;
      pause(true);state.time=Math.max(0,Number.isFinite(time)?time:0);
      target.inside=false;for(const key in follow)follow[key]=0;
      state.action=actions.includes(action)?action:'';from=clips.Idle.sample(state.time);
      state.elapsed=Math.max(0,Number.isFinite(elapsed)?elapsed:0);advance(0,frameDelta);sync();
    },tick};
}
