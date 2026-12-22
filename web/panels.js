'use strict';
const switchLine=(id,label,v)=>`<label class="checkline"><input id="${id}" type="checkbox" ${v?'checked':''}>${esc(label)}</label>`;
const field=(label,id,value="",type="text",attributes="")=>`<label>${esc(label)}<input id="${id}" type="${type}" value="${esc(value)}" ${attributes}></label>`;
const pick=(label,id,choices,value)=>`<label>${esc(label)}<select id="${id}">${opts(choices,value)}</select></label>`;
const read=id=>$('#'+id).value;
const checked=id=>$('#'+id).checked;
function number(id){
    if(!$('#'+id).value.length||!$('#'+id).checkValidity())throw Error("Check the value for "+$('#'+id).parentElement.textContent);
    return Number(read(id));
}
const loading=(view,title)=>sheet(view,title,hint("Reading from OBS…"));
const rotations=[["auto","Auto rotate"],["portrait","Portrait"],["landscape","Landscape"],["left","Reverse landscape"],["down","Reverse portrait"]];
const tools=[['studio','Studio mode','Columns2'],['transition','Transitions','ArrowLeftRight'],['snapshot','Program still','Camera'],['profiles','Profiles & collections','FolderCog'],['keys','OBS hotkeys','Keyboard'],['requests','All requests','SquareActivity'],['addScene','New scene','SquarePlus'],['status','Statistics','Activity'],['settings','Settings','Settings'],['sync','Refresh OBS','RefreshCw']];
function extra(){
    const pins=hotkeys();
    return block("Shortcuts",`<div class="tiles">${pins.map((s,i)=>btn("fire",friendly(s),"Zap","",i)).join("")}${btn("keys","Pin a hotkey","Plus","subtle")}</div>`,pins.length?btn("editPins","Edit","","flat"):"")+
    block("Studio tools",`<div class="tiles">${tools.map(([op,label,img])=>btn(op,label,img,op==="studio"&&state.studio?"primary":"")).join("")}</div>`);
}
function settings(){
    sheet("settings","Controller settings",pick("Screen orientation","rotation",rotations,pref.orient)+pick("Appearance","appearance",[["black","AMOLED black"],["slate","OBS slate"],["light","Studio light"]],pref.theme)+
        (onlyPC?"":switchLine("guard","Hold to unmute",pref.guard))+switchLine("awake","Keep screen awake",pref.awake)+switchLine("buzz","Haptic feedback",pref.buzz)+
        (onlyPC?"":row(btn("choose","Choose mic","Mic"),btn("bigMic","Big mic","Maximize")))+
        row(onlyPC?"":btn("privacy",state.program===blackName?"Check / restore video":"Hide video","Shield"),btn("disconnect","Disconnect","Unplug"))+hint("Clutch 2.1   ·   Android controller for OBS Studio"));
}
function chooseMic(){
    if(!link.ready)return;
    sheet("choose","Main microphone",hint("Every Mic key controls the same OBS input. Choose it below.")+
    state.audio.map(a=>row(btn("pinMic",a.name,a.name===state.mic?'CircleCheck':'Mic',a.name===state.mic?'selectedItem':'flat',a.name))).join("")+
    (state.audio.length?"":hint("Add Audio Input Capture on the PC and refresh."))+row(btn("sync","Refresh inputs","RefreshCw")));
}
function statValue(k){
    const s=state.stats;
    if(!s.activeFps)return "—";
    return {fps:`${s.activeFps.toFixed(1)} fps`,cpu:`${s.cpuUsage.toFixed(1)}%`,render:`${s.averageFrameRenderTime.toFixed(2)} ms`,ram:`${Math.round(s.memoryUsage)} MB`,space:`${(s.availableDiskSpace/1024).toFixed(1)} GB`,
        missed:`${s.renderSkippedFrames} / ${s.renderTotalFrames}`,skipped:`${s.outputSkippedFrames} / ${s.outputTotalFrames}`,dropped:state.outputs.Stream?.outputSkippedFrames??"—",ping:state.ping+" ms"}[k];
}
function status(){
    sheet("status","OBS statistics",`<p class="info">${esc(context())} · OBS ${esc(state.version.obsVersion)} · WebSocket ${esc(state.version.obsWebSocketVersion)}</p>`+
        Object.entries({ping:"OBS round trip",fps:"Frame rate",cpu:"CPU usage",ram:"Memory",space:"Free disk space",render:"Render time",missed:"Frames missed",skipped:"Encoding skips",dropped:"Stream skips"}).map(([k,n])=>`<div class="pair"><span>${n}</span><b data-stat="${k}">${statValue(k)}</b></div>`).join('')+
        row(btn("sync","Refresh","RefreshCw"),btn("disconnect","Disconnect","Unplug")));
}
async function transition(){
    const key=loading('transition','Scene transition');
    await readTransitions();
    if(key!==panelKey)return;
    const t=state.transition;
    sheet("transition","Scene transition",pick("Transition","fx",state.transitions,t.transitionName)+field("Duration in ms","duration",t.transitionDuration||300,"number","min=50 max=20000")+row(btn("applyFX","Apply","Check","primary"))+
        (state.studio?row(btn("take","Take preview to program","ArrowRight")):hint("In Studio mode, tapping a scene selects a preview. Take puts it on program.")));
}
async function snapshot(sourceName){
    sourceName=sourceName||state.program;
    const key=loading("snapshot",sourceName);
    const formats=state.version.supportedImageFormats||[];
    const requestData={sourceName,imageFormat:formats.includes("jpg")?"jpg":"png",imageWidth:640,imageCompressionQuality:72};
    const {imageData}=await call("GetSourceScreenshot",requestData,6500);
    if(key!==panelKey)return;
    if(!/^data:image\/(png|jpe?g);base64,[a-zA-Z0-9+/=\r\n]+$/.test(imageData))throw Error("This snapshot format is unavailable.");
    sheet("snapshot",sourceName,`<img alt="Still from OBS" class="previewImage" src="${esc(imageData)}">`+hint("Still image from OBS. Refresh to check the current frame.")+row(btn("snapshot","Refresh","RefreshCw","primary",sourceName)));
}
let filterTarget,sourceContext,audioContext,mediaTarget;
async function channel(index){
    const a=state.audio[index];if(!a)return;
    const key=loading("channel",a.name),inputName=a.name;
    const r=await link.batch(['GetInputAudioBalance','GetInputAudioSyncOffset','GetInputAudioMonitorType','GetInputAudioTracks'].map(requestType=>({requestType,requestData:{inputName}})));
    if(key!==panelKey)return;
    const [bal,sync,mon,tracks]=r.map(x=>x.requestStatus.result?x.responseData:null);
    audioContext={inputName,tracks:tracks?.inputAudioTracks};
    const monitors=[['OBS_MONITORING_TYPE_NONE','Monitor off'],['OBS_MONITORING_TYPE_MONITOR_ONLY','Monitor only · mute output'],['OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT','Monitor and output']];
    sheet("channel",a.name,row(btn("pinMic",a.name===state.mic?"Main mic":"Use as mic","Mic","",a.name),btn("filters","Filters","SlidersHorizontal","",a.name))+
        (mon?pick("Audio monitoring","mon",monitors,mon.monitorType):"")+
        (sync?field("Sync offset in ms","offset",sync.inputAudioSyncOffset,"number","min=-950 max=20000"):"")+
        (bal?field("Balance · 0 left / 0.5 centre / 1 right","balance",Number(bal.inputAudioBalance).toFixed(2),"number","min=0 max=1 step=0.01"):"")+
        (tracks?`<label>Audio tracks</label><div class="tracks">${Object.entries(tracks.inputAudioTracks).map(([n,v])=>switchLine("track"+n,n,v)).join("")}</div>`:"")+
        row(btn("applyAudio","Apply audio settings","Check","primary")));
}
async function applyAudio(){
    const {inputName,tracks}=audioContext;
    const changes=[];
    if($("#mon"))changes.push(["SetInputAudioMonitorType",{monitorType:read("mon")}]);
    if($("#offset"))changes.push(["SetInputAudioSyncOffset",{inputAudioSyncOffset:number('offset')}]);
    if($("#balance"))changes.push(["SetInputAudioBalance",{inputAudioBalance:number("balance")}]);
    if(tracks){
        const inputAudioTracks={};for(const k in tracks)inputAudioTracks[k]=checked('track'+k);
        changes.push(["SetInputAudioTracks",{inputAudioTracks}]);
    }
    for(const [type,data] of changes)await call(type,{inputName,...data});
    closeSheet();toast("Audio settings applied");
}
async function filters(sourceName){
    const id=loading('filters',sourceName+" · Filters");filterTarget=sourceName;
    const data=await call("GetSourceFilterList",{sourceName});
    if(id!==panelKey)return;
    sheet("filters",sourceName+" · Filters",data.filters.map(f=>row(btn("filter",f.filterName,f.filterEnabled?"CircleCheck":"Circle",f.filterEnabled?"selectedItem":"",JSON.stringify([f.filterName,!f.filterEnabled])))).join("")||hint("No filters. Add filters in OBS first."));
}
const ref=it=>({sceneName:sourceTarget(),sceneItemId:it.sceneItemId});
async function itemPanel(index){
    const it=state.sources[index];if(!it)return;
    const t=it.sceneItemTransform||{};sourceContext={it,id:ref(it)};
    sheet("source",it.sourceName,
        row(btn("filters","Filters","SlidersHorizontal","",it.sourceName),btn("snapshot","Still","Camera","",it.sourceName))+
        (it.sourceType==='OBS_SOURCE_TYPE_INPUT'?row(btn("pcDialog","Properties on PC","MonitorCog","",it.sourceName)):"")+
        row(btn("order","Move up","ArrowUp","",1,it.sceneItemIndex>=state.sources.length-1||it.sceneItemLocked),btn("order","Move down","ArrowDown","",-1,it.sceneItemIndex===0||it.sceneItemLocked))+
        (it.sceneItemLocked?hint("Unlock this source to edit its transform."):`<div class="two">${['positionX','positionY','scaleX','scaleY','rotation','cropTop','cropBottom','cropLeft','cropRight'].map(k=>field(k[0].toUpperCase()+k.substring(1).replace(/([A-Z])/g," $1"),"v"+k,Number((t[k]??0).toFixed(4)),"number",k.startsWith('crop')?"min=0 step=1":"step=any")).join("")}</div>`+
            row(btn("transform","Apply transform","Check","primary"))));
}
async function media(inputName){
    const key=loading("media",inputName);mediaTarget=inputName;
    const info=await call("GetMediaInputStatus",{inputName});
    if(key!==panelKey)return;
    sheet("media",inputName,hint((info.mediaState||"").replace("OBS_MEDIA_STATE_","").replace(/_/g," ")+`  ·  ${stamp(info.mediaCursor)} / ${stamp(info.mediaDuration)}`)+
        row(...[["PREVIOUS","SkipBack"],["PLAY","Play"],["PAUSE","Pause"],["STOP","Square"],["NEXT","SkipForward"]].map(([v,img])=>square("playback",img,v,v)))+
        (info.mediaDuration>0?`<label>Seek<input id="seek" type="range" min="0" max="${info.mediaDuration}" value="${info.mediaCursor||0}"></label>`:"")+
        row(btn("restart","Restart","RotateCcw","",inputName),btn("media","Refresh","RefreshCw","",inputName)));
}
const mediaAction=(inputName,act)=>call('TriggerMediaInputAction',{inputName,mediaAction:'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_'+act});
async function changeOutput(type,start){
    const {outputActive}=await call("Get"+type+"Status");
    if(outputActive===start){await readOutputs();return}
    await call((start?"Start":"Stop")+type,{},9000);
    later("status",readOutputs,260);
}
function outputAction(type){
    const start=!running(type),name={Stream:"streaming",Record:"recording",VirtualCam:"virtual camera",ReplayBuffer:"replay buffer"}[type];
    const message=type==='Stream'&&start?"OBS will send your current program to the streaming service configured on this PC.":type==='Record'?"OBS will finish the current file on your PC.":type==='ReplayBuffer'&&!start?"Save any highlight you want to keep first.":`This will ${start?'start':'stop'} ${name} in OBS.`;
    if(type==="Record"&&start || type==="ReplayBuffer"&&start)return changeOutput(type,start);
    confirmAction((start?"Start ":"Stop ")+name+"?",message,start?"Start":"Stop",()=>changeOutput(type,start),!start||type==="Stream");
}
function bufferButton(){
    if(running("ReplayBuffer"))return call("SaveReplayBuffer");
    confirmAction("Start replay buffer?","Enable Replay Buffer in OBS Output settings first. OBS decides how many seconds each clip contains.","Start",()=>changeOutput("ReplayBuffer",true));
}
async function playLast(full=false){
    if(replay)return returnScene();
    const clip=full?state.lastRecord:((await call("GetLastReplayBufferReplay").catch(()=>({}))).savedReplayPath||state.last);
    if(!clip)throw Error(full?"Finish a recording in this session first.":"Save a replay in this OBS session first.");
    const scene="Clutch Replay",name="Clutch Replay Media";
    if(state.program===scene)throw Error("Switch to your gameplay scene first.");
    confirmAction(full?"Show recording on program?":"Show replay on program?",`${filename(clip)} will play on the stream or recording with its audio. Clutch creates a dedicated replay scene and media source if needed. Keep Clutch open to switch back automatically.`,full?"Play recording":"Play replay",async()=>{
        const previous=state.program;
        const scenes=(await call("GetSceneList")).scenes;
        if(!scenes.some(s=>s.sceneName===scene))await call("CreateScene",{sceneName:scene});
        const items=(await call("GetSceneItemList",{sceneName:scene})).sceneItems;
        const inputSettings={local_file:clip,is_local_file:true,restart_on_activate:true,close_when_inactive:true,clear_on_media_end:true,looping:false};
        let source=items.find(it=>it.sourceName===name&&it.inputKind==="ffmpeg_source");
        if(items.length&&(!source||items.length>1))throw Error("Clutch Replay is already in use. Rename that scene in OBS first.");
        if(!source){
            source=await call("CreateInput",{sceneName:scene,inputName:name,inputKind:"ffmpeg_source",inputSettings,sceneItemEnabled:true});
        }else{
            await call("SetInputSettings",{inputName:name,inputSettings,overlay:true});
            if(!source.sceneItemEnabled)await call("SetSceneItemEnabled",{sceneName:scene,sceneItemId:source.sceneItemId,sceneItemEnabled:true});
        }
        const v=await call("GetVideoSettings");
        await call("SetSceneItemTransform",{sceneName:scene,sceneItemId:source.sceneItemId,sceneItemTransform:{positionX:0,positionY:0,alignment:5,boundsType:"OBS_BOUNDS_SCALE_INNER",boundsWidth:v.baseWidth,boundsHeight:v.baseHeight}});
        await call("SetCurrentProgramScene",{sceneName:scene});
        replay={scene,name,previous,full};
        show("Deck");toast("Playing on program · tap Return to leave");
        clearTimeout(returnTimer);
        const token=replay;
        returnTimer=setTimeout(()=>{if(replay===token)tryRun(returnScene)},180000);
        later("restartCheck",async()=>{
            if(replay!==token)return;
            const current=await call("GetMediaInputStatus",{inputName:name});
            if(replay!==token)return;
            if(/(ERROR|ENDED|STOPPED|NONE)$/.test(current.mediaState)){
                if(!/ENDED$/.test(current.mediaState))toast("Check the saved file on the PC. OBS could not play it.",true);
                return returnScene();
            }
            if(current.mediaDuration>0){
                clearTimeout(returnTimer);
                returnTimer=setTimeout(()=>{if(replay===token)tryRun(returnScene)},Math.max(1000,current.mediaDuration-current.mediaCursor+1500));
            }
        },850);
    },true);
}
async function returnScene(){
    const token=replay;if(!token||!link.ready)return;
    const program=await call("GetCurrentProgramScene");
    if(token!==replay)return;
    if((program.currentProgramSceneName||program.sceneName)===token.scene)await call("SetCurrentProgramScene",{sceneName:token.previous});
    clearTimeout(returnTimer);replay=null;queue();
}
async function profiles(){
    const key=loading("profiles","OBS configuration");
    const [p,c]=await Promise.all([call("GetProfileList"),call("GetSceneCollectionList")]);
    if(panelKey!==key)return;
    sheet("profiles","OBS configuration",pick("Profile","profile",p.profiles,p.currentProfileName)+row(btn("profile","Switch profile","ArrowLeftRight"))+
        pick("Scene collection","collection",c.sceneCollections,c.currentSceneCollectionName)+row(btn("collection","Switch collection","Layers"))+
        hint("Switching can change audio inputs and recording settings. Verify the main mic afterwards."));
}
const friendly=s=>s.replace(/^OBSBasic\./,'').replace(/([a-z])([A-Z])/g,"$1 $2");
const hotkeys=()=>pref.shortcuts?.[context()]||[];
function pinKey(name){
    if(!pref.shortcuts)pref.shortcuts={};
    const list=hotkeys();
    pref.shortcuts[context()]=list.includes(name)?list.filter(n=>n!==name):list.concat(name);
    persist();queue();
}
async function keys(){
    const k=loading("keys","OBS hotkeys");
    const list=await call("GetHotkeyList");
    if(k!==panelKey)return;
    sheet("keys","OBS hotkeys",hint("Pin actions to More. A hotkey runs in OBS without sending keys to Minecraft.")+field("Find a command","searchKeys")+
        `<div id="keylist">${list.hotkeys.map(n=>`<div class="row">${btn("runKey",friendly(n),"","flat sourceName",n)}${square("pin","Pin","Pin or remove shortcut",n,hotkeys().includes(n)?"selectedItem":"flat")}</div>`).join("")}</div>`);
}
function hotkey(name){
    if(!name)return;
    confirmAction("Run OBS hotkey?",name,"Run",()=>call("TriggerHotkeyByName",{hotkeyName:name}));
}
// Can invoke requests reported by this installed OBS, even those introduced after this build.
function requests(name="GetVersion"){
    const available=state.available.slice().sort(),params=fields[name]||[];
    sheet("requests","All OBS requests",hint(`${available.length} commands reported by OBS. For advanced users. Changes affect the PC directly.`)+
        pick("Request","requestType",available,name)+
        (params.length?`<p class="schema">${params.map(esc).join("<br>")}</p>`+hint("? marks optional fields."):"")+
        `<label>Request data · JSON<textarea id="data" rows="3" spellcheck="false" autocapitalize="off">{}</textarea></label>`+
        row(btn("run","Review request","ArrowRight","primary")));
}
function review(){
    const type=read('requestType');
    let data;
    try{data=JSON.parse(read("data"))}catch{throw Error("Enter a valid JSON object.")}
    if(!data||Array.isArray(data)||typeof data!=="object")throw Error("Request data must be an object.");
    confirmAction("Run on this PC?",`${type} · ${Object.keys(data).join(", ")||"no fields"}. This can change OBS immediately. Responses may contain private settings.`, "Run",async()=>{
        const result=await call(type,data,9000);
        const filtered=JSON.stringify(result,(k,v)=>/key$|password|token|secret|authorization/i.test(k)?"[hidden]":v,2);
        sheet("result",type,`<pre>${esc(filtered.slice(0,22000))}</pre>`+row(btn("requests","All requests","ArrowLeft")));
        later("sync",loadStudio,400);
    },!/^Get/.test(type));
}

const actions={
    bigMic:()=>focusMode(true),
    saved:()=>savedPC(),focus:()=>focusMode(!$("#app").classList.contains('focused')),
    scan:()=>native?.camera(),usb:()=>network("usb"),lan:()=>network('lan'),vpn:()=>network('vpn'),cancel:()=>stopSession(),forget:()=>{stopSession("Saved connection removed.",true);$("#host").value=""},
    reveal:()=>{const a=$('#pass');a.type=a.type==='text'?"password":"text";$("#reveal").innerHTML=icon(a.type==="text"?"EyeOff":"Eye")},
    disconnect:()=>stopSession(),retry:()=>{if(link.cfg)link.start(link.cfg)},tab:show,close:closeSheet,
    yes:()=>{const run=answer;closeSheet();return run?.()},
    settings,orientation:()=>sheet("orientation","Orientation",rotations.map(([mode,label])=>row(btn("orient",label,mode===pref.orient?"CircleCheck":mode==="auto"?"RotateCw":"Smartphone",mode===pref.orient?"selectedItem":"",mode))).join("")),
    orient:m=>{pref.orient=m;persist();closeSheet()},
    status,choose:chooseMic,pinMic:name=>{
        if(!state.audio.some(a=>a.name===name))throw Error("That input is no longer available.");
        state.mic=name;rememberMic();state.audio.sort((a,b)=>Number(b.name===name)-Number(a.name===name));closeSheet();render();
    },
    audioMute:index=>{
        const audio=state.audio[index];if(!audio)return;
        if(audio.name===state.mic&&audio.muted&&pref.guard){toast("Hold the large mic key to unmute.");return}
        return setMute(audio,!audio.muted);
    },
    channel,applyAudio,filters,filter:async value=>{
        const [filterName,filterEnabled]=JSON.parse(value);
        await call("SetSourceFilterEnabled",{sourceName:filterTarget,filterName,filterEnabled});return filters(filterTarget);
    },
    scene:name=>call(state.studio?"SetCurrentPreviewScene":"SetCurrentProgramScene",{sceneName:name}),
    studio:async()=>{await call("SetStudioModeEnabled",{studioModeEnabled:!state.studio});closeSheet()},
    transition,take:async()=>{await call("TriggerStudioModeTransition");closeSheet()},
    applyFX:async()=>{
        const transitionName=read("fx"),transitionDuration=number('duration');
        await call("SetCurrentSceneTransition",{transitionName});const t=await call("GetCurrentSceneTransition");
        if(!t.transitionFixed)await call("SetCurrentSceneTransitionDuration",{transitionDuration});
        closeSheet();await readTransitions();
    },
    snapshot,source:itemPanel,
    group:index=>{state.group=state.sources[index].sourceName;return readSources()},
    ungroup:()=>{state.group="";return readSources()},
    visibility:async i=>{const a=state.sources[i];await call("SetSceneItemEnabled",{...ref(a),sceneItemEnabled:!a.sceneItemEnabled});return readSources()},
    lock:async i=>{const a=state.sources[i];await call("SetSceneItemLocked",{...ref(a),sceneItemLocked:!a.sceneItemLocked});return readSources()},
    pcDialog:inputName=>call("OpenInputPropertiesDialog",{inputName}),
    order:async diff=>{const {it,id}=sourceContext;await call("SetSceneItemIndex",{...id,sceneItemIndex:it.sceneItemIndex+Number(diff)});closeSheet();return readSources()},
    transform:async()=>{
        const sceneItemTransform={};
        for(const el of all('#detail .two input'))sceneItemTransform[el.id.slice(1)]=number(el.id);
        await call("SetSceneItemTransform",{...sourceContext.id,sceneItemTransform});closeSheet();return readSources();
    },
    media,playback:async value=>{await mediaAction(mediaTarget,value);later("media",()=>view==="media"&&media(mediaTarget),150)},
    restart:async inputName=>{await mediaAction(inputName,"RESTART");toast('Restarted '+inputName)},
    record:()=>outputAction("Record"),buffer:()=>outputAction("ReplayBuffer"),stream:()=>outputAction("Stream"),virtual:()=>outputAction("VirtualCam"),
    pause:async()=>{await call(state.outputs.Record?.outputPaused?"ResumeRecord":"PauseRecord");later("status",readOutputs)},
    split:()=>confirmAction("Split recording?","OBS will continue recording in a new file.","Split",()=>call("SplitRecordFile")),
    chapter:()=>sheet("chapter","Recording chapter",field("Chapter name","chapterName")+row(btn("addChapter","Add chapter","Plus","primary"))+hint("Requires a compatible recording format in OBS.")),
    addChapter:async()=>{await call("CreateRecordChapter",read("chapterName")?{chapterName:read("chapterName")}:{});closeSheet();toast("Chapter created")},
    caption:()=>sheet("caption","Send live caption",field("Caption text","captionText")+row(btn("sendCaption","Send","Send","primary"))),
    sendCaption:async()=>{const captionText=read("captionText").trim();if(captionText){await call("SendStreamCaption",{captionText});closeSheet()}},
    save:bufferButton,replay:()=>playLast(false),lastRecord:()=>playLast(true),returnScene,profiles,keys,pin:(name,b)=>{pinKey(name);b.classList.toggle("selectedItem",hotkeys().includes(name))},
    fire:i=>hotkey(hotkeys()[i]),runKey:hotkey,
    editPins:()=>sheet("editPins","Remove shortcuts",hotkeys().map(n=>row(btn("unpin",friendly(n),"PinOff","",n))).join("")),
    unpin:name=>{pinKey(name);closeSheet()},
    requests:()=>requests(),run:review,
    profile:()=>{const profileName=read("profile");confirmAction("Switch profile?",profileName,"Switch",()=>call("SetCurrentProfile",{profileName}))},
    collection:()=>{const sceneCollectionName=read("collection");confirmAction("Switch scene collection?",sceneCollectionName,"Switch",()=>call("SetCurrentSceneCollection",{sceneCollectionName}))},
    addScene:()=>sheet("new","New scene",field("Scene name","newscene")+row(btn("create","Create scene","Plus","primary"))),
    create:async()=>{const sceneName=read('newscene').trim();if(sceneName){await call("CreateScene",{sceneName});closeSheet();return readScenes()}},
    sync:async()=>{closeSheet();await loadStudio();toast("Refreshed from OBS")}
};
document.addEventListener("click",e=>{
    if(e.target===document.getElementById('panel')){closeSheet();return}
    const b=e.target.closest('button[data-go]');if(!b||b.disabled)return;
    const name=b.dataset.go,fn=actions[name];
    if(fn)tryRun(()=>runControl(name,fn,b));
});
let volumeSent=0,volumeTimer;
function volume(f,force){
    const a=state.audio[f.dataset.fade];if(!a)return;
    const val=Number(f.value),db=val<=-60?-100:val;
    f.style.setProperty('--ratio',(val+60)/60*100+"%");
    f.closest('.channel').querySelector("output").textContent=decibel(db);
    clearTimeout(volumeTimer);
    const gen=link.generation;
    const send=()=>{
        if(link.ready&&link.generation===gen){
            volumeSent=clock();
            tryRun(()=>call("SetInputVolume",{inputName:a.name,inputVolumeDb:db}));
        }
    };
    if(force||clock()-volumeSent>=40)send();
    else volumeTimer=setTimeout(send,40);
}
document.addEventListener("input",e=>{
    const f=e.target;
    if(f.matches("[data-fade]"))volume(f,false);
    if(f.id==="searchKeys")for(const r of all("#keylist .row"))r.hidden=!r.textContent.toLowerCase().includes(f.value.toLowerCase());
});
document.addEventListener("change",e=>{
    const f=e.target;
    if(f.matches("[data-fade]"))volume(f,true);
    if(f.id==="sourceScene"){state.inspect=f.value;state.group="";tryRun(readSources)}
    if(f.id==="requestType")requests(f.value);
    if(f.id==="seek")tryRun(()=>call("SetMediaInputCursor",{inputName:mediaTarget,mediaCursor:+f.value}));
    if(['rotation','appearance','guard','buzz','awake'].includes(f.id)){
        if(f.id==="rotation")pref.orient=f.value;
        else if(f.id==="appearance")pref.theme=f.value;
        else pref[f.id]=f.checked;
        persist();
    }
});
document.addEventListener("pointerdown",e=>{if(e.target.matches("[data-fade]"))track=e.target});
for(const ev of ["pointerup","pointercancel","lostpointercapture"])document.addEventListener(ev,()=>{track=false;cancelPress()});
const mainButton=$("#mic");
mainButton.addEventListener("pointerdown",pressMic);
mainButton.addEventListener("pointermove",e=>{
    if(!mainButton.classList.contains('holding'))return;
    const r=mainButton.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancelPress();
});
mainButton.addEventListener('click',e=>{
    if(e.detail===0&&(!stampDown||clock()-stampDown>900)){
        const a=mainMic();
        if(a?.muted&&pref.guard)confirmAction("Unmute microphone?",a.name,"Unmute",()=>setMute(a,false));
        else pressMic(e);
    }
});
window.addEventListener('blur',()=>{track=false;cancelPress()});
document.addEventListener('contextmenu',e=>{if(!e.target.closest("input, textarea, pre"))e.preventDefault()});
$("#login").onsubmit=e=>{e.preventDefault();connect()};
for(const el of all("[data-icon]"))el.innerHTML=icon(el.dataset.icon);
setInterval(()=>{
    if(!link.ready)return;
    liveLabels();paintMeters();
},900);
setInterval(()=>{if(link.ready&&state.available.length)tryRun(()=>readOutputs(false))},3200);
if(!native){$("#scan").hidden=$('#scanNote').hidden=$("#rememberLine").hidden=true}
