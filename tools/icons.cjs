// Optional icon regeneration. The prebuilt SVG paths in web/icons.js are included in the app.
const fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const pkg=process.argv[2] ? path.resolve(process.argv[2]) : "@hugeicons/core-free-icons";
const huge=require(pkg);
const map={
    Mic:"Mic02", MicOff:"MicOff02", Video:"Video01", Monitor:"Monitor",
    LayoutGrid:"DashboardSquare01", SlidersHorizontal:"SlidersHorizontal", Layers:"Layers01",
    Settings:"Settings01", Radio:"LiveStreaming02", Circle:"Circle", CircleDot:"CircleDot",
    Pause:"Pause", Play:"Play", Square:"Stop", RotateCcw:"RotateCcw", RotateCw:"RotateCw",
    Save:"Save", Clapperboard:"Clapperboard", ChevronDown:"ArrowDown01",
    ArrowRight:"ArrowRight02", ArrowLeft:"ArrowLeft02", ArrowUp:"ArrowUp02", ArrowDown:"ArrowDown02",
    ArrowLeftRight:"ArrowLeftRight", Plus:"Plus", Check:"Tick02", X:"X", Ellipsis:"MoreHorizontal",
    WifiOff:"WifiOff01", Smartphone:"SmartPhone01", ScanLine:"QrCodeScan", Unplug:"Unplug", Zap:"Zap",
    Camera:"Camera01", Maximize:"FullScreen", Minimize:"ArrowShrink02", Volume2:"VolumeHigh",
    VolumeX:"VolumeX", Music:"MusicNote01", MonitorSpeaker:"MonitorSpeaker", Text:"Text", Image:"Image01",
    Film:"Film01", Folder:"Folder01", Lock:"Lock", LockOpen:"LockOpen", Eye:"Eye", EyeOff:"EyeOff",
    RefreshCw:"RefreshCw", Activity:"Activity01", Send:"Send", SkipBack:"SkipBack", SkipForward:"SkipForward",
    Keyboard:"Keyboard", FolderCog:"FolderCog", SquarePlus:"SquarePlus", Columns2:"Layout2Column",
    CircleCheck:"CircleCheck", NotebookPen:"NotebookPen", Pin:"Pin", PinOff:"PinOff", Captions:"Captions",
    MonitorCog:"MonitorCog", RotateCwSquare:"ScreenRotation", Undo2:"Undo03", SquareActivity:"SquareActivity",
    SlidersVertical:"SlidersVertical", Shield:"Shield01",ShieldOn:"ShieldCheck",Edit:"PencilEdit02",
    Globe:"Globe",Tabs:"AppWindow",Search:"Search01",Youtube:"Youtube",App:"Layout01",List:"List",
    Usb:"UsbConnected01",Wifi:"Wifi01",VPN:"ShieldBlockchain",Pair:"ComputerCheck",Game:"GameController01",
    Link:"Link01",Chat:"Chat01",Drag:"DragDrop",Trash:"Delete02",Playlist:"PlayList",Swap:"ArrowDataTransferHorizontal",Dot:"Record"
};
const symbols={};
for(const [name,source] of Object.entries(map)){
    const nodes=huge[source+"Icon"];
    assert(nodes?.length,source);
    symbols[name]=nodes.map(([tag,props])=>{
        assert(["path","circle","rect","ellipse","line","polyline","polygon"].includes(tag));
        const attrs=[];
        for (const [k,v] of Object.entries(props)){
            if(k==="key"||k==="strokeWidth")continue;
            assert(/^(d|fill|fillRule|clipRule|stroke|strokeLinecap|strokeLinejoin|x|y|cx|cy|r|rx|ry|height|width|transform|points|x1|y1|x2|y2)$/.test(k),k);
            assert(!/[<>&"]/.test(v));
            attrs.push(k.replace(/[A-Z]/g,c=>"-"+c.toLowerCase())+'="'+v+'"');
        }
        if(!props.stroke)attrs.push('stroke="none"');
        return '<'+tag+' '+attrs.join(' ')+'/>';
    }).join("");
}
const banner='// Inline SVG from @hugeicons/core-free-icons 4.5.0. MIT, see notices/Hugeicons.txt.\n';
fs.writeFileSync(path.join(__dirname,'../web/icons.js'),banner+'const icons='+JSON.stringify(symbols,null,1)+';\n');
console.log(Object.keys(symbols).length+" Hugeicons SVGs");
