const {strict:assert}=require("node:assert");
module.exports=async({page,run,wait,tap,go,pause,pic,resize,messages})=>{
    await go("fullDeck");await wait(()=>deckImmersive&&barChanges.at(-1)===true);
    await wait(()=>$("#pageFlash").hidden);await pic("full");
    await resize(850,369);await pic("fullWide");
    await tap(".micTile");await wait(()=>mainMic().muted&&!muteJob);await pic("fullMuted");
    await tap(".micTile");await wait(()=>!mainMic().muted&&!muteJob);
    await run(()=>handleBack());await wait(()=>!deckImmersive&&barChanges.at(-1)===false);
    await resize(393,814);
    console.log('PASS full-screen deck, mic toggle, rotation and Android Back bridge');

    const cdp=await page.context().newCDPSession(page);
    const point=async i=>{
        const r=await page.locator('.pageViewport>.keypad:not(.peek)>.cap[data-arg="'+i+'"]').boundingBox();
        return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)];
    };
    const touch=(type,[x,y]=[])=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:x===undefined?[]:[{id:1,x,y}]});
    const gesture=async(i,j,cancel=false,edge=0)=>{
        const origin=await point(i);
        await touch("touchStart",origin);
        if(edge){
            const r=await page.locator('.pageViewport').boundingBox();
            await touch("touchMove",[Math.round(edge>0?r.x+r.width-5:r.x+5),origin[1]]);
            await pause(700);
        }
        await touch("touchMove",await point(j));
        await touch(cancel?"touchCancel":"touchEnd");
        await pause(60);
    };
    const saved=()=>run(()=>JSON.parse(localStorage.decks2));
    const initial=await saved(),start=messages.length;
    await go("editMode");await pic("edit");
    await touch("touchStart",await point(1));
    const [tx,ty]=await point(5);
    await touch("touchMove",[tx-33,ty-49]);
    await pic("drag");
    await touch("touchCancel");await pause(100);
    assert.deepEqual(await saved(),initial);
    const swaps=async()=>{
        const expected=await saved();
        let reverse=false;
        for(const i of [1,2,3,4,5,6,7,8,8,7,6,5,4,3,2,1]){
            const t=expected[0].tiles;
            [t[0],t[i]]=[t[i],t[0]];
            if(reverse)await gesture(0,i);else await gesture(i,0);
            if(i===8)reverse=true;
            assert.deepEqual(await saved(),expected,"Slot "+i+" did not swap correctly");
        }
        await gesture(0,4,true);
        assert.deepEqual(await saved(),expected);
        assert(await run(()=>!drag&&!view&&!document.querySelector(".floatingKey")&&state.tab==="Deck"&&editMode));
    };
    await swaps();
    await run(()=>{
        deck().tiles=[
            {...appAction(desktop.apps[0]),label:"App"},
            {kind:"site",name:"Site",url:"https://example.com/",private:true},
            {kind:"scene",name:"Facecam"},{kind:"muteScene",name:"Gameplay"},
            {kind:"source",scene:"Gameplay",sourceId:1,name:"Source"},
            {kind:"hotkey",name:"OBSBasic.StartRecording",label:"Rec"},
            make("play"),make("mic"),make("coverMute")
        ];
        saveDecks()
    });
    await swaps();
    await run(original=>{decks=original;saveDecks()},initial);
    await go("editMode");
    console.log("PASS touch drag from all nine slots, all shortcut types, exact payload retention and cancelled drops");
    await go("pageMenu");await go("addDeck");await page.fill("#pageName","Studio");await go("savePage");
    await wait(()=>pageIndex===1&&decks.length===2);
    await go("fullDeck");
    for(const [width,height] of [[320,568],[740,360],[854,393],[393,814]]){
        await resize(width,height);
        const ok=await run(()=>{
            const buttons=[...document.querySelectorAll(".pageViewport .cap")];
            return ["header","nav","footer",".deckBar"].every(s=>document.querySelector(s).getBoundingClientRect().width===0)
                &&buttons.length===9&&buttons.every(b=>{const r=b.getBoundingClientRect();return r.width>65&&r.height>60&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1})
        });
        assert(ok,"Immersive grid does not fit "+width+"x"+height)
    }
    const slide=async(i,j,index)=>{
        await gesture(i,j);await pause(200);
        assert.deepEqual(await run(()=>[pageIndex,Number(localStorage.getItem(lastPageKey)),deckImmersive,!view]),[index,index,true,true])
    };
    await slide(2,0,0);
    await slide(0,2,1);
    await slide(2,0,0);
    await slide(1,0,1);
    await slide(0,2,0);
    await gesture(0,6);
    await wait(()=>!deckImmersive&&!mainMic().muted&&barChanges.at(-1)===false);
    console.log("PASS grid-only at four viewports, bidirectional swipes on mic, Record and empty slots, swipe down to exit");
    await go("editMode");
    await wait(()=>editMode);
    await gesture(0,4,false,1);
    assert(await run(()=>pageIndex===1&&!decks[0].tiles[0]&&deck().tiles[4].key==="mic"&&editMode));
    await gesture(4,0,false,-1);
    assert.deepEqual((await saved())[0],initial[0]);
    assert(await run(()=>pageIndex===0&&!decks[1].tiles[4]));
    await gesture(3,6,true,1);
    assert(await run(()=>pageIndex===0&&deck().tiles[3].key==="scenes"&&!decks[1].tiles[6]&&!drag));
    await go("editMode");
    await go("pageStep");await pause(200);
    await go("pageMenu");await go("deletePage");await go("yes");
    await wait(()=>decks.length===1);
    assert.deepEqual(await saved(),initial);
    await go("pageMenu");await go("duplicatePage");await go("savePage");
    await wait(()=>pageIndex===1);
    assert.deepEqual((await saved())[1].tiles,initial[0].tiles);
    await go("editMode");
    await gesture(7,2,false,-1);
    assert(await run(()=>pageIndex===0&&decks[1].tiles[7].key==="stream"&&decks[0].tiles[2].key==="windows"));
    await gesture(2,7,false,1);
    await go("editMode");await go("pageMenu");await go("deletePage");await go("yes");
    await wait(()=>decks.length===1&&pageIndex===0);
    assert.deepEqual(await saved(),initial);
    assert(!messages.slice(start).some(s=>/SetInputMute|StartRecord|StartStream|StartReplayBuffer|TriggerHotkeyByName|SetCurrentProgramScene|"Op":"focus"/.test(s)));
    console.log("PASS cross-deck moves, swaps, cancellation, duplicate and delete without firing any live action");
    const migration=await run(()=>{
        const original=localStorage.decks2;
        try{
            localStorage.removeItem("clutch.grid21");
            const legacy=Array.from({length:129},(_,i)=>({name:"Deck "+i,tiles:Array.from({length:9},(__,j)=>({...make("record"),label:String(i*9+j)}))}));
            localStorage.decks2=JSON.stringify(legacy);
            const upgraded=loadPages();
            const unchanged=JSON.stringify(upgraded.slice(0,-1))===JSON.stringify(legacy);
            localStorage.setItem("clutch.grid21","1");
            return [upgraded.length,unchanged,upgraded.at(-1).tiles[0].key,loadPages().length]
        }finally{localStorage.decks2=original;localStorage.setItem("clutch.grid21","1")}
    });
    assert.deepEqual(migration,[130,true,"mic",129]);
    await cdp.detach();
    console.log("PASS 129 full legacy pages preserved, fresh mic page only on upgrade");
};
