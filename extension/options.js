const line=document.querySelector("#status"),key=document.querySelector("#key");
document.querySelector("#pair").onclick=async()=>{if(!/^[a-f0-9]{64}$/.test(key.value.trim())){line.textContent="Check the key";return}const name=navigator.brave&&await navigator.brave.isBrave()?"Brave":navigator.userAgent.includes("Edg/")?"Microsoft Edge":"Google Chrome";await chrome.storage.session.set({key:key.value.trim(),name});key.value="";chrome.runtime.sendMessage("update")};
document.querySelector("#off").onclick=async()=>{await chrome.storage.session.clear();chrome.runtime.sendMessage("update")};
setInterval(()=>chrome.runtime.sendMessage("status",s=>line.textContent=s||"Disconnected"),500)
