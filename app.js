(()=>{const $=id=>document.getElementById(id);
function openSearch(url){window.location.href=url}
const songQuery=()=>$("songSearch").value.trim();
const language=()=>$("songLanguage").value;
const languageHint=()=>language()==="all"?"":({italiano:"italiano",deutsch:"deutsch",español:"español",english:"english"}[language()]||"");
const makeSongQuery=extra=>{const q=songQuery();const lang=languageHint();return [q,lang,extra].filter(Boolean).join(" ").trim()};
$("searchSong").onclick=()=>{const q=makeSongQuery("canzone");if(!songQuery()){$("linkStatus").textContent="Bitte zuerst Songtitel oder Interpret eingeben.";return}openSearch("https://www.youtube.com/results?search_query="+encodeURIComponent(q))};
const linkInput=$("musicLink"), linkStatus=$("linkStatus"), openLink=$("openMusicLink");
let ytPlayer=null, ytReady=false, ytVideoId=null, recorder=null, recordedChunks=[], recordingUrl=null;
function extractYouTubeId(u){if(u.hostname==="youtu.be")return u.pathname.split("/").filter(Boolean)[0]||null;if(u.hostname.includes("youtube.com")){if(u.pathname==="/watch")return u.searchParams.get("v");const m=u.pathname.match(/^\/(embed|shorts|live)\/([^/?]+)/);return m?m[2]:null}return null}
function showYouTube(id){ytVideoId=id;const host=$("youtubePlayer");host.replaceChildren();const frame=document.createElement("iframe");frame.src="https://www.youtube-nocookie.com/embed/"+encodeURIComponent(id)+"?enablejsapi=1&playsinline=1&rel=0";frame.title="YouTube Karaoke";frame.allow="autoplay; encrypted-media; picture-in-picture";frame.allowFullscreen=true;host.append(frame);ytPlayer=frame;$("karaokeStatus").textContent="YouTube-Video bereit. START drücken, um die Wiedergabe zu beginnen."}

$("searchKaraoke").onclick=()=>{const q=makeSongQuery("karaoke version instrumental ohne gesang");if(!songQuery()){$("linkStatus").textContent="Bitte zuerst Songtitel oder Interpret eingeben.";return}openSearch("https://www.youtube.com/results?search_query="+encodeURIComponent(q))};
$("searchInstrumental").onclick=()=>{const q=makeSongQuery("instrumental backing track ohne gesang");if(!songQuery()){$("linkStatus").textContent="Bitte zuerst Songtitel oder Interpret eingeben.";return}openSearch("https://www.youtube.com/results?search_query="+encodeURIComponent(q))};
$("searchOther").onclick=()=>{const q=makeSongQuery("karaoke instrumental");if(!songQuery()){$("linkStatus").textContent="Bitte zuerst Songtitel oder Interpret eingeben.";return}openSearch("https://www.google.com/search?q="+encodeURIComponent(q+" YouTube alternative Musikquelle"))};
$("searchLyrics").onclick=()=>{const q=$("lyricsSearch").value.trim()||songQuery();if(!q){linkStatus.textContent="Bitte zuerst Titel und Interpret eingeben.";return}openSearch("https://www.google.com/search?q="+encodeURIComponent(q+" Liedtext lyrics"))};
$("recognizeLink").onclick=()=>{const raw=linkInput.value.trim();if(!raw){linkStatus.textContent="Bitte zuerst einen Musiklink einfügen.";openLink.hidden=true;return}try{const u=new URL(raw);if(!["http:","https:"].includes(u.protocol))throw new Error();let provider="Musikquelle";if(u.hostname.includes("youtube.com")||u.hostname.includes("youtu.be"))provider="YouTube";else if(u.hostname.includes("youtu.be"))provider="YouTube";else if(u.hostname.includes("spotify.com"))provider="Spotify";else if(u.hostname.includes("soundcloud.com"))provider="SoundCloud";linkStatus.textContent=provider+"-Link erkannt. Die Quelle kann geöffnet werden; eine direkte Audio-Konvertierung ist nicht garantiert.";openLink.hidden=false;openLink.onclick=()=>openSearch(u.href);const id=extractYouTubeId(u);if(provider==="YouTube"&&id){showYouTube(id);linkStatus.textContent="YouTube-Link erkannt. Eingebettete Wiedergabe vorbereitet; START drücken."}}catch(e){linkStatus.textContent="Ungültiger Link. Bitte einen vollständigen http- oder https-Link einfügen.";openLink.hidden=true}};
let mediaUrl=null,stream=null,micStream=null,lines=[];const audio=$("audioPlayer"),video=$("videoPlayer");function clear(){if(mediaUrl)URL.revokeObjectURL(mediaUrl);mediaUrl=null;audio.pause();video.pause();audio.removeAttribute("src");video.removeAttribute("src");audio.hidden=video.hidden=true;$("audioInput").value="";$("videoInput").value="";$("audioName").textContent="Keine Audiodatei ausgewählt";$("videoName").textContent="Keine Videodatei ausgewählt"}function load(file,isVideo){
if(!file)return;
clear();
const p=isVideo?video:audio;
mediaUrl=URL.createObjectURL(file);
p.src=mediaUrl;
p.hidden=false;
$("fileStatus").textContent=`Ausgewählt: ${file.name}`;
$("mediaDetails").textContent=`Typ: ${file.type||"unbekannt"} · Größe: ${(file.size/1048576).toFixed(2)} MB · Datei lokal auf diesem Gerät`;
p.onerror=()=>{$("fileStatus").textContent="Die Datei wurde ausgewählt, kann aber in dieser Vorschau nicht wiedergegeben werden.";};
p.onloadedmetadata=()=>{$("fileStatus").textContent=`Datei bereit: ${file.name}`;};
p.load();
}$("chooseAudio").onclick=()=>$("audioInput").click();$("chooseVideo").onclick=()=>$("videoInput").click();$("chooseLyrics").onclick=()=>$("lyricsInput").click();$("audioInput").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0];if(f){$("audioName").textContent=f.name;load(f,false);}});
$("videoInput").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0];if(f){$("videoName").textContent=f.name;load(f,true);}});$("clearMedia").onclick=()=>{clear();$("fileStatus").textContent="Auswahl entfernt.";$("mediaDetails").textContent="Keine Mediendatei ausgewählt.";};function parse(t){let a=[];for(const l of t.split(/\r?\n/)){const tags=[...l.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)],s=l.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g,"").trim();for(const m of tags)a.push({time:+m[1]*60 + +m[2]+(m[3]?Number("0."+m[3]):0),text:s})}return a.sort((x,y)=>x.time-y.time)}function show(){const raw=$("lyricsText").value.trim(),box=$("lyricsDisplay");lines=parse(raw);box.replaceChildren();if(!raw){box.textContent="Bitte zuerst einen Liedtext eingeben oder eine Textdatei laden.";return}if(!lines.length){box.textContent=raw;return}lines.forEach((l,i)=>{const d=document.createElement("div");d.dataset.i=i;d.textContent=l.text||"…";box.append(d)});sync()}function sync(){if(!lines.length||audio.hidden)return;let n=-1;lines.forEach((l,i)=>{if(l.time<=audio.currentTime)n=i});$("lyricsDisplay").querySelectorAll("[data-i]").forEach((e,i)=>e.classList.toggle("active",i===n))}$("showLyrics").onclick=show;$("lyricsInput").addEventListener("change",async e=>{const f=e.target.files[0];if(f){$("lyricsName").textContent=f.name;$("lyricsText").value=await f.text();show()}});audio.addEventListener("timeupdate",sync);$("startCamera").onclick=async()=>{const s=$("cameraStatus");if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){s.textContent="Kamerazugriff nicht verfügbar. Bitte GREEN KARAOKE über eine HTTPS-Adresse in Safari öffnen; die Koder-Vorschau unterstützt den Kamerazugriff möglicherweise nicht.";return}if(stream){s.textContent="Frontkamera ist bereits aktiv.";return}try{s.textContent="Kamerazugriff wird angefragt …";stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"user"},width:{ideal:1280},height:{ideal:720}}});$("cameraPreview").srcObject=stream;await $("cameraPreview").play().catch(()=>{});s.textContent="Frontkamera aktiv. Das Mikrofon wird erst beim Start der Aufnahme angefragt."}catch(err){stream=null;s.textContent="Kamera konnte nicht gestartet werden: "+(err.name||"Fehler")+" – "+(err.message||"Bitte Berechtigung prüfen.")}};$("stopCamera").onclick=()=>{if(stream)stream.getTracks().forEach(t=>t.stop());if(micStream)micStream.getTracks().forEach(t=>t.stop());stream=null;if(micStream)micStream.getTracks().forEach(t=>t.stop());micStream=null;$("cameraPreview").srcObject=null;$("cameraStatus").textContent="Kamera gestoppt."};
function startLocalOrYoutube(){if(!audio.hidden&&audio.src){audio.play().then(()=>{$("karaokeStatus").textContent="Lokale Musik läuft."}).catch(e=>$("karaokeStatus").textContent="Wiedergabe nicht möglich: "+e.message);return}if(ytVideoId&&ytPlayer){const src=ytPlayer.src;ytPlayer.src=src+(src.includes("?")?"&":"?")+"autoplay=1";$("karaokeStatus").textContent="YouTube-Wiedergabe gestartet. Liedtext mit LRC-Zeitmarken wird synchron angezeigt.";return}if(!video.hidden&&video.src){video.play().then(()=>$("karaokeStatus").textContent="Video läuft.").catch(e=>$("karaokeStatus").textContent="Wiedergabe nicht möglich: "+e.message);return}$("karaokeStatus").textContent="Bitte zuerst einen YouTube-Link erkennen oder eine lokale Audiodatei auswählen."}
$("karaokeStart").onclick=()=>{startLocalOrYoutube();if(lines.length&&audio.src)sync()};
$("karaokePause").onclick=()=>{audio.pause();video.pause();if(ytPlayer){const f=ytPlayer;f.contentWindow.postMessage(JSON.stringify({event:"command",func:"pauseVideo",args:[]}),"*")}$("karaokeStatus").textContent="Wiedergabe pausiert."};
$("recordStart").onclick=async()=>{
 if(!stream){$("recordStatus").textContent="Bitte zuerst die Frontkamera starten.";return}
 if(!window.MediaRecorder){$("recordStatus").textContent="Diese Koder-Vorschau unterstützt keine stabile Videoaufnahme. Bitte später in Safari über HTTPS testen.";return}
 try{
  $("recordStatus").textContent="Mikrofon wird vorbereitet …";
  // Use a simple audio request for better compatibility with iOS WebKit/Koder.
  micStream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
  const videoTracks=stream.getVideoTracks();
  const audioTracks=micStream.getAudioTracks();
  if(!videoTracks.length||!audioTracks.length)throw new Error("Kamera- oder Mikrofonspur fehlt.");
  const combined=new MediaStream([videoTracks[0],audioTracks[0]]);
  recordedChunks=[];
  let mime="";
  if(MediaRecorder.isTypeSupported){
   const candidates=["video/mp4","video/webm;codecs=vp8,opus","video/webm"];
   mime=candidates.find(t=>MediaRecorder.isTypeSupported(t))||"";
  }
  const options={};
  if(mime)options.mimeType=mime;
  // Conservative bitrates reduce memory pressure on older iPhones and embedded browsers.
  options.videoBitsPerSecond=900000;
  options.audioBitsPerSecond=64000;
  recorder=new MediaRecorder(combined,options);
  recorder.ondataavailable=e=>{if(e.data&&e.data.size)recordedChunks.push(e.data)};
  recorder.onerror=e=>{$("recordStatus").textContent="Aufnahmefehler: "+(e.error?.message||"Bitte erneut versuchen.")};
  recorder.onstop=()=>{
   const blob=new Blob(recordedChunks,{type:recorder.mimeType||"video/mp4"});
   if(recordingUrl)URL.revokeObjectURL(recordingUrl);
   recordingUrl=URL.createObjectURL(blob);
   const a=$("recordDownload");a.href=recordingUrl;
   a.download=blob.type.includes("mp4")?"green-karaoke-aufnahme.mp4":"green-karaoke-aufnahme.webm";
   a.hidden=false;
   $("recordStatus").textContent="Aufnahme bereit. Tippe auf „Aufnahme speichern“.";
   if(micStream)micStream.getTracks().forEach(t=>t.stop());
   micStream=null;
  };
  recorder.start(2000);
  $("recordStart").disabled=true;$("recordStop").disabled=false;
  $("recordStatus").textContent="Aufnahme läuft: Kamera und Mikrofon (reduzierte Qualität für iPhone).";
 }catch(e){
  if(micStream)micStream.getTracks().forEach(t=>t.stop());micStream=null;
  $("recordStatus").textContent="Aufnahme nicht gestartet: "+(e.name||"Fehler")+" – "+(e.message||"Berechtigung oder Browser prüfen.");
 }
};
$("recordStop").onclick=()=>{try{if(recorder&&recorder.state!=="inactive")recorder.stop()}catch(e){$("recordStatus").textContent="Aufnahme konnte nicht beendet werden: "+e.message} $("recordStart").disabled=false;$("recordStop").disabled=true};window.addEventListener("beforeunload",()=>{if(mediaUrl)URL.revokeObjectURL(mediaUrl);if(stream)stream.getTracks().forEach(t=>t.stop());if(micStream)micStream.getTracks().forEach(t=>t.stop())});if("serviceWorker"in navigator&&location.protocol.startsWith("http"))addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))})();