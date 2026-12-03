const consolePanel=document.getElementById('game-console');
const layout=consolePanel.parentElement;
const handle=document.getElementById('game-resize');
const widthKey='pasar-angka:game-width';
const minWidth=Number(handle.getAttribute('aria-valuemin'));
const maxWidth=Number(handle.getAttribute('aria-valuemax'));

function currentWidth(){
  return 100*consolePanel.getBoundingClientRect().width/layout.getBoundingClientRect().width;
}
function reportWidth(){
  const width=currentWidth();
  if(!Number.isFinite(width))return;
  const value=String(Math.round(width));
  handle.setAttribute('aria-valuenow',value);
  handle.setAttribute('aria-valuetext',value+' percent');
}
function setWidth(width){
  layout.style.setProperty('--game-width',Math.max(minWidth,Math.min(maxWidth,width))+'%');
  reportWidth();
}
function rememberWidth(){
  try{localStorage.setItem(widthKey,parseFloat(layout.style.getPropertyValue('--game-width')));}catch{}
}
try{
  const saved=Number(localStorage.getItem(widthKey));
  if(saved>=minWidth && saved<=maxWidth)setWidth(saved);
}catch{}
new ResizeObserver(reportWidth).observe(consolePanel);

let dragOffset=0;
handle.addEventListener('pointerdown',event=>{
  if(!event.isPrimary || event.button!==0)return;
  dragOffset=event.clientX-consolePanel.getBoundingClientRect().right;
  handle.setPointerCapture(event.pointerId);
});
handle.addEventListener('pointermove',event=>{
  if(!handle.hasPointerCapture(event.pointerId))return;
  const bounds=layout.getBoundingClientRect();
  setWidth(100*(event.clientX-dragOffset-bounds.left)/bounds.width);
});
handle.addEventListener('lostpointercapture',()=>{
  if(layout.style.getPropertyValue('--game-width'))rememberWidth();
});
handle.addEventListener('keydown',event=>{
  const width=currentWidth();
  const widths={ArrowLeft:width-2,ArrowRight:width+2,Home:minWidth,End:maxWidth};
  if(!Object.hasOwn(widths,event.key))return;
  event.preventDefault();
  setWidth(widths[event.key]);
  rememberWidth();
});

const fullscreen=document.getElementById('fullscreen');
const notice=document.getElementById('fullscreen-note');
const root=document.documentElement;
const nativeFullscreen=()=>document.fullscreenElement || document.webkitFullscreenElement;
function setExpanded(expanded){
  root.classList.toggle('expanded-view',expanded);
  notice.hidden=!expanded;
  syncFullscreen();
}
function syncFullscreen(){
  const label=nativeFullscreen()?'Exit fullscreen':root.classList.contains('expanded-view')?'Exit expanded view':'Enter fullscreen';
  fullscreen.setAttribute('aria-label',label);
  fullscreen.title=label;
}
document.addEventListener('fullscreenchange',syncFullscreen);
document.addEventListener('webkitfullscreenchange',syncFullscreen);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && root.classList.contains('expanded-view'))setExpanded(false);
});
fullscreen.addEventListener('click',async()=>{
  if(root.classList.contains('expanded-view')){setExpanded(false);return;}
  if(nativeFullscreen()){
    const exit=document.exitFullscreen??document.webkitExitFullscreen;
    await exit.call(document);
    return;
  }
  try{
    const enter=root.requestFullscreen??root.webkitRequestFullscreen;
    if(enter){await enter.call(root);return;}
  }catch{ /* Embedded browsers can decline native fullscreen. */ }
  setExpanded(true);
});
