// Requires an isolated OBS test profile. Never run against a production setup.
const {chromium}=require("playwright"),{spawn}=require("node:child_process"),readline=require("node:readline");
const {strict:assert}=require("node:assert");
const {OBS_FIXTURE_PASSWORD,OBS_FIXTURE_PORT="14455",CHROME,LAB_CP="testout:okhttp.jar:okio.jar"}=process.env;
if(!OBS_FIXTURE_PASSWORD)throw Error("Please set the isolated fixture password.");
const step=async()=>{
 const proc=spawn(process.env.LAB_SERVER||"./lab",["-test.run","TestDesktopFixture","-test.v"],{env:{...process.env,CLUTCH_FIXTURE:"1"},stdio:["ignore","pipe","inherit"]});
 const endpoint=new Promise((resolve,reject)=>{
   const rl=readline.createInterface({input:proc.stdout});rl.on("line",v=>{if(v.startsWith("PANEL "))resolve(v.slice(6))});proc.on("exit",()=>reject(Error("Companion fixture closed")));
 });
 const browser=await chromium.launch({executablePath:CHROME,args:["--disable-dev-shm-usage","--disable-gpu"]});
 const page=await browser.newPage({viewport:{width:393,height:814},deviceScaleFactor:process.env.HD?3:1,hasTouch:true,isMobile:true});
 page.setDefaultTimeout(4500);
 let errors=[],messages=[],block=false,dropNext=false;
 const j=spawn("java",["-cp",LAB_CP,"com.clutchdeck.remote.Bridge"],{stdio:["pipe","pipe","inherit"]});
 const run=(fn,...args)=>page.evaluate(fn,...args);
 const wait=fn=>page.waitForFunction(fn,null,{timeout:5200});
 const tap=async s=>page.locator(s).first().tap();
 const go=async action=>tap('[data-go="'+action+'"]');
 const pause=n=>page.waitForTimeout(n);
 const pic=async name=>{await pause(220);await page.screenshot({path:name+".png"})};
 const resize=async(width,height)=>{await page.setViewportSize({width,height});await pause(160)};
 page.on('pageerror',e=>{errors.push(e.message);console.log('JS ERROR',e)});
 page.on('console',c=>{if(c.type()==="error")console.log('console',c.text())});
 await page.exposeFunction("writeJava",line=>{
   if(dropNext&&line.includes('"SetInputMute"')){dropNext=false;block=true;return}
   if(line.includes(" send "))messages.push(line);
   j.stdin.write(line+"\n");
 });
 readline.createInterface({input:j.stdout}).on("line",line=>{
    if(block)return;
    const [id,kind,b64]=line.split(" ");
    run(([id,k,v])=>window.fromDevice(+id,k,v),[id,kind,Buffer.from(b64,"base64").toString()]).catch(()=>{});
 });
 await page.addInitScript(()=>{
    const noop=()=>{};
    window.barChanges=[];window.Device={immersive:v=>barChanges.push(v),paired:(id,h,p,s,t)=>writeJava(id+" paired "+p+" "+s+" "+t),open:(id,ip,port)=>writeJava(id+" open "+port),close:id=>writeJava(id+" close"),send:(id,s)=>{writeJava(id+" send "+s);return true},awake:noop,buzz:noop,orientation:noop,forget:noop,remember:()=>true,recall:()=>''};
 });
 try{
    const base="https://appassets.androidplatform.net/";
    await page.route(base+"**",route=>route.fulfill({path:require('node:path').join(__dirname,"..","web",new URL(route.request().url()).pathname)}));
    await page.goto(base+"index.html");
    await run(()=>document.fonts.ready);
    const styling=await run(()=>{
        const targets=Object.keys(icons);
        const wrap=document.createElement("div");
        wrap.style.cssText="position:fixed;left:0;top:0;opacity:0;pointer-events:none";
        wrap.innerHTML=targets.map(k=>icon(k,24)).join('');
        document.body.appendChild(wrap);
        const empty=Array.from(wrap.querySelectorAll('svg')).filter(s=>{
            const bb=s.getBBox();
            return !s.children.length || bb.width<1 || bb.height<1 || !Number.isFinite(bb.width);
        }).map(s=>s.dataset.hugeicon);
        wrap.remove();
        return [targets.length,empty,Array.from(document.fonts).map(f=>[f.family,f.status]),getComputedStyle(document.body).backgroundColor,getComputedStyle(document.querySelector("#connect")).color];
    });
    assert.deepEqual(styling,[88,[],[['Plus Jakarta Sans','loaded']],'rgb(0, 0, 0)','rgb(8, 8, 8)']);
    console.log("PASS 88 nonempty SVGs, packaged Plus Jakarta Sans loaded, true black background");
    const cdp=await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");await cdp.send("CSS.enable");
    const {root}=await cdp.send("DOM.getDocument");
    for(const selector of ["h1","#scan"]){
        const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector});
        const {fonts}=await cdp.send("CSS.getPlatformFontsForNode",{nodeId});
        assert(fonts.some(f=>f.isCustomFont&&f.glyphCount>0&&/Plus Jakarta Sans/i.test(f.familyName)),JSON.stringify(fonts));
    }
    await cdp.detach();
    console.log("PASS Plus Jakarta Sans actually rendered on heading and connect button");
    await pic("pair");
    const screen=await browser.newPage({viewport:{width:1080,height:830}});
    await screen.goto(await endpoint,{waitUntil:'domcontentloaded'});
    await screen.waitForSelector("#qr[src]");
    const data=await screen.getAttribute("#qr","src");
    const payload=require('node:child_process').execFileSync("java",["-cp",LAB_CP,"ReadQR"],{input:Buffer.from(data.split(",")[1],"base64")}).toString().trim();
    assert(payload.startsWith("clutch://127.0.0.1:45920/"));
    await run(q=>importQR(q),payload);
    await wait(()=>!document.querySelector("#pairCode").hidden);
    await screen.waitForSelector("#allow",{timeout:5000});
    assert.equal(await screen.textContent("#code"),await page.textContent("#pairCode"));
    await screen.click("#allow");await wait(()=>desktop.ready&&desktop.apps.length>0);
    console.log("PASS desktop QR, encrypted pairing, user approval and app inventory");
    await tap("#justApps");await wait(()=>state.tab==="Apps");await tap("[data-go=tab][data-arg=Deck]");await go("editMode");await pic('onlyPC');await go("editMode");await tap(".deskGrid>button[data-go=disconnect]");
    await run(()=>importQR("obsws://127.0.0.1:14455/bad%2Bpass"));
    assert.equal(await page.inputValue("#pass"),'bad+pass');
    await tap("#connect");await wait(()=>!link.active);assert.match(await page.innerText('#feedback'),/password/i);
    console.log("PASS incorrect OBS login through companion, desktop stays paired");
    await page.fill("#pass",OBS_FIXTURE_PASSWORD);await tap("#connect");
    await wait(()=>state.mic&&state.scenes.length&&state.outputs.Record);
    console.log("connected",await run(()=>[state.mic,state.scenes.length,state.available.length,state.version.obsVersion]));
    await run(async()=>{if(state.studio)await call("SetStudioModeEnabled",{studioModeEnabled:false});await call("SetCurrentProgramScene",{sceneName:"Gameplay"});await call("SetInputMute",{inputName:"Mic/Aux",inputMuted:false})});
    await wait(()=>mainMic()?.muted===false&&state.program==="Gameplay");
    const tab=async tab=>{
        if(["Sources","More","Scenes","Outputs"].includes(tab)){
            await tap("[data-go=tab][data-arg=OBS]");await tap("[data-go=obsPart][data-arg="+tab+"]");
        }else await tap("[data-go=tab][data-arg="+tab+"]");
    };
    assert.equal(await run(()=>pref.guard),false);
    await pic("deck");await resize(850,369);await pic("wide");await resize(393,814);
    await tap(".micTile");await wait(()=>mainMic().muted&&!muteJob);await tap(".micTile");await wait(()=>!mainMic().muted&&!muteJob);
    await require("./deckchecks.cjs")({page,run,wait,tap,go,pause,pic,resize,messages});
    console.log("PASS one tap in both directions");
    await go('editMode');await tap('.cap[data-arg="8"]');await pic('picker');await go("pickSite");
    await page.fill('#urlField','https://example.com');await page.fill('#webName','Website');await go("siteReady");
    await tap('[data-arg=pin-hide]');await wait(()=>deck().tiles[8]?.private);
    await tap('.cap[data-arg="8"]');await go("moveBtn");await tap('.cap[data-arg="6"]');await wait(()=>deck().tiles[6]?.name==="Website");
    await go("editMode");
    assert.equal(await run(()=>JSON.parse(localStorage.decks2)[0].tiles[6].url),"https://example.com/");
    await go('pageMenu');await go("addDeck");await page.fill('#pageName','Tools');await go("savePage");
    await tap('.cap[data-arg="0"]');await go("pickPC");await go("pickApp");await tap('[data-arg=pin-hide]');await wait(()=>deck().tiles[0]?.kind==="app");
    await tap(".cap[data-arg='1']");await go("chooseControl");await tap("[data-go=controlPick][data-arg=mic]");
    await tap(".cap[data-arg='1']");await wait(()=>mainMic().muted&&!muteJob);await tap(".cap[data-arg='1']");await wait(()=>!mainMic().muted&&!muteJob);
    console.log("PASS deck, website, move, pages, app pin and assignable mic");
    await tap(".cap[data-arg='0']");await wait(()=>privateReady&&state.program===blackName&&!coverJob);
    await wait(()=>document.querySelector('#notice').textContent.includes("Requires the Windows"));
    assert.equal(await run(async()=>sceneOf(await call("GetCurrentProgramScene"))),"Clutch Black");
    await pic("black");await tap(".deskGrid>button[data-go=privacy]");await go("yes");await wait(()=>state.program==="Gameplay");
    console.log("PASS app dispatch only after OBS switched to verified blank scene, manual return");
    // Negative test. A disabled source is still a privacy risk when someone modifies the scene.
    const guardItem=await run(async()=>call("CreateSceneItem",{sceneName:blackName,sourceName:"Gameplay",sceneItemEnabled:false}));
    const sentBefore=messages.filter(x=>x.includes('"Op":"focus"')).length;
    try{
        await tap(".cap[data-arg='0']");
        await wait(()=>$("#notice").textContent.includes("contains sources"));
        assert.equal(await run(async()=>sceneOf(await call("GetCurrentProgramScene"))),"Gameplay");
        assert.equal(messages.filter(x=>x.includes('"Op":"focus"')).length,sentBefore);
        console.log("PASS refused private launch when the cover already contains a source");
    }finally{
        await run(id=>call("RemoveSceneItem",{sceneName:blackName,sceneItemId:id}),guardItem.sceneItemId);
    }
    await tap("[data-go=pageStep][data-arg='-1']");
    await tab("Monitor");await wait(()=>frameCount>=4);await pic("preview");
    await run(()=>window.suspendDeck());await wait(()=>!state.online);await run(()=>window.resumeDeck());
    await wait(()=>state.online&&state.mic&&frameCount>=3);
    console.log('PASS Monitor resumes with fresh frames');await go("videoConfig");await page.fill("#videoInput","https://www.youtube.com/live/aaaaaaaaaaa?x=1");await go("applyVideo");await wait(()=>!!document.querySelector('[data-go=watchVideo]'));await go("videoConfig");await go("forgetVideo");
    await tab("Apps");await pic("apps");await tab("Deck");
    console.log("PASS repeated OBS frames and YouTube link handling");
    await go("editMode");
    const before=await run(()=>deck().tiles.map(t=>t?.key||""));
    const point=async i=>{const b=await page.locator(".cap[data-arg='"+i+"']").boundingBox();return [b.x+b.width/2,b.y+b.height/2]};
    for(let n=0;n<2;n++){
       await page.mouse.move(...await point(1));await page.mouse.down();await page.mouse.move(...await point(2),{steps:8});await page.mouse.up();
       await pause(410);
       const now=await run(()=>deck().tiles.map(t=>t?.key||""));
       assert.equal(now[1],before[n?1:2]);
    }
    await go("editMode");console.log("PASS drag and drop reorder in editor");
    await go("settings");
    assert.equal(await page.inputValue("#appearance"),"black");
    for(const theme of ["light","slate","black"]){
        await page.selectOption("#appearance",theme);
        const colors=await run(()=>{
            const style=getComputedStyle(document.querySelector("#connect"));
            return [document.body.dataset.theme,style.backgroundColor,style.color,JSON.parse(localStorage.getItem("prefs")).theme];
        });
        assert.deepEqual(colors,theme==="black"?[theme,"rgb(250, 250, 250)","rgb(8, 8, 8)",theme]:[theme,"rgb(39, 105, 206)","rgb(255, 255, 255)",theme]);
    }
    console.log("PASS theme persistence and button contrast in all three modes");
    await pic("controller-options");
    await go("close");
    await pic("custom");await resize(833,350);await pic("wideCustom");
    for(const [w,h] of [[320,568],[360,760],[412,890],[740,360],[833,350]]){
        await resize(w,h);
        const oversize=await run(()=>["#app","header","nav",".micTile","#deckFull",".keypad"].filter(sel=>{
            const el=document.querySelector(sel),r=el.getBoundingClientRect();
            return r.left < -1 || r.right>innerWidth+1 || r.bottom>innerHeight+1 || r.width<1 || el.scrollWidth>el.clientWidth+1;
        }));
        assert.deepEqual(oversize,[],"Controls outside "+w+"x"+h+": "+oversize);
    }
    console.log("PASS header and quick controls fit five phone sizes");
    if(process.argv.includes("--looks"))return;
    if(process.env.EXPECT_TONE){
        await wait(()=>mainMic().level[0]>.001&&parseFloat(getComputedStyle($(".tileLevel i")).transform.slice(7))>0);
        console.log('PASS live input levels from virtual mic',await run(()=>mainMic().level));
    }
    const measured=await run(async()=>{
        const b=document.querySelector(".micTile");
        const a=performance.now();
        b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,isPrimary:true,pointerId:3,button:0}));
        b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,isPrimary:true,pointerId:3,button:0}));
        const sent=performance.now()-a;
        while(muteJob)await new Promise(r=>setTimeout(r,1));
        return [sent,performance.now()-a,mainMic().muted,(await call("GetInputMute",{inputName:"Mic/Aux"})).inputMuted];
    });
    assert(measured[2]&&measured[3]);console.log("PASS mute on tap release, observed",measured);
    await run(()=>pref.guard=true);await tap(".micTile");await pause(610);assert(await run(()=>mainMic().muted));
    const r=await page.locator(".micTile").boundingBox();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await pause(660);await page.mouse.up();
    await wait(()=>mainMic().muted===false);console.log("PASS guarded unmute");
    await go("settings");await go("bigMic");const big=await page.locator("#mic").boundingBox();
    assert(big.width>780&&big.height>235);await pic('focus');
    await go("focus");console.log("PASS full-screen microphone mode");await run(()=>pref.guard=false);await tab("Scenes");
    await tap('[data-go=scene][data-arg=Facecam]');await wait(()=>state.program==='Facecam');
    await tap('[data-go=scene][data-arg=Gameplay]');await wait(()=>state.program==='Gameplay');
    await go("studio");await wait(()=>state.studio);
    await tap('[data-go=scene][data-arg=Facecam]');await wait(()=>state.preview==='Facecam');
    assert.equal(await run(()=>state.program),"Gameplay");
    await go("take");await wait(()=>state.program==="Facecam");
    await pause(480);await go("studio");await wait(()=>!state.studio);await pause(420);
    await tap('[data-go=scene][data-arg=Gameplay]');await wait(()=>state.program==='Gameplay');
    console.log("PASS scenes + studio preview and take");

    await resize(360,745);await tab("Mixer");await pic("mixer");
    await run(()=>{const el=document.querySelector("[data-fade='0']");el.value=-7;el.dispatchEvent(new Event("change",{bubbles:true}))});
    await wait(()=>Math.abs(mainMic().db+7)<0.01);
    await go("channel");await wait(()=>!!document.querySelector("#mon"));await go('applyAudio');await wait(()=>!view);
    console.log("PASS mixer and advanced audio");
    await tab("Sources");await pic("source");
    const vis=await run(()=>state.sources[0].sceneItemEnabled);
    await go("visibility");await pause(320);assert.notEqual(await run(()=>state.sources[0].sceneItemEnabled),vis);
    await go("visibility");await pause(320);
    await go("snapshot");await page.waitForSelector("img.previewImage");await go("close");
    console.log("PASS source visibility and program snapshot");
    await tab("Outputs");await pic("outputs");
    if(process.env.EXPECT_TONE){
        const names=await run(()=>state.audio.slice(1).map(a=>[a.name,a.muted]));
        await run(async list=>{for(const [inputName] of list)await call("SetInputMute",{inputName,inputMuted:true})},names);
        await tap('#main [data-go=record]');await wait(()=>running("Record"));
        await page.waitForFunction(()=>state.outputs.Record.outputDuration>1000,null,{timeout:15000});
        await tab("Deck");await go("fullDeck");
        await tap(".micTile");await wait(()=>mainMic().muted&&!muteJob);
        await pause(2400);
        await tap(".micTile");await wait(()=>!mainMic().muted&&!muteJob);
        await run(()=>handleBack());await tab("Outputs");
        await pause(2200);
        await tap('#main [data-go=record]');await go('yes');await wait(()=>!running("Record"));await pause(1100);
        const file=await run(()=>state.lastRecord);
        const ff=require("node:child_process").spawnSync("ffmpeg",["-hide_banner","-i",file,"-vn","-af","silencedetect=n=-55dB:d=1.4","-f","null","-"],{encoding:"utf8"});
        const spans=ff.stderr.split("\n").filter(x=>x.includes('silence_'));
        console.log("Observed in test recording",spans);
        const interval=ff.stderr.match(/silence_duration: ([\d.]+)/);
        assert(interval && +interval[1]>2 && +interval[1]<4.3);
        assert(+ff.stderr.match(/silence_start: ([\d.]+)/)[1]>0.8);
        await run(async list=>{for(const [inputName,inputMuted] of list)await call("SetInputMute",{inputName,inputMuted})},names);
        console.log('PASS recorded audio became silent then resumed');
        await go("lastRecord");await go("yes");await wait(()=>state.program==="Clutch Replay");await pause(780);
        assert.equal((await run(()=>call("GetMediaInputStatus",{inputName:'Clutch Replay Media'}))).mediaState,'OBS_MEDIA_STATE_PLAYING');
        await go("returnScene");await wait(()=>state.program==="Gameplay");
        await pause(900);await tab('Outputs');
        console.log("PASS last full recording and manual return");
    }
    if(await run(()=>running('ReplayBuffer'))){await go('buffer');await go('yes');await wait(()=>!running('ReplayBuffer'));await pause(2000)}
    if(!await run(()=>running('Record'))){await tap('#main [data-go=record]');await wait(()=>running('Record'))}
    await page.waitForFunction(()=>state.outputs.Record.outputDuration>1000,null,{timeout:15000});
    await go("buffer");await wait(()=>running("ReplayBuffer"));
    await pause(2000);
    await go("pause");await wait(()=>state.outputs.Record.outputPaused);
    await pause(670);
    await go("pause");await wait(()=>!state.outputs.Record.outputPaused);
    await pause(8600);
    const prev=await run(()=>state.last||"");
    await tap("#main [data-go=save]");await page.waitForFunction(old=>state.last&&state.last!==old,prev);await pause(900);
    await tap("#main [data-go=record]");await go("yes");await wait(()=>!running("Record"));await pause(1100);
    console.log("PASS recording, pause, resume, save replay, stop",await run(()=>[filename(state.last),filename(state.lastRecord)]));
    const paths=await run(()=>[state.last,state.lastRecord]);
    for(const path of paths){
        const stdout=require('node:child_process').execFileSync("ffprobe",["-v","error","-show_entries","stream=codec_type","-show_entries","format=duration","-of","json",path]);
        const meta=JSON.parse(stdout);
        assert(meta.format.duration>1);
        assert(meta.streams.some(s=>s.codec_type==="video")&&meta.streams.some(s=>s.codec_type==="audio"));
        console.log("PASS audio/video file duration",meta.format.duration);
    }
    await go("replay");await go("yes");await wait(()=>state.program==="Clutch Replay");
    await pause(510);
    const media=await run(()=>call('GetMediaInputStatus',{inputName:'Clutch Replay Media'}));
    assert.equal(media.mediaState,"OBS_MEDIA_STATE_PLAYING");
    console.log('PASS real replay clip playing in OBS',media.mediaDuration);
    await page.waitForFunction(()=>state.program==="Gameplay",null,{timeout:19000});
    console.log("PASS replay playback and automatic return");
    await tab("Outputs");await go("buffer");await go("yes");await wait(()=>!running('ReplayBuffer'));
    if(process.env.LOCAL_STREAM_TEST==="1"){
        const config=await run(()=>call('GetStreamServiceSettings'));
        assert.equal(config.streamServiceType,'rtmp_custom');
        assert.equal(config.streamServiceSettings.server,'rtmp://127.0.0.1:19079/live');
        await go('stream'); await go('yes'); await wait(()=>running('Stream'));
        await pause(1400);await tab("Deck");await pic("live");await resize(854,371);await go("fullDeck");await pic("liveWide");
        await tap(".micTile");await wait(()=>mainMic().muted&&!muteJob);
        await run(()=>handleBack());await resize(360,745);await tab("Outputs");await pause(1400);
        assert((await run(()=>call("GetStreamStatus"))).outputBytes>0);
        assert(await run(()=>mainMic().muted));
        await go('stream');await go('yes');await wait(()=>!running('Stream'));
        console.log("PASS local-only RTMP stream with live mute and stop");
    }
    await tab("More");await go("requests");await go("run");await go("yes");await wait(()=>view==="result");await go("close");
    await go("keys");await wait(()=>!!document.querySelector("#keylist"));await go("pin");await go("close");await pause(290);
    console.log("PASS advanced requests and shortcut pinning");
    await tab("Deck");await pause(200);
    await run(()=>call("SetInputMute",{inputName:"Mic/Aux",inputMuted:false}));await wait(()=>!mainMic().muted);
    dropNext=true;
    await tap(".micTile");await wait(()=>!!muteJob);
    assert(!await run(()=>$(".micTile").classList.contains("isMuted")));
    await wait(()=>!state.online);await pic('lost');block=false;
    await wait(()=>state.online&&!!mainMic());
    assert(!await run(()=>mainMic().muted));
    console.log("PASS dropped mute request, unknown state, recovery without executing stale mute");
    await resize(412,841);
    await run(()=>window.suspendDeck());await wait(()=>!state.online);await run(()=>window.resumeDeck());await wait(()=>state.online&&!!mainMic());
    console.log("PASS suspend/resume");
    assert.deepEqual(errors,[]);
    await run(()=>{dropPC();stopSession();addressFields(true)});
    await run(([port,p])=>importQR("obsws://127.0.0.1:"+port+"/"+encodeURIComponent(p)),[OBS_FIXTURE_PORT,OBS_FIXTURE_PASSWORD]);
    await tap("#connect");await wait(()=>state.online&&state.mic);
    console.log("PASS direct OBS mode");
    console.log("PASS all");
 }catch(e){
    console.log("failure",e.message, e.stack);
    console.log(await run(()=>[state.tab,view,$('#notice').textContent,$('#feedback').textContent,state.program,state.preview,state.outputs,link.active,state.audio.length,!!muteJob]));
    console.log(await run(()=>[desktop.ready,desktop.apps.length,document.querySelector("#pairTitle")?.textContent,frameCount]));
    await pic('failure');process.exitCode=1;
 }finally{proc.kill();await browser.close();j.stdin.end();j.kill()}
};
step().catch(e=>{console.error(e.message);process.exit(1)});
