let socket,beat,timer;
async function sync(){
 if(socket?.readyState!==1)return;
 const tabs=(await chrome.tabs.query({windowType:"normal"})).filter(t=>!t.incognito&&!t.url?.startsWith('http://127.0.0.1:45919')&&/^https?:/.test(t.url||'')).slice(0,250).map(t=>({ID:String(t.id),Name:(t.title||"Tab").slice(0,100)}));
 if(socket?.readyState===1)socket.send(JSON.stringify({Tabs:tabs}));
}
const soon=()=>{clearTimeout(timer);timer=setTimeout(sync,450)};
async function start(){
 clearInterval(beat);socket?.close();socket=null;
 const {key,name}=await chrome.storage.session.get(["key","name"]);if(!key)return;
 let ws=socket=new WebSocket("ws://127.0.0.1:45919/tabs");
 ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({Key:key,Browser:name}))};
 ws.onmessage=async ev=>{
  if(ws!==socket)return;
  const o=JSON.parse(ev.data);
  if(o.ok){sync();beat=setInterval(sync,20000);return}
  try{
    const id=Number(o.focus),t=await chrome.tabs.get(id);
    if(t.incognito||!/^https?:/.test(t.url||"")||t.url.startsWith('http://127.0.0.1:45919'))return;
    await chrome.tabs.update(id,{active:true});await chrome.windows.update(t.windowId,{focused:true});
  }catch{soon()}
 };
 ws.onclose=()=>{if(ws===socket){clearInterval(beat);socket=null}}
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m==='update')start();reply(socket?.readyState===1?"Connected":"Disconnected")});
for(const e of [chrome.tabs.onUpdated,chrome.tabs.onRemoved,chrome.tabs.onCreated])e.addListener(soon);
chrome.alarms.create("connect",{periodInMinutes:1});
chrome.alarms.onAlarm.addListener(()=>{if(!socket)start()});
start()
