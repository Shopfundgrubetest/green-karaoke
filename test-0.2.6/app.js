(()=>{
"use strict";
const $=id=>document.getElementById(id);
const status=(id,msg)=>{const e=$(id);if(e)e.textContent=msg};
const click=(id,fn)=>{const e=$(id);if(e)e.addEventListener("click",fn)};
const value=id=>$(id)?.value?.trim()||"";
const open=url=>window.location.href=url;

let yt=null,ytReady=false,videoId=null;
let camera=null,recorder=null,mic=null,chunks=[],recordUrl=null;
let lyrics=[],mediaUrl=null;

const songQuery=()=>value("songSearch");
const lang=()=>value("songLanguage");
const query=extra=>[songQuery(),lang()==="all"?"":lang(),extra].filter(Boolean).join(" ");

click("searchSong",()=>{
 if(!songQuery())return status("linkStatus","Bitte zuerst Songtitel oder Interpret eingeben.");
 open("https://www.youtube.com/results?search_query="+encodeURIComponent(query("canzone")));
});
click("searchKaraoke",()=>{
 if(!songQuery())return status("linkStatus","Bitte zuerst Songtitel oder Interpret eingeben.");
 open("https://www.youtube.com/results?search_query="+encodeURIComponent(query("karaoke version instrumental")));
});
click("searchInstrumental",()=>{
 if(!songQuery())return status("linkStatus","Bitte zuerst Songtitel oder Interpret eingeben.");
 open("https://www.youtube.com/results?search_query="+encodeURIComponent(query("instrumental backing track")));
});
click("searchOther",()=>{
 if(!songQuery())return status("linkStatus","Bitte zuerst Songtitel oder Interpret eingeben.");
 open("https://www.google.com/search?q="+encodeURIComponent(query("karaoke instrumental")));
});
click("searchLyrics",()=>{
 const q=value("lyricsSearch")||songQuery();
 if(!q)return status("linkStatus","Bitte zuerst Titel und Interpret eingeben.");
 open("https://www.google.com/search?q="+encodeURIComponent(q+" Liedtext lyrics"));
});

function getVideoId(raw){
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
function loadYouTube(id){
 videoId=id;
 const host=$("youtubePlayer");
 host.replaceChildren();
 const frame=document.createElement("div");
 frame.id="youtubeFrame";
 host.append(frame);
 status("karaokeStatus","YouTube-Player wird geladen …");
 if(window.YT&&window.YT.Player){createPlayer();return}
 if(!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){
  const s=document.createElement("script");
  s.src="https://www.youtube.com/iframe_api";
  document.head.append(s);
 }
}
function createPlayer(){
 if(!videoId||!window.YT?.Player)return;
 yt=new YT.Player("youtubeFrame",{
  videoId,
  playerVars:{playsinline:1,rel:0},
  events:{
   onReady:()=>{ytReady=true;status("karaokeStatus","YouTube bereit. START drücken.");},
   onStateChange:()=>{if(yt?.getPlayerState?.()===1)syncLyrics();}
  }
 });
}
window.onYouTubeIframeAPIReady=()=>{if(videoId)createPlayer()};

click("recognizeLink",()=>{
 const raw=value("musicLink");
 if(!raw){status("linkStatus","Bitte zuerst einen Musiklink einfügen.");return}
 const id=getVideoId(raw);
 try{
  const u=new URL(raw);
  if(!["http:","https:"].includes(u.protocol))throw Error();
  $("openMusicLink").hidden=false;
  $("openMusicLink").onclick=()=>open(u.href);
  if(id){
   status("linkStatus","YouTube-Link erkannt.");
   loadYouTube(id);
  }else{
   status("linkStatus","Link erkannt. Direkte Wiedergabe ist nicht garantiert.");
  }
 }catch(e){
  status("linkStatus","Ungültiger Link. Bitte vollständigen Link einfügen.");
 }
});

function parseLyrics(text){
 const result=[];
 text.split(/\r?\n/).forEach(line=>{
  const tags=[...line.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
  const clean=line.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g,"").trim();
  tags.forEach(t=>result.push({
   time:Number(t[1])*60+Number(t[2])+Number("0."+(t[3]||"0")),
   text:clean
  }));
 });
 return result.sort((a,b)=>a.time-b.time);
}
function showLyrics(){
 const raw=value("lyricsText"),box=$("lyricsDisplay");
 lyrics=parseLyrics(raw);
 box.replaceChildren();
 if(!raw){box.textContent="Bitte zuerst einen Liedtext eingeben.";return}
 if(!lyrics.length){
  raw.split(/\r?\n/).forEach(line=>{
   const d=document.createElement("div");
   d.textContent=line;
   box.append(d);
  });
  status("karaokeStatus","Text angezeigt. Für automatische Synchronisierung wird eine LRC-Datei benötigt.");
  return;
 }
 lyrics.forEach((line,i)=>{
  const d=document.createElement("div");
  d.dataset.index=i;
  d.textContent=line.text||"…";
  box.append(d);
 });
 syncLyrics();
}
click("showLyrics",showLyrics);

function syncLyrics(){
 if(!lyrics.length)return;
 let current=-1,time=0;
 if(ytReady&&yt?.getCurrentTime)time=yt.getCurrentTime();
 else if(!$("audioPlayer").hidden)time=$("audioPlayer").currentTime;
 else return;
 lyrics.forEach((line,i)=>{if(line.time<=time)current=i});
 const box=$("lyricsDisplay");
 box.querySelectorAll("[data-index]").forEach((el,i)=>{
  el.classList.toggle("active",i===current);
 });
 const active=box.querySelector(".active");
 if(active)active.scrollIntoView({block:"center",behavior:"smooth"});
}
setInterval(syncLyrics,250);

$("lyricsInput")?.addEventListener("change",async e=>{
 const f=e.target.files?.[0];
 if(!f)return;
 $("lyricsName").textContent=f.name;
 $("lyricsText").value=await f.text();
 showLyrics();
});

function clearMedia(){
 if(mediaUrl)URL.revokeObjectURL(mediaUrl);
 mediaUrl=null;
 ["audioPlayer","videoPlayer"].forEach(id=>{
  const e=$(id);e.pause();e.removeAttribute("src");e.hidden=true;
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
 player.src=mediaUrl;player.hidden=false;player.load();
 status("fileStatus","Datei bereit: "+file.name);
 status("mediaDetails",file.type+" · "+(file.size/1048576).toFixed(2)+" MB · Lokal auf diesem Gerät");
}
click("chooseAudio",()=>$("audioInput").click());
click("chooseVideo",()=>$("videoInput").click());
$("audioInput")?.addEventListener("change",e=>{
 const f=e.target.files?.[0];if(f){$("audioName").textContent=f.name;loadMedia(f,false)}
});
$("videoInput")?.addEventListener("change",e=>{
 const f=e.target.files?.[0];if(f){$("videoName").textContent=f.name;loadMedia(f,true)}
});
click("clearMedia",clearMedia);

click("startCamera",async()=>{
 if(camera)return status("cameraStatus","Kamera ist bereits aktiv.");
 if(!navigator.mediaDevices?.getUserMedia)return status("cameraStatus","Kamerazugriff benötigt HTTPS und Safari.");
 try{
  status("cameraStatus","Kamera und Mikrofon werden angefragt …");
  camera=await navigator.mediaDevices.getUserMedia({
   audio:true,
   video:{facingMode:{ideal:"user"},width:{ideal:1280},height:{ideal:720}}
  });
  $("cameraPreview").srcObject=camera;
  await $("cameraPreview").play().catch(()=>{});
  status("cameraStatus","Frontkamera und Mikrofon bereit.");
 }catch(e){
  camera=null;
  status("cameraStatus","Zugriff nicht möglich: "+e.message);
 }
});
click("stopCamera",()=>{
 if(recorder&&recorder.state!=="inactive")recorder.stop();
 if(camera)camera.getTracks().forEach(t=>t.stop());
 camera=null;
 $("cameraPreview").srcObject=null;
 status("cameraStatus","Kamera gestoppt.");
});

function startMusic(){
 const audio=$("audioPlayer"),video=$("videoPlayer");
 if(!audio.hidden&&audio.src){audio.play();return true}
 if(!video.hidden&&video.src){video.play();return true}
 if(ytReady&&yt){yt.playVideo();return true}
 return false;
}
function pauseMusic(){
 $("audioPlayer").pause();
 $("videoPlayer").pause();
 if(ytReady&&yt)yt.pauseVideo();
}
click("karaokeStart",()=>{
 if(!startMusic())status("karaokeStatus","Bitte zuerst einen YouTube-Link erkennen oder eine Audiodatei auswählen.");
 else status("karaokeStatus","Karaoke läuft.");
});
click("karaokePause",()=>{
 pauseMusic();status("karaokeStatus","Wiedergabe pausiert.");
});

click("recordStart",()=>{
 if(!camera)return status("recordStatus","Bitte zuerst Frontkamera starten.");
 if(!window.MediaRecorder)return status("recordStatus","Videoaufnahme wird von diesem Browser nicht unterstützt.");
 try{
  chunks=[];
  const types=["video/mp4","video/webm;codecs=vp8,opus","video/webm"];
  const mime=types.find(t=>MediaRecorder.isTypeSupported?.(t));
  recorder=new MediaRecorder(camera,mime?{mimeType:mime,videoBitsPerSecond:900000}:undefined);
  recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
  recorder.onerror=e=>status("recordStatus","Aufnahmefehler.");
  recorder.onstop=()=>{
   const type=recorder.mimeType||"video/mp4";
   const blob=new Blob(chunks,{type});
   if(recordUrl)URL.revokeObjectURL(recordUrl);
   recordUrl=URL.createObjectURL(blob);
   const link=$("recordDownload");
   link.href=recordUrl;
   link.download=type.includes("mp4")?"green-karaoke.mp4":"green-karaoke.webm";
   link.hidden=false;
   status("recordStatus","Aufnahme fertig. Tippe auf Aufnahme speichern.");
  };
  recorder.start(1000);
  $("recordStart").disabled=true;
  $("recordStop").disabled=false;
  status("recordStatus","Aufnahme läuft: Kamera und Mikrofon.");
  if(!startMusic())status("karaokeStatus","Aufnahme läuft. Musik noch nicht gestartet.");
  else status("karaokeStatus","Aufnahme und Karaoke gestartet.");
 }catch(e){
  status("recordStatus","Aufnahme konnte nicht starten: "+e.message);
 }
});
click("recordStop",()=>{
 if(recorder&&recorder.state!=="inactive")recorder.stop();
 $("recordStart").disabled=false;
 $("recordStop").disabled=true;
});

window.addEventListener("beforeunload",()=>{
 if(camera)camera.getTracks().forEach(t=>t.stop());
 if(mediaUrl)URL.revokeObjectURL(mediaUrl);
 if(recordUrl)URL.revokeObjectURL(recordUrl);
});
if("serviceWorker"in navigator&&location.protocol.startsWith("http")){
 window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
})();
