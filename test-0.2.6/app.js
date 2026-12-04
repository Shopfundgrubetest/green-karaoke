

(()=>{
"use strict";

const $=id=>document.getElementById(id);
const val=id=>$(id)?.value?.trim()||"";
const say=(id,s)=>{if($(id))$(id).textContent=s};
const on=(id,fn)=>$(id)?.addEventListener("click",fn);
const go=url=>location.href=url;

let yt=null,ytReady=false,videoId=null;
let camera=null,recorder=null,chunks=[],recordUrl=null,mediaUrl=null;
let lyrics=[],plainLines=[],overlay=null,timer=null,last=-1;
let karaokeActive=false;

const song=()=>val("songSearch");
const language=()=>val("songLanguage");
const q=extra=>[song(),language()==="all"?"":language(),extra].filter(Boolean).join(" ");

on("searchSong",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("canzone"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchKaraoke",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("karaoke instrumental"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchInstrumental",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("instrumental backing track"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchOther",()=>song()?go("https://www.google.com/search?q="+encodeURIComponent(q("karaoke instrumental"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchLyrics",()=>{
 let s=val("lyricsSearch")||song();
 s?go("https://www.google.com/search?q="+encodeURIComponent(s+" Liedtext lyrics")):say("linkStatus","Bitte Titel und Interpret eingeben.");
});

function getId(raw){
 try{
  let u=new URL(raw);
  if(u.hostname==="youtu.be")return u.pathname.split("/").filter(Boolean)[0]||null;
  if(u.hostname.includes("youtube.com")){
   if(u.pathname==="/watch")return u.searchParams.get("v");
   let m=u.pathname.match(/^\/(embed|shorts|live)\/([^/?]+)/);
   return m?m[2]:null;
  }
 }catch(e){}
 return null;
}

function makeYT(id){
 videoId=id;ytReady=false;yt=null;
 let host=$("youtubePlayer");
 host.replaceChildren();
 let f=document.createElement("div");
 f.id="youtubeFrame";
 host.append(f);
 say("karaokeStatus","YouTube-Player lädt …");
 if(window.YT?.Player){createYT();return;}
 if(!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){
  let s=document.createElement("script");
  s.src="https://www.youtube.com/iframe_api";
  document.head.append(s);
 }
}

function createYT(){
 if(!videoId||!window.YT?.Player)return;
 yt=new YT.Player("youtubeFrame",{
  videoId,
  playerVars:{playsinline:1,rel:0},
  events:{
   onReady:()=>{
    ytReady=true;
    say("karaokeStatus","YouTube bereit. Kamera und Liedtext vorbereiten.");
    renderLyrics();
   },
   onStateChange:renderLyrics
  }
 });
}
window.onYouTubeIframeAPIReady=()=>{if(videoId)createYT();};

on("recognizeLink",()=>{
 let raw=val("musicLink");
 if(!raw)return say("linkStatus","Bitte Musiklink einfügen.");
 try{
  let u=new URL(raw);
  if(!["http:","https:"].includes(u.protocol))throw Error();
  let id=getId(raw);
  $("openMusicLink").hidden=false;
  $("openMusicLink").onclick=()=>go(u.href);
  if(id){
   say("linkStatus","YouTube-Link erkannt.");
   makeYT(id);
  }else say("linkStatus","Link erkannt. Wiedergabe nicht garantiert.");
 }catch(e){say("linkStatus","Ungültiger Link.");}
});

function parse(raw){
 let a=[];
 raw.split(/\r?\n/).forEach(line=>{
  let tags=[...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?\]/g)];
  let txt=line.replace(/\[\d{1,2}:\d{2}(?:[.,]\d{1,3})?\]/g,"").trim();
  tags.forEach(t=>{
   let fraction=(t[3]||"").padEnd(3,"0").slice(0,3);
   a.push({
    time:Number(t[1])*60+Number(t[2])+Number("0."+fraction),
    text:txt
   });
  });
 });
 return a.sort((x,y)=>x.time-y.time);
}

function currentTime(){
 if(ytReady&&yt?.getCurrentTime){
  try{return yt.getCurrentTime()||0;}catch(e){}
 }
 let a=$("audioPlayer"),v=$("videoPlayer");
 if(a&&!a.hidden&&a.src)return a.currentTime||0;
 if(v&&!v.hidden&&v.src)return v.currentTime||0;
 return 0;
}

function activeIndex(){
 let t=currentTime(),i=-1;
 for(let n=0;n<lyrics.length;n++){
  if(lyrics[n].time<=t)i=n;
  else break;
 }
 return i;
}

function overlaySetup(){
 let v=$("cameraPreview");
 if(!v)return null;

 let w=v.parentElement;
 if(!w.classList.contains("camera-wrap")){
  w=document.createElement("div");
  w.className="camera-wrap";
  w.style.cssText=[
   "position:relative",
   "width:100%",
   "overflow:hidden",
   "border-radius:14px",
   "background:#000",
   "isolation:isolate"
  ].join(";");

  v.parentNode.insertBefore(w,v);
  w.append(v);
  v.style.cssText=[
   "display:block",
   "width:100%",
   "max-width:100%",
   "max-height:480px",
   "object-fit:cover",
   "background:#000"
  ].join(";");
 }

 if(!overlay){
  overlay=document.createElement("div");
  overlay.id="karaokeTextOverlay";
  overlay.style.cssText=[
   "position:absolute",
   "left:3%",
   "right:3%",
   "bottom:12px",
   "z-index:20",
   "display:none",
   "max-height:42%",
   "overflow-y:auto",
   "white-space:pre-line",
   "overflow-wrap:anywhere",
   "text-align:center",
   "color:#fff",
   "font-family:-apple-system,BlinkMacSystemFont,sans-serif",
   "font-size:clamp(20px,5.5vw,30px)",
   "font-weight:800",
   "line-height:1.4",
   "text-shadow:0 2px 5px #000",
   "background:rgba(0,0,0,.78)",
   "border:1px solid rgba(255,255,255,.25)",
   "border-radius:12px",
   "padding:12px",
   "pointer-events:none"
  ].join(";");
  w.append(overlay);
 }
 return overlay;
}

function showOverlay(){
 let el=overlaySetup();
 if(!el)return;
 el.style.display="block";
 renderLyrics();
}

function hideOverlay(){
 if(overlay)overlay.style.display="none";
}

function renderLyrics(){
 let box=$("lyricsDisplay");
 let el=overlay;

 if(lyrics.length){
  let i=activeIndex();

  if(box){
   box.querySelectorAll("[data-index]").forEach(node=>{
    let yes=Number(node.dataset.index)===i;
    node.classList.toggle("active",yes);
    node.style.color=yes?"#20b875":"";
    node.style.fontWeight=yes?"800":"";
   });

   if(i!==last&&i>=0){
    box.querySelector('[data-index="'+i+'"]')?.scrollIntoView({block:"nearest"});
   }
  }

  last=i;

  if(el&&karaokeActive){
   let current=i>=0?lyrics[i].text:lyrics[0]?.text;
   let next=i>=0?lyrics[i+1]?.text:lyrics[1]?.text;
   el.textContent=[current,next].filter(Boolean).join("\n");
  }
  return;
 }

 if(el&&karaokeActive&&plainLines.length){
  el.textContent=plainLines.join("\n");
 }
}

function showLyrics(){
 let raw=val("lyricsText");
 let box=$("lyricsDisplay");
 lyrics=parse(raw);
 plainLines=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 last=-1;

 box.replaceChildren();

 if(!raw){
  box.textContent="Bitte Liedtext eingeben.";
  hideOverlay();
  return;
 }

 if(!lyrics.length){
  plainLines.forEach(s=>{
   let d=document.createElement("div");
   d.textContent=s;
   box.append(d);
  });
  say("karaokeStatus","TXT geladen. Text wird angezeigt, aber nicht automatisch synchronisiert. Für Synchronisierung bitte LRC verwenden.");
 }else{
  lyrics.forEach((l,i)=>{
   let d=document.createElement("div");
   d.dataset.index=i;
   d.textContent=l.text||"…";
   box.append(d);
  });
  say("karaokeStatus","LRC geladen. Synchronisierung über Zeitstempel aktiviert.");
 }

 overlaySetup();

 if(karaokeActive)showOverlay();
 else renderLyrics();
}

on("showLyrics",showLyrics);
on("chooseLyrics",()=>$("lyricsInput").click());

$("lyricsInput")?.addEventListener("change",async e=>{
 let f=e.target.files?.[0];
 if(f){
  $("lyricsName").textContent=f.name;
  $("lyricsText").value=await f.text();
  showLyrics();
 }
});

timer=setInterval(renderLyrics,150);

function clearMedia(){
 if(mediaUrl)URL.revokeObjectURL(mediaUrl);
 mediaUrl=null;
 ["audioPlayer","videoPlayer"].forEach(id=>{
  let e=$(id);
  e.pause();
  e.removeAttribute("src");
  e.hidden=true;
 });
 $("audioInput").value="";
 $("videoInput").value="";
 $("audioName").textContent="Keine Audiodatei ausgewählt";
 $("videoName").textContent="Keine Videodatei ausgewählt";
}

function loadMedia(f,isVideo){
 if(!f)return;
 clearMedia();
 mediaUrl=URL.createObjectURL(f);
 let p=$(isVideo?"videoPlayer":"audioPlayer");
 p.src=mediaUrl;
 p.hidden=false;
 p.load();
 say("fileStatus","Datei bereit: "+f.name);
 say("mediaDetails",f.type+" · "+(f.size/1048576).toFixed(2)+" MB · Lokal auf diesem Gerät");
}

on("chooseAudio",()=>$("audioInput").click());
on("chooseVideo",()=>$("videoInput").click());

$("audioInput")?.addEventListener("change",e=>{
 let f=e.target.files?.[0];
 if(f){$("audioName").textContent=f.name;loadMedia(f,false);}
});

$("videoInput")?.addEventListener("change",e=>{
 let f=e.target.files?.[0];
 if(f){$("videoName").textContent=f.name;loadMedia(f,true);}
});

on("clearMedia",clearMedia);

on("startCamera",async()=>{
 if(camera)return say("cameraStatus","Kamera ist bereits aktiv.");
 if(!navigator.mediaDevices?.getUserMedia)return say("cameraStatus","Kamera benötigt HTTPS.");

 try{
  say("cameraStatus","Kamera und Mikrofon werden angefragt …");
  camera=await navigator.mediaDevices.getUserMedia({
   audio:{
    echoCancellation:false,
    noiseSuppression:false,
    autoGainControl:false
   },
   video:{
    facingMode:{ideal:"user"},
    width:{ideal:1280},
    height:{ideal:720}
   }
  });

  $("cameraPreview").srcObject=camera;
  await $("cameraPreview").play().catch(()=>{});
  overlaySetup();

  say("cameraStatus","Frontkamera und Mikrofon bereit.");
  if(lyrics.length||plainLines.length){
   say("karaokeStatus","Liedtext bereit. Karaoke START drücken.");
  }
 }catch(e){
  camera=null;
  say("cameraStatus","Zugriff nicht möglich: "+e.message);
 }
});

function startMusic(){
 let a=$("audioPlayer"),v=$("videoPlayer");

 if(!a.hidden&&a.src){
  a.currentTime=0;
  return a.play().then(()=>true).catch(()=>false);
 }
 if(!v.hidden&&v.src){
  v.currentTime=0;
  return v.play().then(()=>true).catch(()=>false);
 }
 if(ytReady&&yt){
  try{
   yt.seekTo(0,true);
   yt.playVideo();
   return Promise.resolve(true);
  }catch(e){return Promise.resolve(false);}
 }
 return Promise.resolve(false);
}

function pauseMusic(){
 $("audioPlayer").pause();
 $("videoPlayer").pause();
 if(ytReady&&yt)yt.pauseVideo();
}

function beginRecord(){
 if(!camera){
  say("recordStatus","Bitte zuerst Frontkamera starten.");
  return false;
 }
 if(!window.MediaRecorder){
  say("recordStatus","Videoaufnahme wird nicht unterstützt.");
  return false;
 }

 try{
  chunks=[];
  let types=[
   "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
   "video/mp4",
   "video/webm;codecs=vp8,opus",
   "video/webm"
  ];
  let mime=types.find(t=>MediaRecorder.isTypeSupported?.(t));

  recorder=new MediaRecorder(camera,mime?{mimeType:mime,videoBitsPerSecond:2000000}:undefined);
  recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
  recorder.onerror=()=>say("recordStatus","Fehler bei der Videoaufnahme.");

  recorder.onstop=()=>{
   let type=recorder.mimeType||chunks[0]?.type||"video/mp4";
   let blob=new Blob(chunks,{type});

   if(recordUrl)URL.revokeObjectURL(recordUrl);
   recordUrl=URL.createObjectURL(blob);

   let a=$("recordDownload");
   a.href=recordUrl;
   a.download=type.includes("mp4")?"green-karaoke.mp4":"green-karaoke.webm";
   a.hidden=false;

   $("recordStart").disabled=false;
   $("recordStop").disabled=true;
   say("recordStatus","Aufnahme fertig. Video mit Kamerabild und Mikrofonton, ohne Liedtext.");
  };

  recorder.start(1000);
  $("recordStart").disabled=true;
  $("recordStop").disabled=false;
  $("recordDownload").hidden=true;
  say("recordStatus","Aufnahme aktiv.");
  return true;
 }catch(e){
  say("recordStatus","Aufnahme konnte nicht starten: "+e.message);
  return false;
 }
}

function stopRecord(){
 if(recorder&&recorder.state!=="inactive")recorder.stop();
 else{
  $("recordStart").disabled=false;
  $("recordStop").disabled=true;
 }
}

on("karaokeStart",async()=>{
 if(!camera)return say("cameraStatus","Prima avvia la fotocamera.");
 if(!lyrics.length&&!plainLines.length){
  return say("karaokeStatus","Bitte zuerst Liedtext laden.");
 }

 if(!beginRecord())return;

 karaokeActive=true;
 showOverlay();

 let started=await startMusic();

 if(!started){
  stopRecord();
  karaokeActive=false;
  hideOverlay();
  return say("karaokeStatus","Musikquelle nicht bereit. Bitte YouTube-Link erkennen oder eine Audiodatei auswählen.");
 }

 say("karaokeStatus",lyrics.length?
  "Musik und Aufnahme gestartet. LRC-Text folgt der Musik.":
  "Musik und Aufnahme gestartet. TXT wird angezeigt, aber nicht synchronisiert.");
});

on("karaokePause",()=>{
 pauseMusic();
 say("karaokeStatus","Wiedergabe pausiert.");
});

on("recordStart",async()=>{
 if(!beginRecord())return;
 if(lyrics.length||plainLines.length){
  karaokeActive=true;
  showOverlay();
 }
 await startMusic();
});

on("recordStop",()=>{
 stopRecord();
 karaokeActive=false;
 hideOverlay();
});

on("stopCamera",()=>{
 stopRecord();
 pauseMusic();
 karaokeActive=false;

 if(camera)camera.getTracks().forEach(t=>t.stop());
 camera=null;
 $("cameraPreview").srcObject=null;
 hideOverlay();
 say("cameraStatus","Kamera gestoppt.");
});

addEventListener("beforeunload",()=>{
 if(camera)camera.getTracks().forEach(t=>t.stop());
 if(mediaUrl)URL.revokeObjectURL(mediaUrl);
 if(recordUrl)URL.revokeObjectURL(recordUrl);
 clearInterval(timer);
});
})();
