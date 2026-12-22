'use strict';
// OBS WebSocket v5. A generation belongs to one live socket only.
// Commands (including mute) are never replayed onto a new connection.
const native=window.Device;
const clock=()=>performance.now();
const localIP=ip=>{
    if(!/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(ip))return false;
    const n=ip.split('.').map(Number),[a,b]=n;
    return n.every(i=>i<256)&&(a===10||a===127||a===192&&b===168||a===172&&b>=16&&b<=31||a===100&&b>=64&&b<128);
};
async function digest(s){
    const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));
    return btoa(String.fromCharCode(...new Uint8Array(raw)));
}
class Studio {
    serial=0; generation=0; retry=0; pending=new Map(); active=false; ready=false;
    constructor(handlers){this.h=handlers}
    start(config){
        this.stop();this.cfg=config;this.enabled=true;this.retry=0;
        this.dial();
    }
    stop(){
        this.enabled=false;
        clearTimeout(this.wake);
        this.drop();
    }
    drop(){
        const old=this.generation++;
        this.active=this.ready=false;
        clearTimeout(this.ttl);
        clearInterval(this.health);
        if(native) native.close(old);
        else if(this.ws) this.ws.close();
        for(const t of this.pending.values()){
            clearTimeout(t.timer);t.no(new Error("Connection lost. Check OBS."));
        }
        this.pending.clear();
    }
    dial(){
        if(!this.enabled||this.active)return;
        const id=++this.generation;
        this.active=true;
        this.h.state("connecting",this.retry);
        this.ttl=setTimeout(()=>this.lost("Connection timed out"),5500);
        const {host,port}=this.cfg;
        if(this.cfg.pc&&native)native.paired(id,host,port,this.cfg.pc.pin,this.cfg.pc.token);
        else if(native)native.open(id,host,port);
        else {
            try {
                const ws=this.ws=new WebSocket(`ws://${host}:${port}/`);
                ws.onmessage=ev=>this.receive(id,"message",ev.data);
                ws.onclose=ev=>this.receive(id,"close",String(ev.code));
            }catch(e){this.lost("Cannot open socket",true)}
        }
    }
    lost(reason,fatal=false){
        if(!this.active)return;
        this.drop();
        if(fatal||!this.enabled){this.enabled=false;this.h.state("failed",reason);return}
        this.h.state("lost",reason);
        this.wake=setTimeout(()=>this.dial(), Math.min(5500,550*2**Math.min(this.retry++,4)));
    }
    write(op,d){
        const packet=JSON.stringify({op,d});
        try{
            if(native){if(!native.send(this.generation,packet))throw Error()}
            else this.ws.send(packet);
        }catch(e){this.lost("Check the network");return false}
        return true;
    }
    async receive(id,kind,text){
        if(this.generation!==id||!this.active)return;
        if(kind!=="message"){
            if(kind==="network"){this.lost(text);return}
            if(text==="4101"){this.lost("Desktop connected. Enable the OBS WebSocket server on the PC and check its port.",true);return}
            const bad=text==="4009";
            this.lost(bad?"Incorrect OBS password. Check Show Connect Info.":kind==="error"?text:"OBS is unreachable",bad||kind==="error");
            return;
        }
        let msg;
        try{msg=JSON.parse(text)}catch{this.lost("Invalid OBS response",true);return}
        const {op,d}=msg;
        if(op===0){
            if(!d.rpcVersion){this.lost("Requires OBS WebSocket 5",true);return}
            const identify={rpcVersion:1,eventSubscriptions:2047|65536};
            if(!d.authentication){this.lost("Enable authentication in OBS first.",true);return}
            try{
                const key=await digest(this.cfg.pass+d.authentication.salt);
                identify.authentication=await digest(key+d.authentication.challenge);
            }catch {if(id===this.generation)this.lost("Update Android System WebView for authentication.",true);return}
            if(id===this.generation)this.write(1,identify);
        }else if(op===2){
            clearTimeout(this.ttl);
            this.retry=0;this.ready=true;
            this.health=setInterval(()=>this.ping(),2100);
            this.h.state("online");
        }else if(op===5){
            if(this.ready)this.h.event(d.eventType,d.eventData||{});
        }else if(op===7||op===9){
            const t=this.pending.get(d.requestId);
            if(!t)return;
            this.pending.delete(d.requestId);clearTimeout(t.timer);
            if(op===9)return t.ok(d.results);
            if(d.requestStatus.result)t.ok(d.responseData||{});
            else t.no(new Error(d.requestStatus.comment||`${d.requestType} was refused (${d.requestStatus.code})`));
        }
    }
    async ping(){
        const id=this.generation,start=clock();
        try{
            const stats=await this.request("GetStats",{},2250);
            if(this.generation===id)this.h.stats(stats,Math.round(clock()-start));
        }catch{if(this.generation===id)this.lost("No reply from OBS")}
    }
    issue(op,body,ms){
        if(!this.ready)return Promise.reject(Error("OBS is disconnected"));
        const requestId=String(++this.serial);
        return new Promise((ok,no)=>{
            const timer=setTimeout(()=>{
                this.pending.delete(requestId);
                no(Error("No confirmation from OBS. Check the PC."));
            },ms);
            this.pending.set(requestId,{ok,no,timer});
            this.write(op,{...body,requestId});
        });
    }
    request(requestType,requestData={},ms=4400){
        return this.issue(6,{requestType,requestData},ms);
    }
    batch(requests){return this.issue(8,{requests,haltOnFailure:false,executionType:0},7000)}
}
