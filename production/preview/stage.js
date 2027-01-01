// Each button keeps its text label as its accessible name.
const signs={
  Listen:'M6 11a6.5 6.5 0 1 1 11.7 4c-2.4 2.5-1.7 6-5.5 6a3.4 3.4 0 0 1-3.4-3.4M9.3 10.6a3.3 3.3 0 1 1 6.6 0c0 2.3-2.7 2.4-2.7 4.5M3.5 6.5 2 5m1.5 9L2 16',
  Look:'M1.5 12Q12 -2 22.5 12Q12 26 1.5 12ZM11 8.6a3.4 3.4 0 1 0 .1 0M7 4l-1-1.5M12 3V1.5M17 4l1-1.5',
  Wink:'M21 12a9 9 0 1 1-6-8.5M7 10v2m6-1 3-1m-7 5q2.5 3 5 0M19 2v5m-2.5-2.5h5',
  Shy:'M19.5 10.5a8 8 0 0 0-15 0M7 12l2-1m6 0 2 1M9.5 15h5M3 13l-1 2 2 3 4 2 2-2-3-3m14-2 1 2-2 3-4 2-2-2 3-3',
  Happy:'M4 10 3.5 3.5l5 3a13 13 0 0 1 7 0l5-3L20 10a7.8 7.8 0 0 1 1 4c0 4.5-4 7-9 7s-9-2.5-9-7a7.8 7.8 0 0 1 1-4ZM8 12v1.4m8-1.4v1.4M10 16q2 2 2 0 0 2 2 0M1 13l3 1m16 0 3-1M1 17l3-1m16 0 3 1',
  Vow:'M12 12C-2 4 9 0 12 5c3-5 14-1 0 7ZM2 15h4c3-2 4-1 8 0q2.5 1.5 0 2.6h-4m4 0 6-3c2-1 3 .8 1 2.5l-7.5 4L6 19H2Z',
  Grab:'M12 2c6 0 9 5 8 10-.7 4-5.2 5.3-4 10C11 18 4 17 4 10a8 8 0 0 1 8-8ZM9 8v2m6-2v2M11 13h2',
  Pat:'M2 18q.9-9 9.5-9t9.5 9M8 14l1.5 1 1.5-1m2 0 1.5 1 1.5-1M4 7l6-4q2-.9 5 0l6 2q1 2-2 2l-6-1M3 4l-1-1m4 0V1',
  Dismay:'M4 7q8-6 16 0M4 7q-4 5 0 10t16 0q4-5 0-10M6.5 11h3m5 0h3M10 16h4M18 2v4m3-3v5',
  Cuddle:'M4 12Q-1 5 6 4c3-1 6 3 6 3s3-4 6-3q7 1 2 8M3 11q-2 4 2 7l5 3 2-1-1-2-5-4m15-3q2 4-2 7l-5 3-2-1 1-2 5-4M9 13l3 2 3-2',
  Spin:'M4.5 17C-4 8 11-2 19 6c7 7-2 17-10 13-7-4-2-13 5-10 4 2 0 8-3 5M19 17v5m-2.5-2.5h5',
  Sulky:'M5 8q3-6 10-4M4 10q-5 9 5 10h6q10-1 5-10M7 10l3 1m4 0 3-1M10 15l2-1 2 1M17 1q0 4 4 4m-4 3q0-3-3-3m5 2 2 2',
  Amazed:'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9ZM19 1v7m-3.5-3.5h7M18 16v6m-3-3h6',
  Reap:'M5 22 16 4M3 9Q11-5 22 9l-4 1Q12 4 3 9ZM9 18l-3-2m10-2v6m-3-3h6',
  Butterfly:'M12 12C5-1-1 3 3 10q1 2 4 3c-8 6 0 12 5 2 5 10 13 4 5-2q3-1 4-3c4-7-2-11-9 2Zm0-2v7m0-7q0-5-3-6m3 6q0-5 3-6',
  Nervous:'M9 4a9 9 0 1 0 12 10M7 11v1m5-1v1M7 17l2-1 2 1 2-1M18 2q-7 9 0 9 7 0 0-9Z',
  Victory:'M3 7l5 4 4-8 4 8 5-4-2 10H5L3 7Zm3 13h12M12 12v2',
  Sleep:'M13 4C1 2-1 20 11 21c5 0 8-3 9-6C12 17 8 10 13 4ZM15 3h6l-6 6h6',
  Dream:'M5 14q-4-1-2-5 1-2 4-2c2-7 11-5 11 1 5 0 5 6 1 6M12 21c-10-6-3-11 0-7 3-4 10 1 0 7Z',
  Moved:'M19 9c0-6-8-8-13-4M4 7q-5 10 5 13h6M7 10v2m7-2v2m-6 4q2-2 4 0m7-5c-11 13 9 13 0 0Z',
  Fluster:'M5 18q-6-7 1-13M10 3q10-2 11 9 0 10-12 9M12 7v6m0 3v.5M2 4 1 3m20 0 1-1m-2 16 2 1',
  Reach:'M6 14 3.5 9Q3 6 5.4 7l3 4.5-2-7q.2-3 2.6-1.2l2.6 6.6-1-7q1-2 2.6-.2l1.9 7.7.4-5.5q.7-2 2.4-.2l.5 10 1-3q1-2 3-.4l-2.7 7q-4 6-10 2L6 14ZM2 14q0 4 3 6M20 4l2 3'
};
export function setupStage(player,canvas){
  const $=id=>document.getElementById(id),main=document.querySelector('main');
  for(const button of document.querySelectorAll('[data-act]')){
    const path=signs[button.dataset.act];
    if(path)button.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>');
  }
  const toggle=(button,on,label)=>{
    button.setAttribute('aria-pressed',String(on));
    button.setAttribute('aria-label',label);button.title=label;
  };
  const focus=$('focus'),full=$('fullscreen');
  focus.onclick=()=>{
    const on=main.classList.toggle('focus');
    toggle(focus,on,on?'显示面板':'隐藏面板');
  };
  full.hidden=!document.fullscreenEnabled;
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{
      // Some embedded viewers expose the API but disallow entry.
      full.hidden=true;
      if(!main.classList.contains('focus'))focus.click();
    }
  };
  document.addEventListener('fullscreenchange',()=>{
    const on=!!document.fullscreenElement;
    toggle(full,on,on?'退出全屏':'全屏');
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!document.fullscreenElement&&main.classList.contains('focus'))focus.click();
    if(event.target===canvas&&['Enter',' '].includes(event.key)){
      event.preventDefault();
      if(!event.repeat)player.play('Wink');
    }
  });
}
