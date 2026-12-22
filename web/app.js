'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const icon=(name,size=21)=>`<svg aria-hidden="true" data-hugeicon="${esc(name)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[name]||icons.Circle}</svg>`;
const btn=(act,label,img="",style="",arg="",off=false)=>`<button data-go="${act}" data-arg="${esc(arg)}" class="${style}" ${off?'disabled':''}>${img?icon(img):''}${esc(label)}</button>`;
const square=(act,img,label,arg="",style="")=>`<button data-go="${act}" data-arg="${esc(arg)}" class="square ${style}" aria-label="${esc(label)}" title="${esc(label)}">${icon(img)}</button>`;
const hint=s=>`<p class="hint">${esc(s)}</p>`;
const block=(title,content,actions="",name="")=>`<section class="block ${name}"><div class="blockhead"><b>${esc(title)}</b>${actions}</div><div class="blockbody">${content}</div></section>`;
const row=(...a)=>`<div class="row">${a.join('')}</div>`;
const filename=p=>p?.split(/[\\/]/).pop()||"";
const selected=(v,current)=>v===current?'selected':'';
const opts=(values,v)=>values.map(a=>{const [val,name]=Array.isArray(a)?a:[a,a];return `<option value="${esc(val)}" ${selected(val,v)}>${esc(name)}</option>`}).join('');
const stamp=n=>new Date(Math.min(86399999,Math.max(0,n||0))).toISOString().slice(11,19);
let pref={orient:"auto",theme:"black",guard:false,buzz:true,awake:true,mics:{},...JSON.parse(localStorage.getItem("prefs")||'{}')};
// Migrate the previous dark default once. Preserve light mode and all OBS preferences.
if(!pref.appearanceVersion){
    if(pref.theme==="slate")pref.theme="black";
    pref.appearanceVersion=1;
}
if(!pref.tapVersion){pref.guard=false;pref.tapVersion=2}
function persist(){
    localStorage.setItem('prefs',JSON.stringify(pref));
    document.body.dataset.theme=pref.theme;
    if(native){native.awake(pref.awake);native.orientation(pref.orient)}
}
const vibrate=(warn=false)=>{if(pref.buzz&&native)native.buzz(warn)};
let noteTimer;
function toast(msg,bad=false){
    const box=$("#notice");box.hidden=false;box.textContent=msg;
    box.classList.toggle("error",bad);
    clearTimeout(noteTimer);noteTimer=setTimeout(()=>box.hidden=true,bad?4500:2400);
}
const err=e=>{const msg=e.message||String(e);if(!$("#app").hidden)toast(msg,true);else $("#feedback").textContent=msg};
const tryRun=fn=>{try{Promise.resolve(fn()).catch(err)}catch(e){err(e)}};
const first={tab:"Deck",online:false,scenes:[],audio:[],sources:[],inputs:[],stats:{},outputs:{},program:'',preview:'',mic:'',special:{},version:{},studio:false,group:"",available:[],ping:null,transition:{},transitions:[],media:[],wasLive:false};
let state={...first},view="",panelKey=0,hadSession=false,suspended=false,refreshTimer,refreshFrames,track=false,muteJob=null,holdTimer,stampDown;
let replay=null,returnTimer,answer,inputRev=0,sourceRev=0,syncRev=0,selectedMicKey="";
const link=new Studio({state:connection,event:handleEvent,stats(sync,ms){state.stats=sync;state.ping=ms;liveLabels()}});
const call=(...args)=>link.request(...args);
const supported=name=>state.available.includes(name);
const context=()=>`${link.cfg.host}:${link.cfg.port}`;
const rememberMic=()=>{pref.mics[selectedMicKey]=state.mic;persist()};
function formBusy(busy){
    $("#connect").hidden=busy;$("#cancel").hidden=!busy;
    $("#saved").hidden=$('#forget').hidden=busy||!localStorage.getItem("last");
    for(let i of all("#login input, .network button, #scan"))i.disabled=busy;
}
function stopSession(message="",forget=false){
    resetGestures();fullDeck(false,false);endMonitor();onlyPC=false;editMode=false;privateReady=false;previousScene="";moving=null;track=false;
    $("#notice").hidden=true;$("#main").replaceChildren();drag=null;mixPart="OBS";
    const old=link.cfg;
    link.stop();link.cfg=null;hadSession=suspended=false;
    focusMode(false);
    if(old&&!old.pc){$("#host").value=old.host;$("#port").value=old.port}
    $("#pass").value="";$('#pass').type="password";
    $("#reveal").innerHTML=icon("Eye");
    $('#app').hidden=true;$('#setup').hidden=false;
    formBusy(false);$('#feedback').textContent=message;
    if(!message&&!forget&&desktop.ready)showPaired();
    if(!desktop.ready&&old?.pc)dropPC();
    if(forget)resetForm();
    closeSheet();cancelPress();clearTimeout(returnTimer);replay=null;
    state={...first};muteJob=null;sourceRev++;inputRev++;syncRev++;
    if(forget){dropPC();localStorage.removeItem("last");if(native)native.forget()}
    $("#saved").hidden=$("#forget").hidden=!localStorage.getItem("last");
}
function connect(){
    const host=$('#host').value.trim(),port=Number($('#port').value),pass=$('#pass').value;
    if(desktop.ready){
        if(!pass){$("#feedback").textContent="Enter your OBS password.";return}
        const pc=desktop.config;onlyPC=false;formBusy(true);link.start({host:pc.host,port:pc.port,pass,remember:$("#remember").checked,pc});return
    }
    if(!localIP(host)||!Number.isInteger(port)||port<1||port>65535||!pass){
        $('#feedback').textContent="Enter a private PC IPv4 address, port and OBS password.";return;
    }
    const remember=!!native&&$('#remember').checked;
    formBusy(true);link.start({host,port,pass,remember});
}
function importQR(text){
    if(text.startsWith("clutch://"))return pairQR(text);
    try{
        const m=/^obsws:\/\/([0-9.]+):(\d+)\/(.+)$/.exec(text);
        if(!m||!localIP(m[1]))throw Error();
        if(desktop.ready){$('#pass').value=decodeURIComponent(m[3]);$('#feedback').textContent="OBS password filled. Tap Connect.";return}
        resetForm();addressFields(true);
        $('#host').value=m[1];$('#port').value=m[2];$('#pass').value=decodeURIComponent(m[3]);
        network(m[1].startsWith("100.")?"vpn":networkMode);$('#feedback').textContent="OBS details filled in. Check the address.";
    }catch{$('#feedback').textContent="Check that authentication is on and scan the OBS connection QR again."}
}
window.fromDevice=(id,type,data)=>{
    if(id<0)return desktop.receive(id,type,data);
    if(type==="qr")return importQR(data);
    if(type==="notice"){$("#feedback").textContent=data;return}
    link.receive(id,type,data);
};
function connection(mode,text){
    if(mode==='online'){
        const {host,port,pass,remember}=link.cfg;
        if(!hadSession&&native){
            if(remember&&native.remember(context(),JSON.stringify({pass,pc:link.cfg.pc||null})))localStorage.setItem('last',JSON.stringify({host,port,via:networkMode}));
            else{native.forget();localStorage.removeItem('last');if(remember)toast("Could not save password on this phone.",true)}
        }
        $('#pass').value='';$('#setup').hidden=true;$("#app").hidden=false;
        hadSession=true;privateReady=false;
        if(state.tab==="Monitor"){endMonitor();$("#main").replaceChildren()}
        state={...first,tab:state.tab,online:true,outputs:{},stats:{},lastRecord:state.lastRecord,last:state.last};
        $('#lost').hidden=true;
        render();link.ping();tryRun(loadStudio);return;
    }
    if(mode==="failed"){stopSession(text);return}
    if(!hadSession){
        if(mode==='lost'){stopSession(text+". Check the server, PC address and firewall.");return}
        $("#feedback").textContent="Connecting to OBS…";return;
    }
    if(mode==='lost'||mode==='suspended'){
        resetGestures();endMonitor();privateReady=false;track=false;cancelPress();muteJob=null;syncRev++;sourceRev++;inputRev++;
        closeSheet();clearTimeout(returnTimer);replay=null;
        state.online=false;state.audio=[];state.mic="";state.outputs={};
        $("#lost").hidden=false;$("#notice").hidden=true;
        liveLabels();dock();vibrate(true);
    }
}
window.suspendDeck=()=>{
    resetGestures();endMonitor();
    if(link.active||link.enabled){
        suspended=true;link.stop();
        if(hadSession)connection("suspended");
    }
};
window.resumeDeck=()=>{
    if(suspended&&link.cfg){suspended=false;link.start(link.cfg)}
};
async function loadStudio(){
    const id=link.generation;
    const ver=await call("GetVersion");
    if(id!==link.generation)return;
    state.version=ver;state.available=ver.availableRequests||[];
    await Promise.allSettled([readScenes(),readInputs(),readOutputs(),readTransitions(),
        call("GetStudioModeEnabled").then(x=>{state.studio=x.studioModeEnabled;queue()}),
        call("GetLastReplayBufferReplay").then(x=>{state.last=x.savedReplayPath;queue()})]);
    if(id===link.generation)render();
}
async function readScenes(){
    const info=await call("GetSceneList");
    state.scenes=info.scenes.slice().sort((a,b)=>b.sceneIndex-a.sceneIndex).map(s=>s.sceneName);
    state.program=info.currentProgramSceneName;state.preview=info.currentPreviewSceneName||"";
    if(!state.scenes.includes(state.inspect))state.inspect="";
    queue();await readSources();
}
const sourceTarget=()=>state.group||state.inspect||state.program;
async function readSources(){
    const sceneName=sourceTarget();if(!sceneName)return;
    const id=++sourceRev;
    const {sceneItems}=await call(state.group?"GetGroupSceneItemList":"GetSceneItemList",{sceneName});
    if(id!==sourceRev)return;
    state.sources=sceneItems.sort((a,b)=>b.sceneItemIndex-a.sceneItemIndex);
    queue();
}
async function readInputs(){
    const id=++inputRev;
    const [list,special,collection]=await Promise.all([call("GetInputList"),call("GetSpecialInputs").catch(()=>({})),call("GetSceneCollectionList").catch(()=>({}))]);
    if(id!==inputRev)return;
    selectedMicKey=context()+"/"+(collection.currentSceneCollectionName||"");
    state.inputs=list.inputs;
    state.special=special;
    const audio=[];
    // OBS versions before inputKindCaps require a capability probe.
    for(let offset=0;offset<list.inputs.length;offset+=16){
        const items=list.inputs.slice(offset,offset+16);
        const results=await link.batch(items.flatMap(({inputName})=>["GetInputMute","GetInputVolume"].map(requestType=>({requestType,requestData:{inputName}}))));
        if(id!==inputRev)return;
        items.forEach(({inputName:name,inputKind:kind,inputUuid:uuid},i)=>{
            const m=results[2*i],v=results[2*i+1];
            if(m?.requestStatus.result&&v?.requestStatus.result){
                audio.push({name,kind,uuid,muted:m.responseData.inputMuted,db:v.responseData.inputVolumeDb,level:[0,0]});
            }
        });
    }
    if(id!==inputRev)return;
    const saved=pref.mics[selectedMicKey];
    const found=audio.find(a=>a.name===saved);
    const recommended=audio.filter(a=>/input_capture|input_audio|mic.capture/i.test(a.kind)||/mic\b|microphone/i.test(a.name));
    const chosen=found?.name||(!saved&&(special.mic1||(recommended.length===1&&recommended[0].name)));
    state.mic=audio.some(a=>a.name===chosen)?chosen:"";
    state.audio=audio.sort((a,b)=>Number(b.name===state.mic)-Number(a.name===state.mic));
    state.media=list.inputs.filter(x=>/ffmpeg_source|vlc_source|slideshow/.test(x.inputKind));
    if(!state.mic&&audio.length)toast("Choose your microphone using the bottom button.");
    dock();queue();
}
async function readTransitions(){
    const [x,y]=await Promise.all([call("GetSceneTransitionList"),call("GetCurrentSceneTransition")]);
    state.transitions=x.transitions.map(a=>a.transitionName);state.transition=y;queue();
}
const outTypes=['Record','Stream','ReplayBuffer','VirtualCam'];
async function readOutputs(force=true){
    if(!link.ready)return;
    const rev=++syncRev;
    const results=await link.batch(outTypes.map(x=>({requestType:"Get"+x+"Status"})));
    if(rev!==syncRev)return;
    let change=force;
    results.forEach((res,i)=>{
        const old=state.outputs[outTypes[i]],s=res.responseData;
        if(!res.requestStatus.result)return;
        if(old?.outputActive!==s.outputActive||old?.outputPaused!==s.outputPaused||old?.outputReconnecting!==s.outputReconnecting)change=true;
        state.outputs[outTypes[i]]={...s,at:clock()};
    });
    liveLabels();if(change){dock();queue()}
}
const running=t=>!!state.outputs[t]?.outputActive;
function liveLabels(){
    $("#signal").innerHTML=state.online?`<i class="led"></i>${state.ping==null?"OBS":state.ping+" ms"}`:`<i class="led red"></i>Offline`;
    const texts=['Stream','Record'].map(key=>{
        const s=state.outputs[key];
        if(!s?.outputActive)return '';
        const time=(s.outputDuration||0)+(s.outputPaused?0:clock()-s.at);
        return `<span class="timer ${s.outputPaused?'amber':'hot'}">${icon(key==="Stream"?"Radio":s.outputPaused?"Pause":"CircleDot",15)}${s.outputReconnecting?'Retry':s.outputPaused?'Paused':key==='Stream'?'LIVE':'REC'} <strong>${stamp(time)}</strong></span>`;
    }).join("");
    $('#running').innerHTML=texts||`<span>${state.online?'OBS Studio':'No connection'}</span>`;
    for(const s of all("[data-stat]"))s.textContent=statValue(s.dataset.stat);
    if(state.tab==="Deck")for(const node of all("[data-elapsed]"))node.textContent=elapsedText(node.dataset.elapsed);
}
function handleEvent(type,d){
    if(privateReady&&((type.startsWith("SceneItem")&&d.sceneName===blackName&&type!=="SceneItemSelected")||
        (type.startsWith("SourceFilter")&&d.sourceName===blackName)||d.oldSceneName===blackName)){
        privateReady=false;renderShield();queue();toast("Privacy scene changed. Check the OBS program.",true);
    }
    if(type==="InputVolumeMeters"){
        for(const v of d.inputs||[]){
            const a=state.audio.find(x=>x.name===v.inputName);
            if(!a)continue;
            const ch=v.inputLevelsMul||[];
            a.level=[ch[0]?.[1]||0,(ch[1]||ch[0])?.[1]||0];a.tick=clock();
        }
        if(!refreshFrames)refreshFrames=requestAnimationFrame(paintMeters);return;
    }
    if(type==="InputMuteStateChanged"||type==="InputVolumeChanged"){
        const a=state.audio.find(x=>x.name===d.inputName);
        if(a){
            if(type==="InputMuteStateChanged"){
                a.muted=d.inputMuted;
                if(muteJob?.a.name===a.name && muteJob.mute===a.muted){
                    muteJob.confirmed=true;
                    muteJob=null;
                }
                if(a.name===state.mic){dock();if(state.tab==="Deck")queue()}
                updateFaders();
            }else{a.db=d.inputVolumeDb;updateFaders()}
        }
        return;
    }
    if(type==="InputNameChanged"&&state.mic===d.oldInputName){state.mic=d.inputName;rememberMic()}
    if(/^Input(Created|Removed|NameChanged)/.test(type)){
        if(type==="InputRemoved"&&d.inputName===state.mic){state.mic="";dock()}
        later("audio",readInputs);return;
    }
    if(type==="CurrentProgramSceneChanged"){
        state.program=d.sceneName;privacyChanged(d.sceneName);
        if(replay&&d.sceneName!==replay.scene){replay=null;clearTimeout(returnTimer)}
        if(!state.inspect&&!state.group)tryRun(readSources);
        queue();return;
    }
    if(type==="CurrentPreviewSceneChanged"){state.preview=d.sceneName;queue();return}
    if(type==="StudioModeStateChanged"){state.studio=d.studioModeEnabled;later("scene",readScenes);return}
    if(type.startsWith("SceneItem")){if(type!=="SceneItemSelected")later("source",readSources);return}
    if(/^Scene(ListChanged|Created|Removed|NameChanged)/.test(type)){later("scene",readScenes);return}
    if(type.startsWith("CurrentSceneTransition")){later("fx",readTransitions);return}
    if(type==="ReplayBufferSaved"){state.last=d.savedReplayPath;toast("Saved on PC · "+filename(state.last));queue();return}
    if(type==="MediaInputPlaybackEnded"&&replay?.name===d.inputName){tryRun(returnScene);return}
    if(/^(Stream|Record|Virtualcam|VirtualCam|ReplayBuffer)StateChanged/.test(type)){
        if(type==="RecordStateChanged"&&d.outputPath&&!d.outputActive){state.lastRecord=d.outputPath;toast("Recording saved · "+filename(d.outputPath))}
        later("status",()=>readOutputs(true),55);return;
    }
    if(type==="CurrentSceneCollectionChanging"||type==="CurrentProfileChanging"){
        privateReady=false;previousScene="";sessionStorage.removeItem("clutchPrevious:"+context());closeSheet();state.audio=[];state.mic="";state.group=state.inspect="";dock();
        inputRev++;sourceRev++;state.lastRecord=state.last=null;
        later("sync",loadStudio,1250);return;
    }
    if(type==="CurrentSceneCollectionChanged"||type==="CurrentProfileChanged"){later("sync",loadStudio,350);return}
    if(type==="ExitStarted"){link.lost("OBS closed");return}
    if(type.startsWith('SourceFilter')&&view==='filters')later("filters",()=>view==='filters'&&filters(filterTarget));
}
const laterTimers={};
function later(key,fn,ms=100){
    const id=link.generation;clearTimeout(laterTimers[key]);
    laterTimers[key]=setTimeout(()=>{if(link.ready&&id===link.generation)tryRun(fn)},ms);
}
const mainMic=()=>state.audio.find(a=>a.name===state.mic);
function dock(){
    $('#app').classList.toggle('appsOnly',onlyPC);
    $("#status").disabled=$("#focus").disabled=onlyPC;
    $("#pcAudioQuick").hidden=!onlyPC;
    $("#mic").hidden=$("#choose").hidden=onlyPC;
    const mic=mainMic(),b=$("#mic"),muted=mic?.muted;
    renderShield();b.disabled=!state.online||!!muteJob;
    b.className="mic "+(muteJob?"await":!mic?"idle":muted?"off":"on");
    const title=muteJob?(muteJob.mute?"Muting…":"Unmuting…"):!mic?(state.online?"Choose mic":"Mic unknown"):muted?"Mic muted":"Mic on";
    const sub=muteJob?"Waiting for OBS":mic?`${muted?(pref.guard?'Hold to unmute':'Tap to unmute'):'Tap to mute'} · ${mic.name}`:state.online?'Select an OBS input':'Check the PC';
    b.innerHTML=icon(muted?"MicOff":"Mic",28)+`<span><b>${title}</b><small>${esc(sub)}</small></span><i id="micLevel" aria-hidden="true"></i>`;
    $("#choose").disabled=!state.online;
}
function cancelPress(){clearTimeout(holdTimer);$("#mic").classList.remove('holding')}
function pressMic(ev){
    if(!state.online||muteJob||ev.isPrimary===false||(ev.button!=null&&ev.button!==0))return;
    const a=mainMic();stampDown=clock();
    if(!a){chooseMic();return}
    if(!a.muted){tryRun(()=>setMute(a,true));return}
    if(!pref.guard){tryRun(()=>setMute(a,false));return}
    const target=$("#mic");
    if(ev.pointerId!=null)try{target.setPointerCapture(ev.pointerId)}catch{}
    target.classList.add("holding");
    holdTimer=setTimeout(()=>{
        cancelPress();
        if(a===mainMic()&&a.muted&&state.online)tryRun(()=>setMute(a,false));
    },480);
}
async function setMute(a,mute){
    if(!a||!link.ready)return;
    const crucial=a.name===state.mic;
    if(crucial&&muteJob)return;
    const job={a,mute},id=link.generation;
    // Send the absolute desired state before rendering, haptics or another read.
    const sent=call("SetInputMute",{inputName:a.name,inputMuted:mute},1850);
    if(crucial){muteJob=job;cancelPress();dock();if(state.tab==="Deck")queue()}
    try{
        await sent;
        if(id!==link.generation)return;
        if(!job.confirmed){
            const now=await call("GetInputMute",{inputName:a.name},1850);
            const match=state.audio.find(x=>x.name===a.name);
            if(match)match.muted=now.inputMuted;
            if(now.inputMuted!==mute)throw Error("OBS changed the mute state. Check the mic.");
        }
        if(crucial)vibrate(!mute);
    }catch(e){
        if(crucial&&!job.confirmed&&link.generation===id)link.lost("Mic unconfirmed");
        throw e;
    }finally{
        if(muteJob===job)muteJob=null;
        if(link.generation===id){dock();updateFaders();if(state.tab==="Deck")queue()}
    }
}
function paintMeters(){
    refreshFrames=0;
    const level=document.getElementById("micLevel"),a=mainMic();
    if(level){
        const peak=a&&!a.muted&&clock()-a.tick<380?Math.max(...(a.level||[0])):0;
        const amount=Math.min(1,Math.max(0,1+Math.log10(peak||1e-5)/3));
        level.style.transform="scaleX("+amount+")";
        if(state.tab==="Deck")for(const meter of all(".tileLevel i"))meter.style.transform="scaleX("+amount+")";
    }
    for(const b of all('[data-led]')){
        const a=state.audio[b.dataset.led],active=a&&!a.muted&&(clock()-a.tick<380);
        b.querySelectorAll("i").forEach((el,k)=>{
            const db=active&&a.level[k]>0?Math.max(-60,20*Math.log10(a.level[k])):-60;
            el.style.transform=`scaleX(${Math.min(1,-db/60)})`;
        });
    }
}
function updateFaders(){
    for(const node of all("[data-audio]")){
        const a=state.audio[node.dataset.audio];if(!a)continue;
        const input=node.querySelector("input"),b=node.querySelector("button[data-go=audioMute]");
        if(input!==track){
            input.value=Math.max(-60,a.db);
            input.style.setProperty("--ratio",((Number(input.value)+60)/60*100)+"%");
            node.querySelector("output").textContent=decibel(a.db);
        }
        node.classList.toggle("muted",a.muted);
        b.innerHTML=icon(a.muted?"VolumeX":"Volume2");
        b.setAttribute("aria-label",(a.muted?"Unmute ":"Mute ")+a.name);
    }
    paintMeters();
}
function decibel(db){return db<=-60?'−∞ dB':Number(db||0).toFixed(1)+' dB'}
function fader(a,i){
    return `<div class="channel" data-audio="${i}">
    <div class="channelhead">${icon(a.name===state.mic?'Mic':/music/i.test(a.name)?'Music':'MonitorSpeaker',16)}<b>${esc(a.name)}</b><output>${decibel(a.db)}</output>${square("channel","Ellipsis","Audio settings for "+a.name,i,'flat')}</div>
    <div class="mixline"><div class="rail"><div class="meter" data-led="${i}"><div><i></i></div><div><i></i></div></div><input type="range" aria-label="${esc(a.name)} level" min="-60" max="0" step="0.5" data-fade="${i}"></div>${square('audioMute','Volume2','Mute '+a.name,i)}</div></div>`;
}
function mixer(){
    return block("Audio mixer",state.audio.map(fader).join("")||hint("No audio inputs found. Add a microphone in OBS."),square("choose","Mic","Select primary microphone","","flat"),'mixer');
}
function sceneDeck(){
    const s=state;
    const scenes=s.scenes.map((name,i)=>{
        const live=name===s.program,preview=s.studio&&name===s.preview;
        return `<button class="scene ${live?'program':''} ${preview?'preview':''}" data-go="scene" data-arg="${esc(name)}"><span class="number">${String(i+1).padStart(2,'0')}</span><span>${esc(name)}</span>${live?'<i class="led"></i>':preview?icon("Eye",16):""}</button>`;
    }).join("");
    const sub=`<div class="programname"><span>${s.studio?"Preview":"Program"}</span><b>${esc((s.studio?s.preview:s.program)||"—")}</b>${s.studio?btn("take","Take","ArrowRight","primary"):""}</div>`;
    const back=replay?row(btn("returnScene","Return to "+replay.previous,"Undo2","primary")):"";
    return block("Scenes",back+sub+`<div class="scenes">${scenes||hint("Reading scenes…")}</div>`+row(btn("transition",s.transition.transitionName||"Transition","ArrowLeftRight","subtle"),btn("studio","Studio","Columns2",s.studio?"primary":"subtle")),square('snapshot','Camera','Check program snapshot',s.program,'flat'),'scenepanel');
}
function sources(){
    const s=state,target=sourceTarget();
    const list=s.sources.map((it,i)=>{
        const img=it.isGroup?"Folder":it.inputKind?.includes('capture')?'Monitor':it.inputKind?.includes("text")?"Text":/image|color/.test(it.inputKind)?"Image":it.inputKind==="ffmpeg_source"?"Film":"Layers";
        return row(btn(it.isGroup?'group':'source',it.sourceName,img,"flat sourceName",i),square("visibility",it.sceneItemEnabled?"Eye":"EyeOff","Toggle visibility",i,it.sceneItemEnabled?"flat":"inactive"),square("lock",it.sceneItemLocked?"Lock":"LockOpen","Toggle lock",i,"flat"),square("source","Ellipsis","Source options",i,"flat"));
    }).join('');
    const pick=s.group?row(btn("ungroup",target,"ArrowLeft","flat")):`<select id="sourceScene" aria-label="Scene for sources">${opts([["","Follow program · "+s.program],...s.scenes],s.inspect||"")}</select>`;
    return block("Sources",pick+list+(list?"":hint("There are no sources in this scene.")),square("snapshot","Camera","Check scene",target,"flat"),'sources')+block('Media controls',s.media.map(m=>row(btn("media",m.inputName,"Film","flat sourceName",m.inputName),square("restart","RotateCcw","Restart media",m.inputName))).join("")||hint("Add a Media Source in OBS to control playback."),btn("replay","Replay","Play","flat"));
}
function outputs(){
    const rec=running("Record"),stream=running("Stream"),buf=running("ReplayBuffer"),vc=running("VirtualCam");
    const paused=state.outputs.Record?.outputPaused;
    return block("Recording",row(btn("record",rec?"Stop recording":"Start recording",rec?"Square":"Circle",rec?"danger":"primary"),btn("pause",paused?"Resume":"Pause",paused?"Play":"Pause","","",!rec))+
        row(btn("split","Split file","Clapperboard","","",!rec||!supported("SplitRecordFile")),btn("chapter","Chapter","NotebookPen","","",!rec||!supported("CreateRecordChapter")))+
        (state.lastRecord?row(btn("lastRecord",replay?"Return to program":"Play last recording","Play"))+hint("Saved · "+filename(state.lastRecord)):""))+
        block("Replay buffer",row(btn("buffer",buf?"Stop buffer":"Start buffer",buf?"Square":"Play"),btn("save","Save clip","Save",buf?"primary":"","",!buf))+
        row(btn("replay",replay?"Return to program":"Play last replay","RotateCcw"))+(state.last?hint(filename(state.last)):hint("Set the clip duration in OBS Output settings.")))+
        block("Broadcast",row(btn("stream",stream?"Stop streaming":"Start streaming","Radio",stream?'danger':''),
            btn("virtual",vc?"Stop camera":"Virtual camera","Video","", "",!supported("StartVirtualCam")))+
        row(btn("caption","Send captions","Captions","","",!stream||!supported("SendStreamCaption")),btn("status","Stats","Activity")));
}
const pages=[["Deck","LayoutGrid"],["Monitor","Monitor"],["Apps","Tabs"],["Mixer","SlidersVertical"],["OBS","Layers"]];
function queue(){
    if(refreshTimer)return;
    refreshTimer=setTimeout(()=>{refreshTimer=null;if(link.ready||onlyPC)render()},36);
}
function render(){
    if(!link.ready&&!onlyPC)return;
    if(track||drag){queue();return}
    const tab=state.tab;
    $("#app").classList.toggle("deckView",tab==="Deck");
    liveLabels();dock();
    if($('nav').dataset.tab!==tab){
        $('nav').innerHTML=pages.map(([name,ic])=>btn('tab',name,ic,tab===name?'active':'',name)).join('');
        $('nav').dataset.tab=tab;
    }
    const root=$('#main'),same=tab===root.dataset.tab;
    const positions=[$('#main').scrollTop,...all('.blockbody').map(el=>el.scrollTop)];
    if(!same)endMonitor();
    root.dataset.tab=tab;
    if(tab==="Monitor"&&same&&root.querySelector(".monitorScreen")){updateMonitor();return}
    if(desktop.ready&&tab==="Apps"&&same&&root.querySelector("#appList")&&!appsDirty){paintApps();return}
    root.innerHTML=tab==="Deck"?deckHTML():tab==="Monitor"?monitorHTML():tab==="Mixer"?mixerHTML():tab==="Apps"?appsHTML():obsHTML();
    if(tab==="Monitor")startMonitor();
    if(tab==="Apps")paintApps();
    if(tab==="Deck")fillLogos();
    if(onlyPC){$("#signal").innerHTML='<i class="led"></i>PC';$("#running").textContent="Apps only"}
    [root,...all('.blockbody')].forEach((el,i)=>el.scrollTop=same?positions[i]||0:0);
    updateFaders();
}
function show(tab){
    resetGestures();if(tab!=="Deck")fullDeck(false,false);
    $("#notice").hidden=true;
    if(onlyPC&&tab==="Mixer")mixPart="Windows";
    if(["Scenes","Sources","Outputs","More"].includes(tab)){obsPart=tab;tab="OBS"}
    editMode=false;moving=null;closeSheet();state.tab=tab;render();
    if(tab==="Mixer"&&desktop.ready&&mixPart==="Windows")tryRun(()=>readAudio())
}
function focusMode(on){
    if(on)fullDeck(false,false);
    closeSheet();cancelPress();
    $("#app").classList.toggle("focused",on);
    $("#focus").innerHTML=icon(on?"Minimize":"Maximize");
}
function sheet(name,title,html){
    view=name;panelKey++;
    $('#title').textContent=title;$("#detail").innerHTML=html;
    $('#panel').hidden=false;$('#detail').scrollTop=0;
    $('#main').inert=true;
    return panelKey;
}
function closeSheet(){
    panelKey++;view="";$("#panel").hidden=true;$('#detail').innerHTML="";$('#main').inert=false;answer=null;
}
function confirmAction(title,detail,label,fn,danger=false){
    sheet("confirm",title,hint(detail)+row(btn("close","Cancel"),btn("yes",label,"",danger?"danger":"primary")));answer=fn;
}
window.handleBack=()=>{
    if(!$('#setup').hidden){if(link.active){stopSession();return true}return false}
    if(view){closeSheet();return true}
    if(drag){resetGestures();render();return true}
    if(deckImmersive){fullDeck(false);return true}
    if(editMode){editMode=false;moving=null;render();return true}
    if($("#app").classList.contains("focused")){focusMode(false);return true}
    if(state.tab!=="Deck"){show("Deck");return true}
    return false;
};
