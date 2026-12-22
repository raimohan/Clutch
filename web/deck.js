'use strict';
const blackName="Clutch Black",delay=ms=>new Promise(done=>setTimeout(done,ms));
let privateReady=false,coverJob=null,previousScene="";
function renderShield(){
    const active=state.program===blackName,el=$("#shield");
    el.className=active?"covered":"";
    el.innerHTML=icon(active?"ShieldOn":"Shield",23)+"<span>"+(coverJob?"Checking…":active?privateReady?"Restore":"Check cover":"Hide video")+"</span>";
    el.disabled=!!coverJob||!state.online;
    if(onlyPC){el.disabled=false;el.innerHTML=icon("Link")+"Connect OBS"}
    document.body.classList.toggle("private",active&&privateReady);
}
function privacyChanged(name){if(name!==blackName)privateReady=false;renderShield()}
const sceneOf=x=>x.currentProgramSceneName||x.sceneName;
async function verifyEmpty(){
    const [items,filters]=await Promise.all([call("GetSceneItemList",{sceneName:blackName}),call("GetSourceFilterList",{sourceName:blackName})]);
    if(items.sceneItems.length||filters.filters.length)throw Error("Clutch Black contains sources or filters. Remove them in OBS before using privacy.");
}
async function verifyCover(){
    const stamp=link.generation;
    if(sceneOf(await call("GetCurrentProgramScene"))!==blackName)throw Error("OBS is not on the black scene.");
    await verifyEmpty();
    const cursor=(await call("GetCurrentSceneTransitionCursor")).transitionCursor;
    if(cursor!==1||sceneOf(await call("GetCurrentProgramScene"))!==blackName||stamp!==link.generation||!link.ready)throw Error("Could not confirm the black scene.");
    state.program=blackName;privateReady=true;renderShield();queue();
}
async function cover(){
    programCheck();privateReady=false;
    const gen=link.generation,guard=()=>{if(!link.ready||gen!==link.generation)throw Error("Connection changed. Try again.")};
    const current=sceneOf(await call("GetCurrentProgramScene"));
    if(current!==blackName){
        const list=await call("GetSceneList");guard();
        if(!list.scenes.some(x=>x.sceneName===blackName)){
            await call("CreateScene",{sceneName:blackName});guard();
            const fx=await call("GetSceneTransitionList");
            const cut=fx.transitions.find(t=>t.transitionKind==="cut_transition"||t.transitionName==="Cut");
            if(cut&&supported("SetSceneSceneTransitionOverride"))await call("SetSceneSceneTransitionOverride",{sceneName:blackName,transitionName:cut.transitionName,transitionDuration:0}).catch(()=>{});
        }
        await verifyEmpty();guard();
        previousScene=current;
        sessionStorage.setItem("clutchPrevious:"+context(),current);
        clearTimeout(returnTimer);replay=null;
        await call("SetCurrentProgramScene",{sceneName:blackName});
        await delay(120);guard();
    }
    for(let i=0;i<46;i++){
        guard();
        if((await call("GetCurrentSceneTransitionCursor")).transitionCursor===1)break;
        await delay(95);
    }
    guard();await verifyCover();
}
async function shieldOn(){
    if(coverJob)return coverJob;
    const gen=link.generation;
    coverJob=cover();renderShield();queue();
    try{await coverJob}finally{coverJob=null;if(gen===link.generation){renderShield();queue()}}
}
function privacy(){
    if(onlyPC)return stopSession();
    if(view==="settings")closeSheet();
    if(state.program!==blackName||!privateReady)return shieldOn().then(()=>toast("Video hidden · audio unchanged"));
    const dest=previousScene||sessionStorage.getItem("clutchPrevious:"+context());
    if(!dest||!state.scenes.includes(dest)){show("Scenes");toast("Choose a scene to return to.");return}
    confirmAction("Show "+dest+"?","Switch back on your PC first. Check that private windows are closed before showing the program.","Show video",async()=>{
        await call("SetCurrentProgramScene",{sceneName:dest});privateReady=false;renderShield()
    });
}
function seg(values,v,op){return '<div class="segments">'+values.map(name=>btn(op,name,"",name===v?"chosen":"",name)).join("")+'</div>'}
let obsPart="Scenes";
function obsHTML(){
    if(onlyPC)return '<div class="emptyPC">'+icon("Monitor",38)+'<h2>OBS is disconnected</h2>'+btn("disconnect","Connect OBS","Link","primary")+"</div>";
    const v=obsPart;
    return `<div class="subControls">${seg(["Scenes","Sources","Outputs","More"],v,"obsPart")}</div><div class="obsBody">${v==="Scenes"?sceneDeck():v==="Sources"?sources():v==="Outputs"?outputs():extra()}</div>`;
}
const built={
    scenes:["Scenes","Layers"],record:["Record","Dot","red"],stream:["Go live","Radio","red"],
    save:["Save replay","RotateCcw","gold"],pause:["Pause rec","Pause"],buffer:["Buffer","RotateCw"],
    studio:["Studio mode","Columns2"],sources:["Sources","LayoutGrid"],snapshot:["Snapshot","Camera"],
    mic:["Mic","Mic","green"],replay:["Play replay","Play"],lastRecord:["Last recording","Film"],
    virtual:["Virtual cam","Video"],transition:["Transition","ArrowLeftRight"],take:["Take","ArrowRight"],
    outputs:["Outputs","Radio"],black:["Hide video","Shield"],windows:["PC audio","Volume2"],
    status:["Statistics","Activity"],split:["Split file","Clapperboard"],chapter:["Chapter","NotebookPen"],
    play:["Play / pause","PlayCircle"],next:["Next track","SkipForward"],previous:["Previous","SkipBack"],
    louder:["Volume +","Volume2"],quieter:["Volume −","Volume2"],silence:["Mute PC","VolumeX"],
    coverMute:["Mute & hide","ShieldOn","gold"],fullscreen:["Big mic","Maximize"],monitor:["Monitor","Monitor"],
    choose:["Choose mic","Mic"],keys:["Hotkeys","Keyboard"],apps:["PC apps","Tabs"]
};
const isMedia=k=>["play","next","previous","louder","quieter","silence"].includes(k);
const make=k=>({kind:"control",key:k});
const blank=()=>Array.from({length:9},()=>null);
const primaryDeck=()=>({name:"Main deck",tiles:["mic","record","stream","scenes","save","sources","apps","windows","black"].map(make)});
const layoutKey="decks2",lastPageKey="clutch.lastDeck";
function loadPages(){
    let old;
    try{old=JSON.parse(localStorage.getItem(layoutKey)||"null")}catch{}
    if(!Array.isArray(old)||!old.length||old.some(d=>!d||!Array.isArray(d.tiles)||d.tiles.length!==9))return [primaryDeck()];
    if(!localStorage.getItem("clutch.grid21")){
        // Keep every assigned button and its original coordinates on upgrade.
        const has=k=>old.some(d=>d.tiles.some(a=>a?.key===k&&a.kind==="control"));
        if(!has("mic")){
            let idx=old[0].tiles.findIndex(a=>!a);
            if(idx!==-1)old[0].tiles[idx]=make("mic");
            else{
                const tiles=blank();tiles[0]=make("mic");tiles[1]=make("black");
                old.push({name:"Quick controls",tiles});
            }
        }
        if(!has("black")){
            const idx=old[0].tiles.findIndex(a=>!a);
            if(idx!==-1)old[0].tiles[idx]=make("black");
        }
    }
    return old;
}
let decks=loadPages(),pageIndex=Number(localStorage.getItem(lastPageKey))||0;
if(!Number.isInteger(pageIndex)||!decks[pageIndex])pageIndex=0;
let editMode=false,editingSlot=null,moving=null,drag=null,ignoreTap=0,pendingPin=null,deckImmersive=false;
const deck=()=>decks[pageIndex];
const wrapPage=i=>(i+decks.length)%decks.length;
function rememberPage(){try{localStorage.setItem(lastPageKey,String(pageIndex))}catch{}}
function saveDecks(draw=true){
    try{
        localStorage.setItem(layoutKey,JSON.stringify(decks));
        localStorage.setItem("clutch.grid21","1");rememberPage()
    }catch{toast("Phone storage full. Changes are temporary.",true)}
    if(draw)render();
}
saveDecks(false);
function selectPage(i,animate=0){
    if(!decks[i]||pageIndex===i)return;
    pageIndex=i;rememberPage();render();
    if(animate)arrive(animate);
    if(deckImmersive)flashPage();
}
function titleBar(){
    const hintLine=moving?"Choose a slot on any deck":editMode?(decks.length>1?"Drag · hold at edge for next deck":"Drag to move · tap to change"):onlyPC?"PC controls":state.program===blackName&&privateReady?"Video hidden":state.program||"Reading OBS…";
    let action=btn("editMode",editMode?"Done":"Edit",editMode?"Check":"Edit",editMode?"mini primary":"mini");
    const arrows=decks.length>1?square("pageStep","ArrowLeft","Previous deck","-1","flat")+'<small>'+ (pageIndex+1)+' / '+decks.length+'</small>'+square("pageStep","ArrowRight","Next deck","1","flat"):"";
    return `<div class="deckBar"><button class="deckName" data-go="pageMenu" aria-label="Manage decks"><b><span>${esc(deck().name)}</span> ${icon("ChevronDown",17)}</b><span>${esc(hintLine)}</span></button><div class="pageArrows">${arrows}</div>${action}</div>`;
}
function elapsedText(k){
    const s=state.outputs[k];
    return !s?.outputActive?"":s.outputReconnecting?"Reconnecting":s.outputPaused?"Paused":stamp((s.outputDuration||0)+Math.max(0,clock()-s.at))
}
function tileInfo(a){
    let name='',img='',style='',live=false,sub="",timer="";
    if(a.kind==="control"){
        const key=a.key;
        [name,img,style=""]=built[key]||["Choose action","Plus"];
        if(img==="PlayCircle")img="Play";
        if(key==="mic"){
            const m=mainMic();
            name=onlyPC?"Mic offline":muteJob?(muteJob.mute?"Muting…":"Unmuting…"):!m?"Choose mic":m.muted?"Mic muted":"Mic on";
            img=m?.muted?"MicOff":"Mic";
            style="micTile "+(!m||muteJob?"waiting":m.muted?"isMuted":"isOpen");
            if(a.label)sub=name
        }
        if(key==="record"&&running("Record")){name="Stop rec";img="Square";live=true;timer="Record"}
        if(key==="stream"&&running("Stream")){name="End stream";live=true;timer="Stream"}
        if(key==="pause"&&state.outputs.Record?.outputPaused){name="Resume";img="Play";live=true}
        if(key==="studio")live=!!state.studio;
        if(key==="save"&&!running("ReplayBuffer"))name="Start buffer";
        if(key==="buffer"&&running("ReplayBuffer")){name="Stop buffer";live=true}
        if(key==="black"){
            if(coverJob)name="Checking…";
            else if(state.program===blackName){name=privateReady?"Restore":"Check cover";live=true;style="coveredKey";img="ShieldOn"}
            if(a.label&&live)sub=name;
        }
        if(isMedia(key))style="neutral";
    }else{
        name=a.name;
        img=a.kind==="site"?"Globe":a.kind==="scene"?"Layers":a.kind==="source"?"Eye":a.kind==="hotkey"?"Keyboard":"Tabs";
        if(a.kind==="scene"&&a.name===state.program)live=true;
    }
    return {name:a.label||name,style,img,live,sub,timer};
}
function keycap(a,i){
    const {name,img,style,live,sub,timer}=a?tileInfo(a):{name:"Add",img:"Plus",style:"empty"};
    const mic=a?.key==="mic",sig=editMode&&a?icon("Drag",15):a?.private?icon("Shield",14):live?'<i class="led"></i>':'';
    const meter=mic?'<span class="tileLevel"><i></i></span>':"";
    const caption=timer?`<small data-elapsed="${timer}">${esc(elapsedText(timer))}</small>`:sub?`<small>${esc(sub)}</small>`:"";
    const selected=moving&&moving.page===pageIndex&&moving.slot===i;
    return `<button class="cap ${style||''} ${live?'lit':''} ${selected?'selectedCap':''}" data-go="slot" data-arg="${i}" data-kind="${esc(a?.key||a?.kind||'empty')}" aria-label="${esc(name+(sub?' '+sub:''))}">${sig?'<span class="badge">'+sig+'</span>':''}${a?.kind==="app"?logo(a.id,a.name):icon(img,31)}<span class="capName">${esc(name)}</span>${caption}${meter}</button>`;
}
function deckHTML(){
    let prompt="";
    if(!editMode){
        if(onlyPC)prompt=btn("disconnect","Connect OBS","Link","mini");
        else if(state.program===blackName&&!deck().tiles.some(a=>a?.key==="black"))prompt=btn("privacy",privateReady?"Restore video":"Check cover","ShieldOn","mini coveredKey");
        else if(replay)prompt=btn("returnScene","Return to "+replay.previous,"Undo2","primary");
    }
    return `<div class="deskGrid ${editMode?'editing':''}">${titleBar()}<div class="pageViewport"><div class="keypad">${deck().tiles.map(keycap).join("")}</div></div>${prompt}</div>`;
}
function pageMenu(){
    const from=moving!==null;
    const command=from?hint("Select a deck, then tap the destination button."):row(btn("addDeck","New deck","Plus","primary"),btn("duplicatePage","Duplicate","Layers"));
    const list=decks.map((d,i)=>row(btn("pageGo",d.name,i===pageIndex?"CircleCheck":"LayoutGrid",i===pageIndex?"selectedItem":"flat",i),from?"":square("rename","Edit","Rename",i,"flat"))).join("");
    sheet("pages",from?"Move to deck":"Your decks",command+list+(!from&&decks.length>1?row(btn("deletePage","Delete current deck","Trash","flat")):""));
}
function pageEditor(i){
    const v=i===-2?(deck().name.slice(0,21)+" copy"):i<0?"":decks[i].name;
    sheet("rename",i===-2?"Duplicate deck":i<0?"New deck":"Rename deck",field("Name","pageName",v,"text",'maxlength="26" placeholder="Gaming"')+row(btn("savePage","Save","Check","primary",i)));
}
function swapSlots(source,slot){
    const from=decks[source.page]?.tiles,to=deck().tiles;
    if(!from?.[source.slot]||slot<0||slot>=9)return;
    [from[source.slot],to[slot]]=[to[slot],from[source.slot]];
    moving=null;saveDecks();
}

function editSlot(i){
    const a=deck().tiles[i];editingSlot=i;
    const html=a?row(btn('moveBtn','Move','Swap'),btn('removeBtn','Remove','Trash'))+
    '<div class="row">'+field('Button name','capTitle',a.label||"","text",'maxlength="28" placeholder="'+esc(tileInfo({...a,label:""}).name)+'"')+btn('changeName','Save','','mini')+'</div>':'';
    sheet("editSlot",a?"Edit button":"Add button",html+
       '<div class="choices">'+btn('chooseControl','OBS controls','SlidersHorizontal')+btn('chooseScene','Scene','Layers')+
       btn('pickPC','PC app','Tabs')+btn('pickSite','Website','Globe')+btn('pcControls','PC media','Volume2')+btn('pickSource','Show or hide','Eye')+
       btn('pickKey','OBS hotkey','Keyboard')+btn('macros','Multi-action','Zap')+'</div>');
}
function putAction(a){
    if(editingSlot===null){
        pendingPin=a;
        sheet("where","Add to deck",decks.map((d,i)=>row(btn('place',d.name+'  ·  '+d.tiles.filter(v=>!v).length+' free',"LayoutGrid","",i))).join("")+row(btn("place","New deck","Plus","primary","-1")));return;
    }
    deck().tiles[editingSlot]=a;editingSlot=null;closeSheet();saveDecks();
}
function chooseControls(keys,title){
    sheet("buttons",title,'<div class="choices">'+keys.map(k=>btn("controlPick",built[k][0],built[k][1]==="PlayCircle"?"Play":built[k][1],"",k)).join("")+'</div>');
}
async function useAction(a){
    if(!a)return;
    const k=a.key;
    if(["site","app"].includes(a.kind))return pcLaunch(a);
    if(k==="apps")return show("Apps");
    if(k==="windows"){mixPart="Windows";show("Mixer");return}
    if(isMedia(k))return desktop.send("media",{Key:k});
    programCheck();
    if(a.kind==="scene")return actions.scene(a.name);
    if(a.kind==="source"){
        const ref={sceneName:a.scene,sceneItemId:a.sourceId};
        const items=(await call("GetSceneItemList",{sceneName:a.scene})).sceneItems;
        const it=items.find(x=>x.sceneItemId===a.sourceId&&x.sourceName===a.name);
        if(!it)throw Error("Source changed. Reassign this button.");
        return call("SetSceneItemEnabled",{...ref,sceneItemEnabled:!it.sceneItemEnabled});
    }
    if(a.kind==="hotkey")return hotkey(a.name);
    if(a.kind==="muteScene"){
        const m=mainMic();if(!m)throw Error("Choose the main mic.");
        await setMute(m,true);return call("SetCurrentProgramScene",{sceneName:a.name})
    }
    if(k==="black")return privacy();
    if(k==="fullscreen")return focusMode(true);
    if(k==="coverMute"){const m=mainMic();if(!m)throw Error("Choose your mic first.");await setMute(m,true);return shieldOn()}
    if(k==="mic"){if(muteJob)return;const a=mainMic();if(!a)return chooseMic();if(pref.guard&&a.muted)return confirmAction("Unmute microphone?",a.name,"Unmute",()=>setMute(a,false));return setMute(a,!a.muted)}
    if(k==="pause"&&!running("Record"))throw Error("Start recording first.");
    if(k==="take"&&!state.studio)throw Error("Enable Studio mode first.");
    if(k==="scenes"||k==="sources"||k==="outputs"||k==="monitor")return show(k[0].toUpperCase()+k.slice(1));
    if(k==="snapshot")return snapshot(state.program);
    return actions[k]?.("");
}
let busyPC=false;
async function launchOnce(a){
    if(busyPC)return;busyPC=true;
    try{await pcLaunch(a)}finally{busyPC=false}
}
function runControl(name,fn,b){
    const arg=b.dataset.arg||"";
    const a=name==="slot"&&!editMode?deck().tiles[+arg]:null;
    const change=a?(["scene","muteScene","hotkey"].includes(a.kind)||["take","replay","lastRecord","studio"].includes(a.key)):["scene","take","studio","profile","collection","fire","runKey","run","replay","lastRecord"].includes(name);
    if(coverJob&&change)throw Error("Waiting for OBS to hide video.");
    if(change&&state.program===blackName){
        if(["profile","collection","run"].includes(name))throw Error("Restore video before using this control.");
        confirmAction("Leave the black scene?","This can show your PC again. Close private windows before continuing.","Continue",()=>fn(arg,b));return
    }
    return fn(arg,b);
}
Object.assign(actions,{
    obsPart:v=>{obsPart=v;$("#main").scrollTop=0;render()},
    privacy,pageMenu,fullDeck:()=>fullDeck(true),editMode:()=>{moving=null;editMode=!editMode;render()},
    pageStep:v=>selectPage(wrapPage(pageIndex+Number(v)),Number(v)),
    pageGo:v=>{closeSheet();selectPage(+v)},
    addDeck:()=>pageEditor(-1),duplicatePage:()=>pageEditor(-2),rename:v=>pageEditor(+v),
    savePage:v=>{let name=read("pageName").trim();if(!name)throw Error("Give this deck a name.");if(+v<0){const tiles=+v===-2?JSON.parse(JSON.stringify(deck().tiles)):blank();pageIndex=decks.length;decks.push({name,tiles})}else decks[+v].name=name;closeSheet();moving=null;saveDecks()},
    deletePage:()=>confirmAction("Delete this deck?",deck().name,"Delete",()=>{if(decks.length>1)decks.splice(pageIndex,1);pageIndex=0;moving=null;saveDecks()},true),
    slot:v=>{
        const i=+v,a=deck().tiles[i];
        if(editMode&&moving!==null)return swapSlots(moving,i);
        if(!a||editMode){if(deckImmersive)fullDeck(false);return editSlot(i)}
        if(["app","site"].includes(a.kind))return launchOnce(a);
        return useAction(a)
    },
    changeName:()=>{deck().tiles[editingSlot].label=read("capTitle").trim();closeSheet();saveDecks()},
    moveBtn:()=>{moving={page:pageIndex,slot:editingSlot};editMode=true;closeSheet();render()},
    removeBtn:()=>putAction(null),controlPick:k=>putAction(make(k)),
    chooseControl:()=>chooseControls(Object.keys(built).filter(k=>!isMedia(k)&&!["windows","apps","coverMute"].includes(k)),"OBS controls"),
    pcControls:()=>chooseControls(["windows","play","next","previous","louder","quieter","silence","apps"],"PC controls"),
    chooseScene:()=>{programCheck();sheet("scenePick","Switch to scene",state.scenes.filter(n=>n!==blackName).map(n=>row(btn("scenePick",n,"Layers","",n))).join(''))},
    scenePick:name=>putAction({kind:"scene",name}),
    pickSource:()=>{programCheck();sheet("sourcePick",sourceTarget(),state.sources.map((a,i)=>row(btn("sourcePick",a.sourceName,"Eye","",i))).join("")||hint("No sources here."))},
    sourcePick:i=>{const a=state.sources[i];putAction({kind:"source",name:a.sourceName,sourceId:a.sceneItemId,scene:sourceTarget()})},
    pickKey:async()=>{programCheck();const list=(await call("GetHotkeyList")).hotkeys;sheet("keyPick","OBS hotkey",field("Filter","searchKeys")+'<div id="keylist">'+list.map(n=>row(btn("keyPick",friendly(n),"Keyboard","flat",n))).join("")+'</div>')},
    keyPick:name=>putAction({kind:"hotkey",name,label:friendly(name)}),
    macros:()=>sheet("macros","Multi-action",row(btn("controlPick","Mute mic & hide video","Shield","","coverMute"))+row(btn("pickPC","Hide video & launch app","Tabs"))+hint("Mute mic and switch program scene")+state.scenes.filter(n=>n!==blackName).map(n=>row(btn("macroPick",n,"Layers","",n))).join("")),
    macroPick:name=>putAction({kind:"muteScene",name,label:"Mute · "+name}),
    pickPC:appPicker,pickSite:website,place:v=>{
        if(+v===-1){decks.push({name:"Deck "+(decks.length+1),tiles:blank()});v=decks.length-1}
        const index=decks[+v].tiles.findIndex(a=>!a);
        if(index===-1)throw Error("Deck full. Choose another or edit an existing button.");
        pageIndex=+v;editingSlot=index;putAction(pendingPin);pendingPin=null;show("Deck")
    }
});
