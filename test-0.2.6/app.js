


(()=>{
"use strict";

/* GREEN KARAOKE – TEST 0.2.6 */

const $=id=>document.getElementById(id);
const val=id=>$(id)?.value?.trim()||"";
const say=(id,s)=>{if($(id))$(id).textContent=s};
const on=(id,fn)=>$(id)?.addEventListener("click",fn);
const go=url=>location.href=url;

let yt=null,ytReady=false,videoId=null;
let camera=null,recorder=null,chunks=[];
let recordUrl=null,mediaUrl=null;
let lyrics=[],plainLines=[],overlay=null,timer=null;
let last=-1,karaokeActive=false;

const song=()=>val("songSearch");
const language=()=>val("songLanguage");
const q=extra=>[song(),language()==="all"?"":language(),extra].filter(Boolean).join(" ");

/* MUSIC SEARCH */

on("searchSong",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("canzone"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchKaraoke",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("karaoke instrumental"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchInstrumental",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("instrumental backing track"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchOther",()=>song()?go("https://www.google.com/search?q="+encodeURIComponent(q("karaoke instrumental"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchLyrics",()=>{
 const s=val("lyricsSearch")||song();
 s?go("https://www.google.com/search?q="+encodeURIComponent(s+" Liedtext lyrics")):say("linkStatus","Bitte Titel und Interpret eingeben.");
});

/* YOUTUBE */

function getId(raw){
 try{
  const u=new URL(raw);
  if(u.hostname==="youtu.be")return u.pathname.split("/").filter(Boolean)[0]||null;
  if(u.hostname.includes("youtube.com")){
   if(u.pathname==="/watch")return u.searchParams.get("v");
   const m=u.pathname.match(/^\/(embed|shorts|live)\/([^/?]+)/);
   return m?m[2]:null;
  }
 }catch(e){}
 return null;
}

function makeYT(id){
 videoId=id;
 ytReady=false;
 yt=null;
 const host=$("youtubePlayer");
 host.replaceChildren();
 const frame=document.createElement("div");
 frame.id="youtubeFrame";
 host.append(frame);
 say("karaokeStatus","YouTube-Player lädt …");

 if(window.YT?.Player){createYT();return;}

 if(!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){
  const script=document.createElement("script");
  script.src="https://www.youtube.com/iframe_api";
  document.head.append(script);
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
    say("karaokeStatus","YouTube bereit. Liedtext und Kamera vorbereiten.");
   }
  }
 });
}

window.onYouTubeIframeAPIReady=()=>{if(videoId)createYT();};

on("recognizeLink",()=>{
 const raw=val("musicLink");
 if(!raw)return say("linkStatus","Bitte Musiklink einfügen.");

 try{
  const u=new URL(raw);
  if(!["http:","https:"].includes(u.protocol))throw Error();

  const id=getId(raw);
  $("openMusicLink").hidden=false;
  $("openMusicLink").onclick=()=>go(u.href);

  if(id){
   say("linkStatus","YouTube-Link erkannt.");
   makeYT(id);
  }else say("linkStatus","Link erkannt. Wiedergabe nicht garantiert.");
 }catch(e){
  say("linkStatus","Ungültiger Link.");
 }
});

/* LRC AND TXT */

function parseLRC(raw){
 const result=[];
 raw.split(/\r?\n/).forEach(line=>{
  const tags=[...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?\]/g)];
  const text=line.replace(/\[\d{1,2}:\d{2}(?:[.,]\d{1,3})?\]/g,"").trim();

  tags.forEach(tag=>{
   const fraction=(tag[3]||"").padEnd(3,"0").slice(0,3);
   result.push({
    time:Number(tag[1])*60+Number(tag[2])+Number("0."+fraction),
    text
   });
  });
 });
 return result.sort((a,b)=>a.time-b.time);
}

function currentTime(){
 if(ytReady&&yt?.getCurrentTime){
  try{return yt.getCurrentTime()||0;}catch(e){}
 }

 const audio=$("audioPlayer");
 const video=$("videoPlayer");

 if(audio&&!audio.hidden&&audio.src)return audio.currentTime||0;
 if(video&&!video.hidden&&video.src)return video.currentTime||0;

 return 0;
}

function musicDuration(){
 if(ytReady&&yt?.getDuration){
  try{
   const d=yt.getDuration();
   if(Number.isFinite(d)&&d>0)return d;
  }catch(e){}
 }

 const audio=$("audioPlayer");
 const video=$("videoPlayer");

 if(audio&&!audio.hidden&&Number.isFinite(audio.duration)&&audio.duration>0)return audio.duration;
 if(video&&!video.hidden&&Number.isFinite(video.duration)&&video.duration>0)return video.duration;

 return 0;
}

function activeLRC(){
 const t=currentTime();
 let index=-1;
 for(let i=0;i<lyrics.length;i++){
  if(lyrics[i].time<=t)index=i;
  else break;
 }
 return index;
}

function activeTXT(){
 if(!plainLines.length)return -1;

 const duration=musicDuration();
 const elapsed=currentTime();

 let index;
 if(duration>0){
  index=Math.floor((elapsed/duration)*plainLines.length);
 }else{
  index=Math.floor(elapsed/4);
 }

 return Math.max(0,Math.min(plainLines.length-1,index));
}

/* CAMERA TEXT OVERLAY */

function overlaySetup(){
 const video=$("cameraPreview");
 if(!video)return null;

 let wrapper=video.parentElement;

 if(!wrapper.classList.contains("camera-wrap")){
  wrapper=document.createElement("div");
  wrapper.className="camera-wrap";
  wrapper.style.cssText="position:relative;width:100%;overflow:hidden;border-radius:14px;background:#000;isolation:isolate";

  video.parentNode.insertBefore(wrapper,video);
  wrapper.append(video);
  video.style.cssText="display:block;width:100%;max-width:100%;max-height:480px;object-fit:cover;background:#000";
 }

 if(!overlay){
  overlay=document.createElement("div");
  overlay.id="karaokeTextOverlay";
  overlay.style.cssText=[
   "position:absolute","left:3%","right:3%","bottom:12px",
   "z-index:20","display:none","max-height:42%","overflow:hidden",
   "white-space:pre-line","overflow-wrap:anywhere","text-align:center",
   "color:#fff","font-family:-apple-system,BlinkMacSystemFont,sans-serif",
   "font-size:clamp(20px,5.5vw,30px)","font-weight:800",
   "line-height:1.4","text-shadow:0 2px 5px #000",
   "background:rgba(0,0,0,.78)",
   "border:1px solid rgba(255,255,255,.25)",
   "border-radius:12px","padding:12px","pointer-events:none"
  ].join(";");
  wrapper.append(overlay);
 }
 return overlay;
}

function showOverlay(){
 const el=overlaySetup();
 if(!el)return;
 el.style.display="block";
 renderLyrics();
}

function hideOverlay(){
 if(overlay)overlay.style.display="none";
}

/* AUTOMATIC TEXT SCROLL */

function renderLyrics(){
 if(!karaokeActive)return;

 const box=$("lyricsDisplay");

 if(lyrics.length){
  let index=activeLRC();
  if(index<0)index=0;

  if(box){
   box.querySelectorAll("[data-index]").forEach(node=>{
    const active=Number(node.dataset.index)===index;
    node.style.color=active?"#20b875":"";
    node.style.fontWeight=active?"800":"";

    if(active&&index!==last){
     node.scrollIntoView({block:"nearest",behavior:"smooth"});
    }
   });
  }

  if(overlay){
   overlay.textContent=[
    lyrics[index]?.text,
    lyrics[index+1]?.text
   ].filter(Boolean).join("\n");
  }

  last=index;
  return;
 }

 if(plainLines.length){
  const index=activeTXT();

  if(box){
   box.querySelectorAll("[data-index]").forEach(node=>{
    const active=Number(node.dataset.index)===index;
    node.style.color=active?"#20b875":"";
    node.style.fontWeight=active?"800":"";

    if(active&&index!==last){
     node.scrollIntoView({block:"nearest",behavior:"smooth"});
    }
   });
  }

  if(overlay){
   overlay.textContent=[
    plainLines[index],
    plainLines[index+1]
   ].filter(Boolean).join("\n");
  }

  last=index;
 }
}

function showLyrics(){
 const raw=val("lyricsText");
 const box=$("lyricsDisplay");

 lyrics=parseLRC(raw);
 plainLines=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 last=-1;
 box.replaceChildren();

 if(!raw){
  box.textContent="Bitte Liedtext eingeben.";
  hideOverlay();
  return;
 }

 if(!lyrics.length){
  plainLines.forEach((line,index)=>{
   const div=document.createElement("div");
   div.dataset.index=index;
   div.textContent=line;
   box.append(div);
  });
  say("karaokeStatus","TXT geladen. Automatischer Textlauf anhand der Musikdauer.");
 }else{
  lyrics.forEach((line,index)=>{
   const div=document.createElement("div");
   div.dataset.index=index;
   div.textContent=line.text||"…";
   box.append(div);
  });
  say("karaokeStatus","LRC geladen. Zeitgenaue Synchronisierung aktiviert.");
 }

 overlaySetup();
 if(karaokeActive)showOverlay();
}

on("showLyrics",showLyrics);
on("chooseLyrics",()=>$("lyricsInput").click());

$("lyricsInput")?.addEventListener("change",async event=>{
 const file=event.target.files?.[0];
 if(file){
  $("lyricsName").textContent=file.name;
  $("lyricsText").value=await file.text();
  showLyrics();
 }
});

timer=setInterval(renderLyrics,150);

/* LOCAL MUSIC FILES */

function clearMedia(){
 if(mediaUrl)URL.revokeObjectURL(mediaUrl);
 mediaUrl=null;

 ["audioPlayer","videoPlayer"].forEach(id=>{
  const element=$(id);
  element.pause();
  element.removeAttribute("src");
  element.hidden=true;
 });

 $("audioInput").value="";
 $("videoInput").value="";
 $("audioName").textContent="Keine Audiodatei ausgewählt";
 $("videoName").textContent="Keine Videodatei ausgewählt";
}

function loadMedia(file,isVideo){
 if(!file)return;
 clearMedia();

 mediaUrl=URL.createObjectURL(file);
 const player=$(isVideo?"videoPlayer":"audioPlayer");
 player.src=mediaUrl;
 player.hidden=false;
 player.load();

 say("fileStatus","Datei bereit: "+file.name);
 say("mediaDetails",file.type+" · "+(file.size/1048576).toFixed(2)+" MB · Lokal auf diesem Gerät");
}

on("chooseAudio",()=>$("audioInput").click());
on("chooseVideo",()=>$("videoInput").click());

$("audioInput")?.addEventListener("change",event=>{
 const file=event.target.files?.[0];
 if(file){
  $("audioName").textContent=file.name;
  loadMedia(file,false);
 }
});

$("videoInput")?.addEventListener("change",event=>{
 const file=event.target.files?.[0];
 if(file){
  $("videoName").textContent=file.name;
  loadMedia(file,true);
 }
});

on("clearMedia",clearMedia);

/* CAMERA AND MICROPHONE */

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
 }catch(error){
  camera=null;
  say("cameraStatus","Zugriff nicht möglich: "+error.message);
 }
});

/* MUSIC START AND PAUSE */

async function startMusic(){
 const audio=$("audioPlayer");
 const video=$("videoPlayer");

 if(!audio.hidden&&audio.src){
  try{
   audio.currentTime=0;
   await audio.play();
   return true;
  }catch(e){return false;}
 }

 if(!video.hidden&&video.src){
  try{
   video.currentTime=0;
   await video.play();
   return true;
  }catch(e){return false;}
 }

 if(ytReady&&yt){
  try{
   yt.seekTo(0,true);
   yt.playVideo();
   return true;
  }catch(e){return false;}
 }

 return false;
}

function pauseMusic(){
 $("audioPlayer").pause();
 $("videoPlayer").pause();
 if(ytReady&&yt)yt.pauseVideo();
}

/* VIDEO RECORDING */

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

  const types=[
   "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
   "video/mp4",
   "video/webm;codecs=vp8,opus",
   "video/webm"
  ];

  const mime=types.find(type=>MediaRecorder.isTypeSupported?.(type));

  recorder=new MediaRecorder(
   camera,
   mime?{mimeType:mime,videoBitsPerSecond:2000000}:undefined
  );

  recorder.ondataavailable=event=>{
   if(event.data?.size)chunks.push(event.data);
  };

  recorder.onerror=()=>{
   say("recordStatus","Fehler bei der Videoaufnahme.");
  };

  recorder.onstop=()=>{
   const type=recorder.mimeType||chunks[0]?.type||"video/mp4";
   const blob=new Blob(chunks,{type});

   if(recordUrl)URL.revokeObjectURL(recordUrl);
   recordUrl=URL.createObjectURL(blob);

   const link=$("recordDownload");
   link.href=recordUrl;
   link.download=type.includes("mp4")?"green-karaoke.mp4":"green-karaoke.webm";
   link.hidden=false;

   $("recordStart").disabled=false;
   $("recordStop").disabled=true;

   say("recordStatus","Aufnahme fertig. Kamerabild und Mikrofonton, ohne Liedtext.");
  };

  recorder.start(1000);

  $("recordStart").disabled=true;
  $("recordStop").disabled=false;
  $("recordDownload").hidden=true;

  say("recordStatus","Aufnahme aktiv.");
  return true;

 }catch(error){
  say("recordStatus","Aufnahme konnte nicht starten: "+error.message);
  return false;
 }
}

function stopRecord(){
 if(recorder&&recorder.state!=="inactive"){
  recorder.stop();
 }else{
  $("recordStart").disabled=false;
  $("recordStop").disabled=true;
 }
}

/* KARAOKE START */

on("karaokeStart",async()=>{
 if(!camera){
  say("cameraStatus","Bitte zuerst Frontkamera starten.");
  return;
 }

 if(!lyrics.length&&!plainLines.length){
  say("karaokeStatus","Bitte zuerst Liedtext laden.");
  return;
 }

 if(!beginRecord())return;

 karaokeActive=true;
 last=-1;
 showOverlay();

 const started=await startMusic();

 if(!started){
  stopRecord();
  karaokeActive=false;
  hideOverlay();
  say("karaokeStatus","Musikquelle nicht bereit. Bitte YouTube-Link erkennen oder eine Audiodatei auswählen.");
  return;
 }

 renderLyrics();

 say("karaokeStatus",lyrics.length?
  "Musik und Aufnahme gestartet. LRC folgt den Zeitstempeln.":
  "Musik und Aufnahme gestartet. TXT läuft automatisch anhand der Musikdauer weiter.");
});

/* PAUSE */

on("karaokePause",()=>{
 pauseMusic();
 say("karaokeStatus","Wiedergabe pausiert.");
});

/* SEPARATE RECORD BUTTON */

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

/* STOP ALL */

on("stopCamera",()=>{
 stopRecord();
 pauseMusic();
 karaokeActive=false;

 if(camera)camera.getTracks().forEach(track=>track.stop());

 camera=null;
 $("cameraPreview").srcObject=null;
 hideOverlay();

 say("cameraStatus","Kamera gestoppt.");
});

/* CLEANUP */

addEventListener("beforeunload",()=>{
 if(camera)camera.getTracks().forEach(track=>track.stop());
 if(mediaUrl)URL.revokeObjectURL(mediaUrl);
 if(recordUrl)URL.revokeObjectURL(recordUrl);
 clearInterval(timer);
});

})();
