'use strict';
// The desktop has an independent WebSocket. Failed commands are never retried.
let networkMode="usb",onlyPC=false,appsDirty=true,appSection='Apps',appSearch="",pcAudio=[],syncing=false;
const desktop={id:-10,ready:false,config:null,jobs:new Map(),seq:0,apps:[],tabs:[],icons:new Map(),loading:new Set(),hasYT:false,
    stop(){
        const prev=this.id--;this.ready=false;clearTimeout(this.again);clearTimeout(this.expire);
        if(native)native.close(prev);
        for(const x of this.jobs.values()){clearTimeout(x.t);x.no(Error("Desktop disconnected"))}
        this.jobs.clear();this.loading.clear();
    },
    start(cfg,password=""){
        this.stop();this.config=cfg;this.password=password;
        const id=this.id;this.expire=setTimeout(()=>{if(id===this.id&&!this.ready)this.receive(id,'network','Pairing timed out. Scan again.')},94000);
        native.paired(id,cfg.host,cfg.port,cfg.pin,cfg.token);
    },
    receive(id,kind,data){
        if(id!==this.id)return;
        if(kind!=="message"){
            const msg=kind==="network"||kind==="error"?data:"Desktop disconnected. Check Clutch Desktop and scan again.";
            this.stop();this.password="";
            if(!$("#app").hidden&&link.cfg?.pc&&(link.enabled||suspended)){
                appsDirty=true;queue();
                toast(msg,true);this.again=setTimeout(()=>{if(this.config)this.start(this.config)},2300);return
            }
            if(onlyPC)stopSession(msg);
            dropPC();$("#feedback").textContent=msg;formBusy(false);return;
        }
        let r;try{r=JSON.parse(data)}catch{return}
        if(r.event==="wait"){
            pairNote("Approve this phone","Match the code in Clutch Desktop and click Allow phone.",r.code);return;
        }
        if(r.event==="ready"){
            this.ready=true;clearTimeout(this.expire);appsDirty=true;this.busy=true;
            if($("#app").hidden){showPaired();if(this.password){$("#pass").value=this.password;this.password="";connect()}}
            else{queue();if(state.tab==="Monitor"&&youtubeID())youtubeFeed()}
            refreshPC(true);return;
        }
        const job=this.jobs.get(r.ID);if(!job)return;
        this.jobs.delete(r.ID);clearTimeout(job.t);
        if(r.Error)job.no(Error(r.Error));else job.ok(r.Data);
    },
    send(Op,args={},ms=6000){
        if(!this.ready||!native)return Promise.reject(Error("Pair Clutch Desktop to use PC controls."));
        const ID=String(++this.seq);
        return new Promise((ok,no)=>{
            const t=setTimeout(()=>{this.jobs.delete(ID);no(Error("PC took too long to respond."))},ms);
            this.jobs.set(ID,{t,no,ok});
            if(!native.send(this.id,JSON.stringify({Op,ID,...args}))){
                clearTimeout(t);this.jobs.delete(ID);no(Error("Desktop disconnected"));
            }
        });
    }
};
function network(mode){
    networkMode=mode;
    for(const a of all(".network button"))a.classList.toggle('sel',a.dataset.go===mode);
    $("#host").placeholder=mode==="vpn"?"100.80.12.34":mode==="usb"?"10.x.x.x":"192.168.1.20";
    let message={usb:"Connect this phone by USB and turn on tethering. In Clutch Desktop, choose the USB / Ethernet address and show the QR.",lan:"Join the same router as your PC. In Clutch Desktop, choose the Wi-Fi or Ethernet address and show the QR.",vpn:"Connect Tailscale on both devices. Select the PC’s 100.x address in Clutch Desktop. Tailscale runs separately."}[mode];
    if(!$("#credentials").hidden&&!desktop.config)message={usb:"Use the IPv4 address of the tethered PC’s Ethernet adapter. You can find it with ipconfig.",lan:"Enter the PC’s IPv4 address on this router or scan the OBS code.",vpn:"Connect Tailscale on both devices and enter the PC’s 100.x address."}[mode];
    $("#networkHint").textContent=message;
}
function pairNote(title,desc,code){
    $("#pairedPanel").hidden=false;$("#pairTitle").textContent=title;$("#pairHelp").textContent=desc;
    $("#pairCode").hidden=!code;$("#pairCode").textContent=code||"";
    for(const a of [".network","#manual","#networkHint","#credentials","#addressLine","#scan","#scanNote","#saved","#forget"])$(a).hidden=true;
    $("#feedback").textContent="";
}
function showPaired(){
    pairNote("PC paired","Scan the OBS code or enter the password from Tools → WebSocket Server Settings → Show Connect Info.");
    $("#credentials").hidden=$("#justApps").hidden=$("#scan").hidden=false;
    $("#scan").innerHTML=icon("ScanLine")+"Scan OBS code";
    $("#scan").disabled=false;
    $("#host").required=$("#port").required=false;
    $("#connect").innerHTML="Connect to OBS "+icon("ArrowRight");
    $("#pass").value="";
}
function addressFields(on){
    $("#credentials").hidden=!on;$("#addressLine").hidden=!on;
    $("#manual").innerHTML=(on?"Back to desktop pairing":"Connect to OBS directly")+icon(on?"ArrowLeft":"ChevronDown");
    $("#host").required=$("#port").required=on;
    $("#justApps").hidden=true;
    $("#scanNote").textContent=on?"OBS → Tools → WebSocket Server Settings → Show Connect Info":"You can also scan an OBS code for OBS controls only.";
    $("#scan").innerHTML=icon("ScanLine")+(on?"Scan OBS code":"Scan QR code");network(networkMode);
}
function resetForm(){
    for(const a of [".network","#manual","#networkHint","#scan","#scanNote"])$(a).hidden=false;
    $("#pairedPanel").hidden=true;$("#pass").value="";$("#feedback").textContent="";
    $("#connect").innerHTML="Connect "+icon("ArrowRight");
    addressFields(false);
}
function dropPC(){
    desktop.stop();desktop.config=null;desktop.apps=[];desktop.tabs=[];desktop.password="";desktop.icons.clear();
    desktop.hasYT=false;pcAudio=[];resetForm();
}
function pairQR(text){
    const m=/^clutch:\/\/([0-9.]+):(\d+)\/([a-f0-9]{64})$/.exec(text);
    if(!m||!localIP(m[1])||Number(m[2])!==45920){$("#feedback").textContent="Invalid desktop QR code.";return}
    if(!native?.paired){$("#feedback").textContent="Install Clutch 2.1 on your phone.";return}
    const saved=desktop.config?.pin===m[3]?desktop.config:null;dropPC();
    const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
    pairNote("Contacting your PC",m[1]);
    desktop.start(saved||{host:m[1],port:+m[2],pin:m[3],token});
}
function savedPC(){
    const last=JSON.parse(localStorage.getItem("last")||"null");if(!native||!last)return;
    const value=native.recall(last.host+":"+last.port);if(!value)return;
    let data;try{data=JSON.parse(value)}catch{}
    if(!data||typeof data.pass!=="string")data={pass:value};
    network(last.via|| (last.host.startsWith('100.')?'vpn':'usb'));
    if(data.pc){pairNote("Reconnecting to desktop",last.host);desktop.start(data.pc,data.pass)}
    else{addressFields(true);$("#host").value=last.host;$("#port").value=last.port;$("#pass").value=data.pass;connect()}
}
function enterPC(){
    if(!desktop.ready||link.active)return;
    onlyPC=true;state={...first,outputs:{},stats:{},tab:"Apps"};$("#setup").hidden=true;$("#app").hidden=false;$("#lost").hidden=true;
    render();refreshPC(true);
}
async function refreshPC(force=false){
    if(!desktop.ready||syncing)return;
    syncing=true;
    try{
        const stamp=desktop.id;
        const result=await desktop.send("list",{Value:force?1:0});
        if(stamp!==desktop.id)return;
        const changed=result.rev!==desktop.rev||JSON.stringify(result.apps)!==JSON.stringify(desktop.apps)||JSON.stringify(result.tabs)!==JSON.stringify(desktop.tabs)||desktop.busy!==result.busy;
        desktop.apps=result.apps||[];desktop.tabs=result.tabs||[];desktop.busy=result.busy;
        desktop.rev=result.rev;desktop.hasYT=!!result.youtube;desktop.warning=result.warning;
        if(changed||force){
            for(const [key,val] of desktop.icons)if(!val)desktop.icons.delete(key);
            if(!$("#app").hidden&&state.tab==="Apps")paintApps();
            if(view==="appPicker")paintPicker();
            if(!$("#app").hidden&&state.tab==="Deck"&&!editMode)queue();
        }
    }catch(e){if(force)err(e)}finally{syncing=false}
}
setInterval(()=>{if(desktop.ready&&!document.hidden&&(desktop.busy||view==="appPicker"||state.tab==="Apps"||state.tab==="Deck"))refreshPC()},2300);
function logo(id,name){
    const image=desktop.icons.get(id);
    return `<span class="appLogo" data-logo="${esc(id)}">${image?'<img alt="" src="'+image+'">':esc((name||"?").slice(0,1).toUpperCase())}</span>`;
}
function fillLogos(){
    if(!desktop.ready)return;
    // Prioritise visible tiles. Fetching icons never delays an app switch.
    for(const node of all('[data-logo]')){
        const id=node.dataset.logo,rect=node.getBoundingClientRect();
        if(!id||!rect.width||rect.top>innerHeight+80||rect.bottom<0||desktop.loading.has(id)||desktop.icons.has(id))continue;
        if(desktop.loading.size>=3)return;
        desktop.loading.add(id);const session=desktop.id;
        desktop.send("icon",{Key:id},8500).then(im=>{
            if(session!==desktop.id)return;
            const ok=im&&/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(im);
            desktop.icons.set(id,ok?im:"");
            if(ok)for(const el of all("[data-logo]"))if(el.dataset.logo===id)el.innerHTML='<img alt="" src="'+im+'">';
        }).catch(()=>{if(session===desktop.id)desktop.icons.set(id,"")}).finally(()=>{desktop.loading.delete(id);if(desktop.ready)setTimeout(fillLogos,15)});
    }
}
let logoTimer;
document.addEventListener("scroll",()=>{clearTimeout(logoTimer);logoTimer=setTimeout(fillLogos,65)},true);
function pcHelp(){
    return `<div class="emptyPC">${icon("Pair",40)}<h2>Pair your PC</h2><p>Open Clutch Desktop on Windows and scan its QR to use apps, tabs and PC audio.</p>${btn('connectPC','Pair desktop','ScanLine','primary')}</div>`;
}
const appAction=a=>({kind:'app',id:a.ID,name:a.Name,private:true});
const siteAction=(url,name)=>({kind:"site",url,name,private:true});
function foundApps(term,section="Apps"){
    const all=section==="Tabs"?desktop.tabs:desktop.apps;
    return all.filter(x=>(section!=="Open"||x.Running)&&(x.Name+" "+(x.Browser||"")).toLowerCase().includes(term.toLowerCase().trim()));
}
function appsHTML(){
    appsDirty=false;
    if(!desktop.ready)return pcHelp();
    return `<div class="appsWrap"><div class="bar"><h2>PC apps</h2>${square("syncPC","RefreshCw","Refresh apps","","flat")}${btn("website","Website","Plus","mini")}</div>
    <div class="search">${icon("Search",19)}<input id="appFind" autocomplete="off" placeholder="Search apps and tabs" value="${esc(appSearch)}"></div>
    ${seg(["Apps","Open","Tabs"],appSection,"appPart")}<div class="pcList" id="appList"></div></div>`;
}
function appRows(list,picker,tabs){
    if(!list.length)return hint(tabs?"No matching tabs. Pair the optional Clutch Tabs extension in your browser.":desktop.busy?"Reading installed apps…":"No matches. Add a portable app on the PC or refresh.");
    return list.map(a=>`<div class="appRow"><button class="appName" data-go="${picker?'pickApp':tabs?'openTab':'openApp'}" data-arg="${esc(a.ID)}">${tabs?icon('Tabs',23):logo(a.ID,a.Name)}<span>${esc(a.Name)}${tabs?'<small>'+esc(a.Browser)+'</small>':''}</span>${a.Running?'<i class="led"></i>':''}</button>${tabs||picker?'':square("addApp","Plus","Add "+a.Name+" to deck",a.ID,"flat")}</div>`).join('');
}
function paintApps(){
    const el=$("#appList");if(!el)return;
    const list=foundApps(appSearch,appSection);
    el.innerHTML=appRows(list,false,appSection==="Tabs")+(desktop.warning?hint(desktop.warning):"");
    fillLogos();
}
function paintPicker(){
    const root=$("#pickerList");if(!root)return;
    root.innerHTML=appRows(foundApps($("#pickerFind").value),true,false);fillLogos();
}
function appPicker(){
    if(!desktop.ready){sheet("pair","Windows apps",pcHelp());return}
    sheet("appPicker","Choose an app",'<div class="search">'+icon("Search",18)+'<input autocomplete="off" id="pickerFind" placeholder="Find a Windows app"></div><div id="pickerList"></div>');
    paintPicker();refreshPC(true);
}
function website(){
    sheet("website","Website shortcut",field("Website","urlField","","url",'placeholder="https://example.com" maxlength="2048"')+field("Button label","webName","","text",'placeholder="Optional" maxlength="32"')+hint('Opens in your default PC browser. Use HTTPS links without passwords or private tokens.')+row(btn('siteReady','Choose how to open','ArrowRight','primary')));
}
function programCheck(){
    if(!link.ready)throw Error("Connect to OBS first.");
}
async function pcLaunch(a){
    if(!desktop.ready)throw Error("Connect Clutch Desktop first.");
    const current=desktop.id;
    if(a.private){
        if(onlyPC)throw Error("Private launch needs OBS. Reconnect or choose Switch only.");
        await shieldOn();
        if(current!==desktop.id||!link.ready||state.program!==blackName||!privateReady)throw Error("Privacy unconfirmed. No app opened.");
    }
    const val=a.kind==="site"?await desktop.send("site",{Url:a.url}):a.kind==="tab"?await desktop.send("tab",{Tab:a.id}):await desktop.send("focus",{Key:a.id});
    if(val)toast(val+(a.private?" · video hidden":""));
}
function openChoice(a,slot=false){
    currentPick=a;
    let copy=onlyPC?"OBS is disconnected. Your PC screen could be visible.":"Hide output cuts OBS to a black scene before switching. Audio stays as mixed. Switch only may be visible on stream.";
    sheet("how",a.name,hint(copy)+(onlyPC?"":row(btn("selectMode","Hide output first","Shield","primary",slot?"pin-hide":"hide")))+row(btn("selectMode","Switch only","Tabs","",slot?"pin-show":"show")));
}
function mixerHTML(){
    const body=mixPart==="OBS"?onlyPC?hint('Connect OBS for audio inputs.'):mixer():pcMixHTML();
    return '<div class="subControls">'+seg(["OBS","Windows"],mixPart,"mixPart")+'</div><div id="mixerBody">'+body+'</div>';
}
function pcMixHTML(){
    if(!desktop.ready)return pcHelp();
    return block("PC audio",row(...['quieter','silence','louder'].map((v,i)=>btn('mediaKey',['Lower','Mute','Raise'][i],['Volume2','VolumeX','Volume2'][i],"",v)))+row(...["previous","play","next"].map((v,i)=>square("mediaKey",["SkipBack","Play","SkipForward"][i],v,v))))+
    block("App volume",pcAudio.map(a=>'<div class="channel"><div class="channelhead"><b>'+esc(a.Name)+'</b><output>'+a.Level+'%</output></div><div class="mixline"><input type="range" min="0" max="100" value="'+a.Level+'" style="--ratio:'+a.Level+'%" data-pcvol="'+esc(a.ID)+'">'+square('pcMute',a.Muted?'VolumeX':'Volume2','Mute '+a.Name,a.ID,a.Muted?'danger':'')+'</div></div>').join("")||hint("Play audio on the PC, then refresh."),square("readAudio","RefreshCw","Refresh PC audio","","flat"));
}
async function readAudio(Op="audio",Key="",Value=0){
    pcAudio=await desktop.send(Op,{Key,Value});
    if(state.tab==="Mixer"&&mixPart==="Windows"&&!track)render();
}
document.addEventListener("input",e=>{
    if(e.target.id==="appFind"){appSearch=e.target.value;paintApps()}
    if(e.target.id==="pickerFind")paintPicker();
    if(e.target.matches("[data-pcvol]")){
        e.target.style.setProperty("--ratio",e.target.value+"%");
        e.target.closest('.channel').querySelector('output').textContent=e.target.value+"%";
    }
});
document.addEventListener("pointerdown",e=>{if(e.target.matches("[data-pcvol]"))track=e.target});
document.addEventListener("change",e=>{if(e.target.matches("[data-pcvol]"))tryRun(()=>readAudio("level",e.target.dataset.pcvol,+e.target.value))});
let mixPart="OBS",currentPick;
Object.assign(actions,{
    audioQuick:()=>{mixPart="Windows";show("Mixer")},
    manual:()=>{addressFields($("#credentials").hidden);$("#feedback").textContent=""},unpair:()=>{stopSession("",true);resetForm()},
    onlyPC:enterPC,connectPC:()=>confirmAction("Pair with desktop?","Return to the connection screen. Your OBS outputs keep running.","Continue",()=>{stopSession();resetForm()}),
    appPart:v=>{appSection=v;appsDirty=true;render();refreshPC()},syncPC:()=>{desktop.icons.clear();return refreshPC(true)},
    openApp:id=>openChoice(appAction(desktop.apps.find(a=>a.ID===id))),
    openTab:id=>openChoice({kind:'tab',id,name:desktop.tabs.find(a=>a.ID===id)?.Name||"Browser tab"}),
    addApp:id=>{editingSlot=null;openChoice(appAction(desktop.apps.find(a=>a.ID===id)),true)},
    pickApp:id=>openChoice(appAction(desktop.apps.find(a=>a.ID===id)),true),
    website:()=>{editingSlot=null;website()},
    siteReady:()=>{
        const s=read("urlField").trim();let url;
        try{url=new URL(s.includes("://")?s:'https://'+s)}catch{}
        if(url?.protocol!=="https:"||url.username||url.password||url.href.length>2048)throw Error("Enter a valid HTTPS link.");
        openChoice(siteAction(url.href,read("webName").trim()||url.hostname),true);
    },
    selectMode:v=>{const a={...currentPick,private:v.endsWith("hide")};closeSheet();if(v.startsWith("pin"))putAction(a);else return pcLaunch(a)},
    mixPart:v=>{mixPart=v;render();if(v==="Windows"&&desktop.ready)return readAudio()},
    readAudio:()=>readAudio(),pcMute:key=>readAudio("mute",key,pcAudio.find(a=>a.ID===key)?.Muted?0:1),
    mediaKey:Key=>desktop.send("media",{Key})
});
