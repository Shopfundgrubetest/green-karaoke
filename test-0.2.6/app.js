
(()=>{
"use strict";
const $=id=>document.getElementById(id), val=id=>$ (id)?.value?.trim()||"";
const say=(id,s)=>{if($(id))$(id).textContent=s};
const on=(id,fn)=>$(id)?.addEventListener("click",fn);
const go=url=>location.href=url;

let yt=null,ytReady=false,videoId=null,camera=null,recorder=null,chunks=[],recordUrl=null,mediaUrl=null,lyrics=[],overlay=null,timer=null,last=-1;

const song=()=>val("songSearch"),language=()=>val("songLanguage");
const q=extra=>[song(),language()==="all"?"":language(),extra].filter(Boolean).join(" ");

on("searchSong",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("canzone"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchKaraoke",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("karaoke instrumental"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchInstrumental",()=>song()?go("https://www.youtube.com/results?search_query="+encodeURIComponent(q("instrumental backing track"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchOther",()=>song()?go("https://www.google.com/search?q="+encodeURIComponent(q("karaoke instrumental"))):say("linkStatus","Bitte Songtitel oder Interpret eingeben."));
on("searchLyrics",()=>{let s=val("lyricsSearch")||song();s?go("https://www.google.com/search?q="+encodeURIComponent(s+" Liedtext lyrics")):say("linkStatus","Bitte Titel und Interpret eingeben.");});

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
 let host=$("youtubePlayer");host.replaceChildren();
 let f=document.createElement("div");f.id="youtubeFrame";host.append(f);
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
   onReady:()=>{ytReady=true;say("karaokeStatus","YouTube bereit. Kamera starten und START drücken.");},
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
  if(id){say("linkStatus","YouTube-Link erkannt.");makeYT(id);}
  else say("linkStatus","Link erkannt. Wiedergabe nicht garantiert.");
 }catch(e){say("linkStatus","Ungültiger Link.");}
});

function parse(raw){
 let a=[];
 raw.split(/\r?\n/).forEach(line=>{
  let tags=[...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?\]/g)];
  let txt=line.replace(/\[\d{1,2}:\d{2}(?:[.,]\d{1,3})?\]/g,"").trim();
  tags.forEach(t=>a.push({
   time:Number(t[1])*60+Number(t[2])+Number("0."+(t[3]||"0")),
   text:txt
  }));
 });
 return a.sort((x,y)=>x.time-y.time);
}

function time(){
 if(ytReady&&yt?.getCurrentTime){
  try{return yt.getCurrentTime()||0;}catch(e){}
 }
 let a=$("audioPlayer"),v=$("videoPlayer");
 if(a&&!a.hidden&&a.src)return a.currentTime||0;
 if(v&&!v.hidden&&v.src)return v.currentTime||0;
 return 0;
}

function active(){
 let t=time(),i=-1;
 for(let n=0;n<lyrics.length;n++){
  if(lyrics[n].time<=t)i=n;
  else break;
 }
 return i;
}

function overlaySetup(){
 let v=$("cameraPreview"),w=v.parentElement;
 if(!w.classList.contains("camera-wrap")){
  w=document.createElement("div");
  w.className="camera-wrap";
  w.style.cssText="position:relative;width:100%;overflow:hidden;border-radius:14px;background:#000";
  v.parentNode.insertBefore(w,v);
  w.append(v);
  v.style.cssText="display:block;width:100%;max-height:480px;object-fit:cover";
 }
 if(!overlay){
  overlay=document.createElement("div");
  overlay.style.cssText="position:absolute;left:4%;right:4%;bottom:14px;z-index:5;display:none;white-space:pre-line;text-align:center;color:white;font:bold clamp(20px,5vw,30px)/1.35 -apple-system,sans-serif;text-shadow:0 2px 5px #000;background:rgba(0,0,0,.6);border-radius:12px;padding:12px;pointer-events:none";
  w.append(overlay);
 }
 return overlay;
}

function renderLyrics(){
 if(!lyrics.length)return;
 let i=active(),box=$("lyricsDisplay");
 if(box){
  box.querySelectorAll("[data-index]").forEach(el=>{
   let yes=Number(el.dataset.index)===i;
   el.classList.toggle("active",yes);
   el.style.color=yes?"#20b875":"";
   el.style.fontWeight=yes?"800":"";
  });
  if(i!==last&&i>=0){
   box.querySelector('[data-index="'+i+'"]')?.scrollIntoView({block:"nearest"});
  }
 }
 last=i;
 if(overlay){
  overlay.textContent=[lyrics[i]?.text,lyrics[i+1]?.text].filter(Boolean).join("\n");
 }
}

function showLyrics(){
 let raw=val("lyricsText"),box=$("lyricsDisplay");
 lyrics=parse(raw);last=-1;box.replaceChildren();
 if(!raw){box.textContent="Bitte Liedtext eingeben.";return;}
 if(!lyrics.length){
  raw.split(/\r?\n/).forEach(s=>{
   let d=document.createElement("div");d.textContent=s;box.append(d);
  });
  say("karaokeStatus","TXT geladen. Für Synchronisierung wird eine LRC-Datei mit Zeitstempeln benötigt.");
 }else{
  lyrics.forEach((l,i)=>{
   let d=document.createElement("div");
   d.dataset.index=i;d.textContent=l.text||"…";box.append(d);
  });
  say("karaokeStatus","LRC geladen. Text erscheint während des Singens über der Kamera.");
 }
 overlaySetup();renderLyrics();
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

timer=setInterval(renderLyrics,180);

function clearMedia(){
 if(mediaUrl)URL.revokeObjectURL(mediaUrl);
 mediaUrl=null;
 ["audioPlayer","videoPlayer"].forEach(id=>{
  let e=$(id);e.pause();e.removeAttribute("src");e.hidden=true;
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
 p.src=mediaUrl;p.hidden=false;p.load();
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
  say("cameraStatus","Frontkamera und Mikrofon bereit. Musik über iPhone-Lautsprecher abspielen.");
 }catch(e){
  camera=null;
  say("cameraStatus","Zugriff nicht möglich: "+e.message);
 }
});

function startMusic(){
 let a=$("audioPlayer"),v=$("videoPlayer");
 if(!a.hidden&&a.src){a.play().catch(()=>{});return true;}
 if(!v.hidden&&v.src){v.play().catch(()=>{});return true;}
 if(ytReady&&yt){yt.playVideo();return true;}
 return false;
}

function pauseMusic(){
 $("audioPlayer").pause();
 $("videoPlayer").pause();
 if(ytReady&&yt)yt.pauseVideo();
}

function beginRecord(){
 if(!camera){say("recordStatus","Bitte zuerst Frontkamera starten.");return false;}
 if(!window.MediaRecorder){say("recordStatus","Videoaufnahme wird nicht unterstützt.");return false;}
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
   say("recordStatus","Aufnahme fertig. Export: Kamerabild und Mikrofonton, ohne Liedtext.");
  };
  recorder.start(1000);
  $("recordStart").disabled=true;
  $("recordStop").disabled=false;
  $("recordDownload").hidden=true;
  say("recordStatus","Registrazione attiva: testo escluso dal video.");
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

on("karaokeStart",()=>{
 if(!camera)return say("cameraStatus","Prima avvia la fotocamera.");
 if(!lyrics.length)return say("karaokeStatus","Bitte zuerst LRC laden. TXT ist nicht automatisch synchronisiert.");
 if(!beginRecord())return;
 overlaySetup().style.display="block";
 if(!startMusic()){
  stopRecord();overlay.style.display="none";
  return say("karaokeStatus","Prima riconosci un link YouTube o scegli una traccia audio/video.");
 }
 say("karaokeStatus","Musik und Aufnahme gestartet. Folge dem Text auf dem Bildschirm.");
});

on("karaokePause",()=>{
 pauseMusic();say("karaokeStatus","Wiedergabe pausiert.");
});

on("recordStart",()=>{
 if(beginRecord())startMusic();
});

on("recordStop",()=>{
 stopRecord();
 if(overlay)overlay.style.display="none";
});

on("stopCamera",()=>{
 stopRecord();pauseMusic();
 if(camera)camera.getTracks().forEach(t=>t.stop());
 camera=null;
 $("cameraPreview").srcObject=null;
 if(overlay)overlay.style.display="none";
 say("cameraStatus","Kamera gestoppt.");
});

addEventListener("beforeunload",()=>{
 if(camera)camera.getTracks().forEach(t=>t.stop());
 if(mediaUrl)URL.revokeObjectURL(mediaUrl);
 if(recordUrl)URL.revokeObjectURL(recordUrl);
 clearInterval(timer);
});
})();
