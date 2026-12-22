'use strict';
let frameSession=0,frameTimer,frameTime=0,frameCount=0,frameBusy=false,streamingPreview=true,chatTimer,ytState=null,ytGeneration=0;
const youtubeID=()=>{
    const v=localStorage.getItem("watchId")||"";return /^[A-Za-z0-9_-]{11}$/.test(v)?v:"";
};
function monitorHTML(){
    return `<div class="monitorScreen">
    <section class="monitorTop"><div class="bar"><h2>Program</h2><span id="previewState">Connecting…</span>${square("togglePreview",streamingPreview?"Pause":"Play","Pause or resume","","flat")}</div>
    <div class="monitorFrame"><img id="monitorImg" alt="Current OBS program" hidden><span id="frameInfo">Reading OBS…</span></div>
    <div class="nowPlaying"><span id="monitorName">${esc(state.program)}</span>${btn("goScenes","Scenes","Layers","mini")}</div></section>
    <section class="youtubePane"><div class="bar"><h2>${icon("Youtube",23)} YouTube</h2>${youtubeID()?btn("watchVideo","Watch","Play","mini"):""}${square("videoConfig","Link","Set YouTube link","","flat")}</div>
    <div id="ytSummary" class="info"></div><div id="chatRows"></div></section></div>`;
}
function endMonitor(){
    frameSession++;ytGeneration++;clearTimeout(chatTimer);clearTimeout(frameTimer);
    ytState=null;frameTime=0;
}
function updateMonitor(){
    const label=$("#monitorName");if(label)label.textContent=state.program||"OBS offline";
}
function startMonitor(){
    endMonitor();const id=++frameSession;frameCount=0;
    updateMonitor();nextFrame(id);youtubeFeed();
}
function markFrame(msg,clear){
    if(!$("#previewState"))return;
    $("#previewState").textContent=msg;
    if(clear){$("#monitorImg").hidden=true;$("#monitorImg").removeAttribute('src');$("#frameInfo").hidden=false;$("#frameInfo").textContent=msg}
}
async function nextFrame(id){
    if(id!==frameSession||state.tab!=="Monitor"||!$("#monitorImg"))return;
    let wait=290;
    if(onlyPC){markFrame("Connect OBS for preview",true);return}
    if(!streamingPreview){markFrame("Preview paused",true);return}
    if(!link.ready){markFrame("Offline",true);return}
    if(!state.program||document.hidden||frameBusy||muteJob||coverJob||view){
        frameTimer=setTimeout(()=>nextFrame(id),210);return
    }
    const scene=state.program,stamp=clock();
    frameBusy=true;
    try{
        const width=pref.monitorWidth||544;
        const format=state.version.supportedImageFormats?.includes("jpg")?"jpg":"png";
        const v=await call("GetSourceScreenshot",{sourceName:scene,imageWidth:width,imageFormat:format,imageCompressionQuality:61},4200);
        if(id!==frameSession||!link.ready||scene!==state.program||!streamingPreview)return;
        if(!/^data:image\/(png|jpe?g);base64,[a-zA-Z0-9+/=\n\r]+$/.test(v.imageData))throw Error("No picture");
        const node=$("#monitorImg");
        node.src=v.imageData;node.hidden=false;$("#frameInfo").hidden=true;
        frameCount++;frameTime=clock();markFrame("OBS preview",false);
        const gap=width>=768?460:width<=384?180:230;
        wait=Math.max(42,gap-(clock()-stamp));
    }catch(e){if(id===frameSession){markFrame("Preview unavailable",true);wait=1900}}
    finally{
        frameBusy=false;
        if(id===frameSession)frameTimer=setTimeout(()=>nextFrame(id),wait);
    }
}
setInterval(()=>{if(state.tab==="Monitor"&&streamingPreview&&frameTime&&clock()-frameTime>2200)markFrame("Waiting for a fresh frame",true)},600);
function parseVideo(s){
    const str=s.trim();
    if(/^[A-Za-z0-9_-]{11}$/.test(str))return str;
    try{
        const u=new URL(str.startsWith('https://')?str:'https://'+str),p=u.pathname.split("/");
        const id=u.hostname==="youtu.be"?p[1]:/^(www\.|m\.)?youtube\.com$/.test(u.hostname)?u.searchParams.get("v")||(["shorts","embed","live"].includes(p[1])?p[2]:""):"";
        return /^[A-Za-z0-9_-]{11}$/.test(id)?id:"";
    }catch{return ""}
}
function videoConfig(){
    sheet("videoConfig","Monitor settings",pick("OBS preview size","monitorWidth",[[384,"Small · lighter on OBS"],[544,"Balanced"],[800,"Large · more detail"]],pref.monitorWidth||544)+
        field("YouTube live URL or video ID","videoInput",youtubeID(),"text",'placeholder="youtube.com/live/…"')+
        hint("Watch opens the YouTube player. For public chat and subscriber counts, set a YouTube Data API key on the PC.")+
        row(btn("applyVideo","Save","Check","primary"))+(youtubeID()?row(btn("forgetVideo","Remove YouTube link","Trash","flat")):""));
}
async function youtubeFeed(){
    const id=++ytGeneration,video=youtubeID(),info=$("#ytSummary"),box=$("#chatRows");
    if(!box)return;
    clearTimeout(chatTimer);
    if(!video){
        info.textContent="Follow your public live chat here.";
        box.innerHTML=btn("videoConfig","Add stream link","Plus","subtle");return;
    }
    if(!desktop.ready){
        info.textContent="Pair Clutch Desktop for live chat. Tap Watch to open the video.";return
    }
    info.textContent="Finding your stream…";box.innerHTML="";
    const live=()=>id===ytGeneration&&state.tab==="Monitor";
    let count=0,session="",token="",nextAllowed=0,chatIds=new Set();
    async function loop(){
        if(!live())return;
        if(document.hidden||clock()<nextAllowed){chatTimer=setTimeout(loop,Math.max(850,nextAllowed-clock()));return}
        try{
            if(!count||count%12===0){
                const v=await desktop.send("video",{Video:video},12500);if(!live())return;
                const stats=v.channel||{},sub=stats.hiddenSubscriberCount?null:stats.subscriberCount;
                info.textContent=[v.snippet?.channelTitle,sub?Number(sub).toLocaleString()+" subscribers":"",v.liveStreamingDetails?.concurrentViewers?Number(v.liveStreamingDetails.concurrentViewers).toLocaleString()+" watching":""].filter(Boolean).join(" · ");
                let cid=v.liveStreamingDetails?.activeLiveChatId;
                if(!cid){box.innerHTML=hint("No active public chat for this video.")+btn("refreshChat","Check again","RefreshCw","mini");return}
                if(cid!==session){session=cid;token="";chatIds.clear();box.innerHTML=""}
            }
            const resp=await desktop.send("chat",{Session:session,Next:token},12000);if(!live())return;
            const stay=box.scrollHeight-box.clientHeight-box.scrollTop<60;
            for(const m of resp.items||[]){
                const message=m.snippet?.displayMessage;if(chatIds.has(m.id)||!message)continue;
                chatIds.add(m.id);
                const line=document.createElement("p"),author=document.createElement("b");author.textContent=(m.authorDetails?.displayName||"Viewer")+"  ";
                line.append(author,document.createTextNode(message));box.append(line);
            }
            while(box.childElementCount>120)box.firstChild.remove();
            while(chatIds.size>500)chatIds.delete(chatIds.values().next().value);
            if(stay||!count)box.scrollTop=box.scrollHeight;
            token=resp.nextPageToken||"";count++;
            if(resp.offlineAt){info.textContent+=" · Ended";return}
            nextAllowed=clock()+Math.max(5000,+resp.pollingIntervalMillis||5000);chatTimer=setTimeout(loop,nextAllowed-clock());
        }catch(e){if(live()){info.textContent=e.message;box.innerHTML=btn("refreshChat","Retry","RefreshCw","mini")}}
    }
    loop()
}
function resetMonitor(){
    closeSheet();endMonitor();$('#main').replaceChildren();render()
}
Object.assign(actions,{
    togglePreview:()=>{streamingPreview=!streamingPreview;resetMonitor()},
    goScenes:()=>show("Scenes"),watchVideo:()=>native?.youtube(youtubeID()),videoConfig,
    refreshChat:youtubeFeed,
    applyVideo:()=>{
        const value=read('videoInput').trim(),id=parseVideo(value);
        if(value&&!id)throw Error("Paste a YouTube watch or live link.");
        if(id)localStorage.setItem("watchId",id);else localStorage.removeItem("watchId");
        pref.monitorWidth=+read("monitorWidth");persist();resetMonitor()
    },
    forgetVideo:()=>{localStorage.removeItem("watchId");resetMonitor()}
});
