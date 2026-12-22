'use strict';
// Each pointer owns one operation. A slide, drag or cancel can never dispatch a key.
let pageFlashTimer;
function flashPage(text=deck().name,ms=680){
    const box=$("#pageFlash");
    clearTimeout(pageFlashTimer);
    box.textContent=text;box.hidden=false;
    pageFlashTimer=setTimeout(()=>box.hidden=true,ms);
}
function fullDeck(on,draw=true){
    if(deckImmersive===on)return;
    resetGestures();closeSheet();cancelPress();
    if(on){editMode=false;moving=null;$("#notice").hidden=true}
    deckImmersive=on;$("#app").classList.toggle("deckOnly",on);
    if(native&&typeof native.immersive==="function")native.immersive(on);
    if(draw)render();
    if(on&&!sessionStorage.getItem("clutch.fullHint")){
        sessionStorage.setItem("clutch.fullHint","1");
        flashPage("Swipe down or press Back to exit",1850);
    }
}
const animations=()=>!matchMedia("(prefers-reduced-motion: reduce)").matches;
function arrive(dir,offset=0){
    const grid=$(".pageViewport .keypad");
    if(!grid||!animations()||!grid.animate)return;
    const dist=offset||dir*Math.min(55,grid.clientWidth*.15);
    grid.animate([{transform:"translate3d("+dist+"px,0,0)",opacity:offset?1:.76},{transform:"none",opacity:1}],
        {duration:offset?160:145,easing:"cubic-bezier(.2,.72,.28,1)"});
}
function clearGesture(d){
    if(!d)return;
    clearTimeout(d.hold);clearTimeout(d.turn);
    d.button?.classList.remove("guarding","sourceSlot");
    d.ghost?.remove();d.peek?.remove();
    if(d.toolbar){drag=null;return}
    d.grid.style.transform="";d.grid.style.willChange="";
    d.grid.classList.remove("sliding");
    for(const b of all(".cap.destination"))b.classList.remove("destination");
    d.view.classList.remove("edgePrev","edgeNext");
    if(drag===d)drag=null;
}
function resetGestures(){
    clearTimeout(pageFlashTimer);$("#pageFlash").hidden=true;
    if(!drag)return;
    const d=drag;
    ignoreTap=clock()+550;
    if(d.mode==="move")pageIndex=d.page;
    clearGesture(d);
}
function abortGesture(){
    if(!drag)return;
    resetGestures();
    if(state.tab==="Deck")render()
}
function holdUnmute(d){
    const mic=mainMic();
    if(!pref.guard||!mic?.muted||!state.online||muteJob||d.action?.key!=="mic")return;
    d.guarded=true;d.button.classList.add("guarding");
    d.hold=setTimeout(()=>{
        if(drag!==d||d.moved||!state.online||mic!==mainMic()||!mic.muted||view)return;
        d.spent=true;d.button.classList.remove("guarding");
        tryRun(()=>setMute(mic,false))
    },480)
}
function beginGesture(e){
    if(!e.isPrimary){if(drag)abortGesture();return}
    ignoreTap=0;
    if(e.button!==0||view||state.tab!=="Deck"||$("#app").hidden||!$("#lost").hidden)return;
    const tool=e.target.closest(".deckBar button[data-go],#deckFull");
    if(tool){
        drag={id:e.pointerId,toolbar:true,button:tool,x:e.clientX,y:e.clientY};
        try{tool.setPointerCapture(e.pointerId)}catch{}
        return;
    }
    const grid=e.target.closest(".pageViewport > .keypad:not(.peek)");
    if(!grid)return;
    if(drag)abortGesture();
    const b=e.target.closest(".cap"),i=b?Number(b.dataset.arg):-1;
    const action=deck().tiles[i];
    const d=drag={id:e.pointerId,grid,view:grid.parentElement,button:b,action,slot:i,page:pageIndex,
        x:e.clientX,y:e.clientY,time:clock(),lastX:e.clientX,lastY:e.clientY,mode:"",moved:false,
        editor:editMode,canMove:!!(editMode&&action&&!moving),turnDir:0,turned:false};
    if(b)try{b.setPointerCapture(e.pointerId)}catch{}
    if(!editMode)holdUnmute(d)
}
function previewSlide(d,dx){
    if(decks.length<2)return;
    const step=dx<0?1:-1;
    const span=d.grid.clientWidth+12;
    if(!d.peek||step!==d.step){
        d.peek?.remove();
        const item=decks[wrapPage(d.page+step)],el=document.createElement("div");
        el.className="keypad peek";el.setAttribute("aria-hidden","true");el.inert=true;
        el.innerHTML=item.tiles.map(keycap).join("");
        d.view.append(el);d.peek=el;d.step=step;
        d.grid.style.willChange="transform";d.grid.classList.add("sliding");
        fillLogos()
    }
    const offset=Math.max(-span,Math.min(span,dx));
    d.grid.style.transform="translate3d("+offset+"px,0,0)";
    d.peek.style.transform="translate3d("+(offset+step*span)+"px,0,0)";
    d.offset=offset;
}
function beginMove(d){
    const rect=d.button.getBoundingClientRect();
    d.ghost=d.button.cloneNode(true);d.ghost.classList.add("floatingKey");
    d.ghost.classList.remove("destination","selectedCap");
    d.ghost.removeAttribute("data-go");d.ghost.removeAttribute("data-arg");
    d.ghost.tabIndex=-1;d.ghost.setAttribute("aria-hidden","true");
    d.ghost.style.width=rect.width+"px";d.ghost.style.height=rect.height+"px";
    d.left=rect.left;d.top=rect.top;
    document.body.append(d.ghost);d.button.classList.add("sourceSlot");
    vibrate();
}
function targetSlot(d,x,y){
    const hit=document.elementFromPoint(x,y)?.closest(".cap");
    return hit&&d.grid.contains(hit)?hit:null
}
function highlightSlot(d){
    const next=targetSlot(d,d.lastX,d.lastY);
    if(next!==d.target){
        d.target?.classList.remove("destination");d.target=next;
        if(next!==d.button)next?.classList.add("destination")
    }
}
function trackEdge(d){
    if(decks.length<2)return;
    const r=d.view.getBoundingClientRect();
    const zone=Math.min(36,Math.max(19,r.width*.064));
    const dir=d.lastY<r.top||d.lastY>r.bottom?0:d.lastX<=r.left+zone?-1:d.lastX>=r.right-zone?1:0;
    if(dir===d.turnDir)return;
    clearTimeout(d.turn);d.turnDir=dir;
    d.view.classList.toggle("edgePrev",dir===-1);
    d.view.classList.toggle("edgeNext",dir===1);
    if(!dir)return;
    d.turn=setTimeout(()=>{
        if(drag!==d||d.mode!=="move"||d.turnDir!==dir)return;
        pageIndex=wrapPage(pageIndex+dir);
        d.view.classList.remove("edgePrev","edgeNext");
        d.grid.innerHTML=deck().tiles.map(keycap).join("");
        $(".deckBar").outerHTML=titleBar();
        if(pageIndex===d.page){
            d.button=d.grid.children[d.slot];d.button.classList.add("sourceSlot")
        }
        vibrate();highlightSlot(d);paintMeters();fillLogos()
    },480)
}
function moveGesture(e){
    const d=drag;
    if(!d||d.id!==e.pointerId||d.spent)return;
    d.lastX=e.clientX;d.lastY=e.clientY;
    const dx=d.lastX-d.x,dy=d.lastY-d.y;
    if(!d.moved){
        if(Math.hypot(dx,dy)<10)return;
        d.moved=true;clearTimeout(d.hold);d.button?.classList.remove("guarding");
        if(d.toolbar)return;
        d.mode=d.canMove?"move":Math.abs(dx)>Math.abs(dy)?"slide":"vertical";
        try{$("#main").setPointerCapture(d.id)}catch{}
        if(d.mode==="move")beginMove(d);
    }
    if(d.mode==="move"){
        d.ghost.style.transform="translate3d("+(d.left+dx)+"px,"+(d.top+dy-6)+"px,0) scale(.94)";
        highlightSlot(d);trackEdge(d)
    }else if(d.mode==="slide")previewSlide(d,dx);
}
// A browser can suppress click immediately after a fast swipe. Route all deck
// taps on release and discard only the compatibility click for this pointer.
// Keyboard and assistive clicks still use the standard button action handler.
function tapDeckButton(b){
    if(!b?.isConnected||b.disabled)return;
    const name=b.dataset.go,fn=actions[name];
    if(!fn)return;
    tryRun(()=>runControl(name,fn,b));
    ignoreTap=clock()+550
}
function endGesture(e){
    const d=drag;
    if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(e.type!=="pointerup")return abortGesture();
    if(!d.moved&&!d.spent&&Math.hypot(dx,dy)>=10)moveGesture(e);
    const time=clock()-d.time;
    if(d.moved||d.guarded||d.spent)ignoreTap=clock()+550;
    const dest=d.mode==="move"?targetSlot(d,e.clientX,e.clientY):null;
    clearGesture(d);
    if(d.spent||view||state.tab!=="Deck"||!$("#lost").hidden)return;
    if(!d.moved){
        if(d.guarded||!d.button)return;
        if(d.toolbar)return tapDeckButton(d.button);
        if(d.editor===editMode&&pageIndex===d.page&&deck().tiles[d.slot]===d.action)tapDeckButton(d.button);
        return;
    }
    if(d.toolbar)return;
    if(d.mode==="move"){
        if(dest){
            swapSlots({page:d.page,slot:d.slot},Number(dest.dataset.arg));vibrate()
        }else{pageIndex=d.page;render()}
        return;
    }
    if(deckImmersive&&dy>Math.min(84,Math.max(48,innerHeight*.12))&&dy>Math.abs(dx)*1.24){
        fullDeck(false);return;
    }
    if(d.mode==="slide"&&decks.length>1){
        const threshold=Math.min(87,Math.max(38,d.grid.clientWidth*.145));
        if(Math.abs(dx)>Math.abs(dy)*1.15&&(Math.abs(dx)>=threshold||(time<260&&Math.abs(dx)>32))){
            const dir=dx<0?1:-1;
            pageIndex=wrapPage(d.page+dir);rememberPage();render();
            const span=d.grid.clientWidth||$(".keypad")?.clientWidth||innerWidth;
            const rest=Math.max(1,span+12-Math.abs(dx));
            arrive(dir,dir*rest);
            if(deckImmersive)flashPage();
        }else if(d.offset)arrive(Math.sign(dx),d.offset);
    }
}
document.addEventListener("pointerdown",beginGesture,true);
document.addEventListener("pointermove",moveGesture,true);
document.addEventListener("pointerup",endGesture,true);
document.addEventListener("pointercancel",endGesture,true);
document.addEventListener("click",e=>{
    if(e.detail>0&&clock()<ignoreTap){e.preventDefault();e.stopImmediatePropagation()}
},true);
document.addEventListener("keydown",e=>{
    if(view||state.tab!=="Deck"||$("#app").hidden)return;
    if(e.key==="Escape"&&deckImmersive){e.preventDefault();fullDeck(false)}
    if(!drag&&decks.length>1&&(e.key==="ArrowRight"||e.key==="ArrowLeft")){
        e.preventDefault();const dir=e.key==="ArrowRight"?1:-1;selectPage(wrapPage(pageIndex+dir),dir)
    }
});
window.addEventListener("blur",abortGesture);
window.addEventListener("resize",abortGesture);
persist();network("usb");addressFields(false);formBusy(false);
if(localStorage.getItem('last'))savedPC();
