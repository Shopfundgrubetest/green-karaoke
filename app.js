
(()=>{
"use strict";

/*
 * GREEN KARAOKE – Test 0.6.9
 * Kamera + Mikrofon + Liedtext-Overlay + Aufnahme.
 * YouTube-Audio wird nicht direkt abgegriffen: Das Mikrofon nimmt den
 * Ton auf, der aus dem iPhone-Lautsprecher kommt.
 */

const $ = id => document.getElementById(id);
const status = (id, message) => {
  const element = $(id);
  if (element) element.textContent = message;
};
const click = (id, handler) => {
  const element = $(id);
  if (element) element.addEventListener("click", handler);
};
const value = id => $(id)?.value?.trim() || "";
const navigate = url => { window.location.href = url; };

let yt = null;
let ytReady = false;
let videoId = null;
let cameraStream = null;
let micStream = null;
let recorder = null;
let recordingStream = null;
let recordingChunks = [];
let recordingUrl = null;
let lyrics = [];
let lyricsSourceDuration = 0;
let plainLines = [];
let mediaUrl = null;
let animationFrame = null;
let activeLyricIndex = -1;
let lineTimes = [];
let learningSync = false;
let learnedTimes = [];
let autoSyncLookupInProgress = false;
let autoSyncedTrackKey = "";
let isStarting = false;
let selfieSegmenter = null;
let segmentationMask = null;
let segmentationBusy = false;
let lastSegmentationAt = 0;
let personCanvas = null;
let personContext = null;
let maskCanvas = null;
let maskContext = null;
let backgroundSceneStart = 0;
let backgroundSceneIndex = 0;
let backgroundEnabled = true;

const songQuery = () => value("songSearch");
const language = () => value("songLanguage");
const buildQuery = extra =>
  [songQuery(), language() === "all" ? "" : language(), extra]
    .filter(Boolean).join(" ");

function searchYouTube(extra) {
  if (!songQuery()) {
    status("linkStatus", "Bitte zuerst Songtitel oder Interpret eingeben.");
    return;
  }
  navigate("https://www.youtube.com/results?search_query=" +
    encodeURIComponent(buildQuery(extra)));
}

click("searchSong", () => searchYouTube("canzone"));
click("searchKaraoke", () => searchYouTube("karaoke version instrumental"));
click("searchInstrumental", () => searchYouTube("instrumental backing track"));
click("searchOther", () => {
  if (!songQuery()) {
    status("linkStatus", "Bitte zuerst Songtitel oder Interpret eingeben.");
    return;
  }
  navigate("https://www.google.com/search?q=" +
    encodeURIComponent(buildQuery("karaoke instrumental")));
});
click("searchLyrics", () => {
  const query = value("lyricsSearch") || songQuery();
  if (!query) {
    status("linkStatus", "Bitte zuerst Titel und Interpret eingeben.");
    return;
  }
  navigate("https://www.google.com/search?q=" +
    encodeURIComponent(query + " Liedtext lyrics"));
});

function extractYouTubeId(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.hostname === "youtu.be") {
      return url.pathname.split("/").filter(Boolean)[0] || null;
    }
    if (url.hostname.includes("youtube.com")) {
      if (url.pathname === "/watch") return url.searchParams.get("v");
      const match = url.pathname.match(/^\/(embed|shorts|live)\/([^/?]+)/);
      return match ? match[2] : null;
    }
  } catch (error) {
    return null;
  }
  return null;
}

function createYouTubePlayer(id) {
  if (!id || !window.YT?.Player) return;

  const host = $("youtubePlayer");
  if (!host) return;
  // Il player YouTube resta nella sezione Musica come sorgente audio e orologio
  // di riproduzione. Non viene mai spostato dentro il palco tropicale.
  host.replaceChildren();

  const frame = document.createElement("div");
  frame.id = "youtubeFrame";
  host.append(frame);

  ytReady = false;
  yt = new YT.Player("youtubeFrame", {
    videoId: id,
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: () => {
        ytReady = true;
        status("karaokeStatus", "YouTube bereit. Suche automatisch nach Liedtext mit Zeitmarken …");
        status("karaokeStatus", "YouTube bereit. Avvia la musica per caricare il testo sincronizzato sulla durata reale del brano.");
      },
      onStateChange: event => {
        syncLyrics();
        // LRCLIB viene interrogato solo quando il player è realmente in riproduzione:
        // in onReady getDuration() può ancora essere 0 e scegliere una versione errata.
        if (event.data === 1 && !lyrics.length) autoLoadSyncedLyrics();
      },
      onError: event => {
        status("karaokeStatus", "YouTube-Fehler. Bitte eine andere Karaoke-Version wählen.");
        console.warn("YouTube Player error:", event.data);
      }
    }
  });
}

function loadYouTube(id) {
  videoId = id;
  status("karaokeStatus", "YouTube-Player wird geladen …");

  if (window.YT?.Player) {
    createYouTubePlayer(id);
    return;
  }

  if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => status("karaokeStatus", "YouTube-Player konnte nicht geladen werden.");
    document.head.append(script);
  }
}

window.onYouTubeIframeAPIReady = () => {
  if (videoId) createYouTubePlayer(videoId);
};

click("openTikTokSearch", () => {
  const query = value("songSearch") || songQuery() || value("lyricsSearch");
  const url = "https://www.tiktok.com/search?q=" + encodeURIComponent(query || "karaoke");
  // Safari iPhone può bloccare window.open anche da alcuni contesti PWA.
  // Navigazione nella stessa scheda: niente popup e inoltro diretto a TikTok.
  status("linkStatus", "Apro TikTok per cercare: " + (query || "karaoke"));
  window.location.assign(url);
});

click("recognizeLink", () => {
  const raw = value("musicLink");
  if (!raw) {
    status("linkStatus", "Bitte zuerst einen Musiklink einfügen.");
    return;
  }

  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("URL");

    const openButton = $("openMusicLink");
    if (openButton) {
      openButton.hidden = false;
      openButton.onclick = () => window.open(url.href, "_blank", "noopener");
    }

    const id = extractYouTubeId(raw);
    if (id) {
      status("linkStatus", "YouTube-Link erkannt.");
      loadYouTube(id);
    } else {
      status("linkStatus", "Link erkannt. Direkte Wiedergabe wird nicht unterstützt.");
    }
  } catch (error) {
    status("linkStatus", "Ungültiger Link. Bitte vollständigen Link einfügen.");
  }
});

function parseLrc(text) {
  const result = [];
  text.split(/\r?\n/).forEach(line => {
    const tags = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    const cleanText = line.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim();

    tags.forEach(tag => {
      const fraction = tag[3] || "0";
      const decimal = Number("0." + fraction);
      result.push({
        time: Number(tag[1]) * 60 + Number(tag[2]) + decimal,
        text: cleanText
      });
    });
  });
  return result.sort((a, b) => a.time - b.time);
}

function normalizeTrackText(text) {
  return String(text || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function trackSearchQuery() {
  return value("lyricsSearch") || songQuery() || ($("audioName")?.textContent || "").replace(/\.[a-z0-9]+$/i, "");
}

async function autoLoadSyncedLyrics() {
  const isRossettoKaraoke = videoId === "jYcZips85XQ";
  const query = isRossettoKaraoke ? "Rossetto e caffe Sal Da Vinci" : trackSearchQuery();
  if (!query || autoSyncLookupInProgress) return false;
  const key = (videoId || query).toLowerCase();
  if (autoSyncedTrackKey === key && lyrics.length) return true;
  autoSyncLookupInProgress = true;
  status("karaokeStatus", "Verifico la durata del brano e cerco il testo sincronizzato corretto …");
  try {
    let results = [];
    const headers = { "X-User-Agent": "GREEN-KARAOKE/0.6.7 (https://github.com/Shopfundgrubetest/green-karaoke)" };
    let targetDuration = currentMusicDuration();

    // YouTube può notificare PLAYING prima che getDuration() sia valorizzato.
    // Attendi brevemente la durata reale: LRCLIB abbina i brani con tolleranza di ±2 s.
    if (isRossettoKaraoke) {
      for (let attempt = 0; attempt < 15 && !(targetDuration > 0); attempt++) {
        await new Promise(resolve => window.setTimeout(resolve, 200));
        targetDuration = currentMusicDuration();
      }
      if (!(targetDuration > 0)) {
        throw new Error("YouTube non ha ancora fornito la durata del video. Avvia nuovamente il brano per riprovare.");
      }
      const params = new URLSearchParams({
        track_name: "Rossetto e caffè",
        artist_name: "Sal Da Vinci",
        duration: String(Math.round(targetDuration))
      });
      const response = await fetch("https://lrclib.net/api/get?" + params.toString(), { headers });
      if (!response.ok) {
        throw new Error(response.status === 404
          ? "Non esiste un testo LRC con durata compatibile con questa precisa versione karaoke. Non carico testi di un'altra registrazione per evitare anticipi."
          : response.status === 429
            ? "Servizio testi temporaneamente limitato. Riprova più tardi."
            : "Non è stato possibile verificare il testo sincronizzato.");
      }
      const exact = await response.json();
      if (normalizeTrackText(exact.trackName) !== "rossetto e caffe" ||
          normalizeTrackText(exact.artistName) !== "sal da vinci" ||
          typeof exact.syncedLyrics !== "string" ||
          parseLrc(exact.syncedLyrics).length < 8 ||
          Math.abs(Number(exact.duration) - targetDuration) > 2) {
        throw new Error("Il testo trovato non supera il controllo di titolo, interprete e durata della registrazione.");
      }
      results = [exact];
    } else {
      const response = await fetch("https://lrclib.net/api/search?q=" + encodeURIComponent(query), { headers });
      if (!response.ok) throw new Error(response.status === 429 ? "Servizio testi temporaneamente limitato. Riprova più tardi." : "Nessun risultato sincronizzato disponibile al momento.");
      results = await response.json();
      if (!Array.isArray(results) || !results.length) throw new Error("Non ho trovato una versione con tempi di sincronizzazione disponibili.");
    }

    const tokens = normalizeTrackText(query).split(/\s+/).filter(token => token.length > 1);
    const candidates = results.filter(item => {
      if (typeof item.syncedLyrics !== "string" || parseLrc(item.syncedLyrics).length < 8) return false;
      if (!isRossettoKaraoke) return true;
      return normalizeTrackText(item.trackName) === "rossetto e caffe" &&
        normalizeTrackText(item.artistName) === "sal da vinci" &&
        Math.abs(Number(item.duration) - targetDuration) <= 2;
    }).map(item => {
      const combined = normalizeTrackText(item.trackName) + " " + normalizeTrackText(item.artistName);
      const overlap = tokens.length ? tokens.filter(token => combined.includes(token)).length / tokens.length : 0;
      const durationDifference = targetDuration > 0 && Number.isFinite(item.duration)
        ? Math.abs(item.duration - targetDuration) : 0;
      return { item, score: overlap + (durationDifference === 0 ? 0.35 : 0) };
    }).sort((x, y) => y.score - x.score);

    if (!candidates.length || (!isRossettoKaraoke && candidates[0].score < 0.25)) {
      throw new Error("Nessuna corrispondenza affidabile con testi sincronizzati trovata.");
    }
    const chosen = candidates[0].item;
    lyricsSourceDuration = Number(chosen.duration) || 0;
    $("lyricsText").value = chosen.syncedLyrics;
    if ($("lyricsName")) $("lyricsName").textContent = "Testo sincronizzato verificato: " + chosen.artistName + " – " + chosen.trackName;
    autoSyncedTrackKey = key;
    renderLyrics();
    status("karaokeStatus", "Testo LRC verificato per titolo, interprete e durata della registrazione.");
    return true;
  } catch (error) {
    status("karaokeStatus", error.message);
    return false;
  } finally {
    autoSyncLookupInProgress = false;
  }
}
function currentMusicTime() {
  if (ytReady && yt?.getCurrentTime) {
    try { return yt.getCurrentTime() || 0; } catch (error) {}
  }
  const audio = $("audioPlayer");
  const video = $("videoPlayer");
  if (audio && !audio.hidden) return audio.currentTime || 0;
  if (video && !video.hidden) return video.currentTime || 0;
  return 0;
}

function currentMusicDuration() {
  if (ytReady && yt?.getDuration) {
    try {
      const duration = yt.getDuration();
      if (Number.isFinite(duration) && duration > 0) return duration;
    } catch (error) {}
  }
  const audio = $("audioPlayer");
  const video = $("videoPlayer");
  if (audio && !audio.hidden && Number.isFinite(audio.duration) && audio.duration > 0) return audio.duration;
  if (video && !video.hidden && Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  return 0;
}

function renderLyrics() {
  const box = $("lyricsDisplay");
  if (!box) return;

  const raw = value("lyricsText");
  lyrics = parseLrc(raw);
  plainLines = lyrics.length ? [] : raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  lineTimes = [];
  if (!lyrics.length && plainLines.length) {
    const saved = loadSavedLineTimes();
    if (saved && saved.length === plainLines.length) lineTimes = saved;
  }
  box.replaceChildren();
  activeLyricIndex = -1;

  if (!raw) {
    box.textContent = "Bitte zuerst einen Liedtext eingeben.";
    status("karaokeStatus", "Bitte Liedtext einfügen.");
    return;
  }

  const rows = lyrics.length ? lyrics.map(line => line.text || "…") : plainLines;
  rows.forEach((line, index) => {
    const row = document.createElement("div");
    row.dataset.index = String(index);
    row.textContent = line;
    box.append(row);
  });

  status("karaokeStatus", lyrics.length
    ? "LRC-Text geladen. Zeilengenaue Synchronisierung aktiv."
    : lineTimes.length
      ? "Gespeicherte Zeilen-Synchronisierung geladen."
      : "Text geladen. Für die genaue Synchronisierung bitte einmal die Zeilenzeiten einlernen.");
  syncLyrics();
  updateSyncControls();
}

click("showLyrics", () => { lyricsSourceDuration = 0; renderLyrics(); updateSyncControls(); autoLoadSyncedLyrics(); });

function syncLyrics() {
  const total = lyrics.length || plainLines.length;
  if (!total) return;

  // Le righe future non vengono mostrate: il testo compare solo quando
  // l'orologio del player raggiunge la relativa marcatura LRC.
  // Nessun ritardo globale aggiunto: il timestamp LRC è già il tempo di avvio.
  const time = currentMusicTime();
  let index = -1;

  if (lyrics.length) {
    for (let i = 0; i < lyrics.length; i++) {
      if (lyrics[i].time <= time) index = i;
      else break;
    }
  } else if (plainLines.length && lineTimes.length === plainLines.length) {
    for (let i = 0; i < lineTimes.length; i++) {
      if (lineTimes[i] <= time) index = i;
      else break;
    }
  } else if (plainLines.length) {
    // Mantiene il comportamento precedente per testo senza marcatori:
    // evidenziazione progressiva distribuita sulla durata del brano.
    const duration = currentMusicDuration();
    const secondsPerLine = duration > 0 ? duration / plainLines.length : 4;
    index = Math.min(plainLines.length - 1,
      Math.floor(time / Math.max(secondsPerLine, 1)));
  }

  const box = $("lyricsDisplay");
  if (!box) return;

  if (index !== activeLyricIndex) {
    activeLyricIndex = index;
    box.querySelectorAll("[data-index]").forEach((row, i) => {
      row.classList.toggle("active", i === index);
    });

    // Non spostare la pagina mentre la canzone scorre: il testo del palco
    // si aggiorna senza forzare lo scroll dell'intera schermata.
  }

  // Mantiene sincronizzato anche il testo sovrapposto alla modalità palco.
  const activeRow = box.querySelector(".active");
  const stageLine = $("stageLyrics");
  if (stageLine) stageLine.textContent = activeRow?.textContent || "";
}
window.setInterval(syncLyrics, 200);

["songSearch", "lyricsSearch"].forEach(id => {
  $(id)?.addEventListener("change", () => {
    autoSyncedTrackKey = "";
    if (ytReady || currentMusicDuration() > 0) autoLoadSyncedLyrics();
  });
});


$("lyricsInput")?.addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    $("lyricsName").textContent = file.name;
    lyricsSourceDuration = 0;
    $("lyricsText").value = await file.text();
    renderLyrics();
  } catch (error) {
    status("karaokeStatus", "Textdatei konnte nicht gelesen werden.");
  }
});

function clearMedia() {
  if (mediaUrl) URL.revokeObjectURL(mediaUrl);
  mediaUrl = null;

  ["audioPlayer", "videoPlayer"].forEach(id => {
    const player = $(id);
    if (!player) return;
    player.pause();
    player.removeAttribute("src");
    player.load();
    player.hidden = true;
  });

  if ($("audioInput")) $("audioInput").value = "";
  if ($("videoInput")) $("videoInput").value = "";
  if ($("audioName")) $("audioName").textContent = "Keine Audiodatei ausgewählt";
  if ($("videoName")) $("videoName").textContent = "Keine Videodatei ausgewählt";
}

function loadLocalMedia(file, isVideo) {
  if (!file) return;
  clearMedia();
  mediaUrl = URL.createObjectURL(file);

  const player = $(isVideo ? "videoPlayer" : "audioPlayer");
  player.src = mediaUrl;
  player.hidden = false;
  player.load();
  player.addEventListener("loadedmetadata", () => autoLoadSyncedLyrics(), { once: true });

  status("fileStatus", "Datei bereit: " + file.name);
  status("mediaDetails",
    file.type + " · " + (file.size / 1048576).toFixed(2) + " MB · Lokal auf diesem Gerät");
}

click("chooseAudio", () => $("audioInput")?.click());
click("chooseVideo", () => $("videoInput")?.click());

$("audioInput")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;
  $("audioName").textContent = file.name;
  loadLocalMedia(file, false);
});
$("videoInput")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;
  $("videoName").textContent = file.name;
  loadLocalMedia(file, true);
});
click("clearMedia", clearMedia);

function ensureCanvas() {
  const preview = $("cameraPreview");
  if (!preview) throw new Error("Kamera-Vorschau fehlt.");

  let canvas = $("karaokeCanvas");
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.id = "karaokeCanvas";
    canvas.className = "camera karaoke-canvas";
    canvas.width = 720;
    canvas.height = 1280;
    preview.insertAdjacentElement("afterend", canvas);
  }
  return canvas;
}

const tropicalScenes = [
  { sky1:"#ffb36c",sky2:"#ef6b53",sea:"#176b78",sand:"#b87549",sun:"#fff0b2",cloud:"#ffe0b8" },
  { sky1:"#f8a6a0",sky2:"#b85c78",sea:"#174e68",sand:"#94634f",sun:"#ffe4a2",cloud:"#ffd1c7" },
  { sky1:"#ffcf82",sky2:"#db7657",sea:"#236b70",sand:"#c18a59",sun:"#fff3c4",cloud:"#ffe6bd" },
  { sky1:"#a98bb8",sky2:"#e97866",sea:"#163e59",sand:"#76505a",sun:"#ffe2a4",cloud:"#eac5d0" }
];

function drawPalm(ctx,x,y,scale,sway) {
  ctx.save();ctx.translate(x,y);ctx.rotate(sway);ctx.scale(scale,scale);
  ctx.strokeStyle="#182e25";ctx.lineWidth=13;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(0,180);ctx.quadraticCurveTo(-18,75,0,-65);ctx.stroke();
  for(let i=0;i<8;i++){const a=(-2.85+i*.39);ctx.beginPath();ctx.lineWidth=7;ctx.moveTo(0,-65);ctx.quadraticCurveTo(Math.cos(a)*115,Math.sin(a)*72-55,Math.cos(a)*220,Math.sin(a)*95-45);ctx.stroke();}
  ctx.restore();
}
function drawTropicalScene(ctx,w,h,now,scene) {
  const p=tropicalScenes[scene%tropicalScenes.length], phase=(now/1000);
  const sky=ctx.createLinearGradient(0,0,0,h*.66);sky.addColorStop(0,p.sky1);sky.addColorStop(1,p.sky2);
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const sunX=w*(.68+.035*Math.sin(phase*.08)),sunY=h*.39;
  const glow=ctx.createRadialGradient(sunX,sunY,5,sunX,sunY,w*.3);glow.addColorStop(0,"rgba(255,238,180,.48)");glow.addColorStop(1,"rgba(255,200,120,0)");
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h*.75);
  ctx.fillStyle=p.sun;ctx.beginPath();ctx.arc(sunX,sunY,w*.065,0,Math.PI*2);ctx.fill();
  for(let i=0;i<5;i++){const cx=((i*177+phase*5)% (w+180))-80,cy=h*(.17+(i%3)*.075);ctx.fillStyle="rgba(255,235,213,.19)";ctx.beginPath();ctx.ellipse(cx,cy,65,12,0,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle="#283c42";ctx.beginPath();ctx.moveTo(0,h*.52);ctx.quadraticCurveTo(w*.18,h*.43,w*.35,h*.52);ctx.lineTo(w*.48,h*.55);ctx.lineTo(0,h*.58);ctx.fill();
  ctx.fillStyle=p.sea;ctx.fillRect(0,h*.53,w,h*.29);
  for(let i=0;i<13;i++){const y=h*(.55+i*.019),shift=(phase*24+i*37)%(w+100)-50;ctx.strokeStyle="rgba(255,218,166,"+(.12+i*.009)+")";ctx.lineWidth=2+(i%3);ctx.beginPath();ctx.moveTo(shift,y);ctx.quadraticCurveTo(shift+35,y-5,shift+85,y);ctx.stroke();}
  const reflection=ctx.createLinearGradient(sunX,h*.53,sunX,h*.83);reflection.addColorStop(0,"rgba(255,232,162,.8)");reflection.addColorStop(1,"rgba(255,174,94,0)");
  ctx.fillStyle=reflection;ctx.fillRect(sunX-w*.075,h*.53,w*.15,h*.3);
  ctx.fillStyle=p.sand;ctx.beginPath();ctx.moveTo(0,h*.82);ctx.quadraticCurveTo(w*.45,h*.76,w,h*.84);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.fill();
  ctx.strokeStyle="rgba(255,232,205,.62)";ctx.lineWidth=4;
  for(let i=0;i<3;i++){const y=h*(.83+i*.035);ctx.beginPath();ctx.moveTo(0,y+Math.sin(phase+i)*3);ctx.quadraticCurveTo(w*.5,y-9+Math.sin(phase*.8+i)*4,w,y+Math.cos(phase+i)*3);ctx.stroke();}
  drawPalm(ctx,-15,h*.39,1.0,.045*Math.sin(phase*.7));
  drawPalm(ctx,w+22,h*.52,.56,-.05*Math.sin(phase*.6+1));
}
function drawPortraitCover(ctx,source,w,h,mirror=true) {
  const sw=source.videoWidth||source.naturalWidth||source.width;
  const sh=source.videoHeight||source.naturalHeight||source.height;
  if(!sw||!sh)return;
  const targetRatio=w/h,sourceRatio=sw/sh;
  let sx=0,sy=0,cw=sw,ch=sh;
  if(sourceRatio>targetRatio){cw=sh*targetRatio;sx=(sw-cw)/2;}
  else{ch=sw/targetRatio;sy=(sh-ch)/2;}
  ctx.save();
  if(mirror){ctx.translate(w,0);ctx.scale(-1,1);}
  ctx.drawImage(source,sx,sy,cw,ch,0,0,w,h);
  ctx.restore();
}
function renderCompositedFrame(now) {
  const canvas=$("karaokeCanvas"),bg=$("tropicalStageCanvas"),preview=$("cameraPreview");
  if(!canvas||!preview||!cameraStream)return;
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  if(backgroundEnabled){
    const elapsed=(now-backgroundSceneStart)/1000, next=Math.floor(elapsed/18)%tropicalScenes.length;
    if(next!==backgroundSceneIndex){backgroundSceneIndex=next;status("backgroundStatus","Szene "+(next+1)+" von 4 – der tropische Hintergrund wechselt automaticamente.");}
    if(bg){const bgctx=bg.getContext("2d");drawTropicalScene(bgctx,bg.width,bg.height,now,backgroundSceneIndex);}
    if(segmentationMask&&personCanvas){
      // MediaPipe fornisce una maschera in scala di grigi (RGB), ma Safari
      // non sempre la espone con alpha trasparente. Convertiamo il canale
      // di luminosità in alpha prima di applicare destination-in.
      if(!maskCanvas){
        maskCanvas=document.createElement("canvas");
        maskCanvas.width=w;maskCanvas.height=h;
        maskContext=maskCanvas.getContext("2d",{willReadFrequently:true});
      }
      maskContext.clearRect(0,0,w,h);
      // Ripristino del metodo usato nella versione storica del progetto:
      // stessa trasformazione/crop per immagine e maschera, poi alpha morbido.
      // La maschera ha la stessa geometria della sorgente camera (16:9);
      // non va stirata sul canvas verticale.
      drawPortraitCover(maskContext,segmentationMask,w,h,true);
      try {
        const frame=maskContext.getImageData(0,0,w,h);
        const pixels=frame.data;
        let alphaTotal=0;
        for(let i=0;i<pixels.length;i+=4){
          const confidence=(pixels[i]+pixels[i+1]+pixels[i+2])/(3*255);
          let alpha=Math.max(0,Math.min(1,(confidence-0.12)/0.48));
          alpha=alpha*alpha*(3-2*alpha);
          const a=Math.round(alpha*255);
          pixels[i]=255;pixels[i+1]=255;pixels[i+2]=255;pixels[i+3]=a;
          alphaTotal+=a;
        }
        maskContext.putImageData(frame,0,0);
        const averageAlpha=alphaTotal/(w*h);
        if(averageAlpha<18){
          // Nessun soggetto affidabile: mostra la camera intera anziché
          // una sagoma scura/invisibile.
          drawPortraitCover(ctx,preview,w,h,true);
          status("backgroundStatus","Rilevamento persona non stabile: volto mostrato dalla fotocamera.");
        } else {
          personContext.clearRect(0,0,w,h);
          drawPortraitCover(personContext,preview,w,h,true);
          personContext.globalCompositeOperation="destination-in";
          personContext.drawImage(maskCanvas,0,0,w,h);
          personContext.globalCompositeOperation="source-over";
          ctx.drawImage(personCanvas,0,0,w,h);
        }
      } catch(maskError) {
        personContext.globalCompositeOperation="source-over";
        drawPortraitCover(ctx,preview,w,h,true);
        status("backgroundStatus","Ritaglio automatico non disponibile su questo iPhone: volto mantenuto visibile.");
      }
    } else {
      // Prima della prima maschera, mostra il volto in primo piano.
      drawPortraitCover(ctx,preview,w,h,true);
    }
  } else {
    if(bg){const bgctx=bg.getContext("2d");bgctx.clearRect(0,0,bg.width,bg.height);bgctx.fillStyle="#07120e";bgctx.fillRect(0,0,bg.width,bg.height);}
    drawPortraitCover(ctx,preview,w,h,true);
  }
}
function drawKaraokeFrame(now=performance.now()) {
  if(!cameraStream)return;
  renderCompositedFrame(now);
  if(backgroundEnabled&&selfieSegmenter&&!segmentationBusy&&now-lastSegmentationAt>90){
    segmentationBusy=true;lastSegmentationAt=now;
    selfieSegmenter.send({image:$("cameraPreview")}).catch(error=>{status("backgroundStatus","Ritaglio automatico non disponibile: "+error.message);}).finally(()=>{segmentationBusy=false;});
  }
  animationFrame=requestAnimationFrame(drawKaraokeFrame);
}
async function prepareTropicalBackground() {
  backgroundEnabled=$("tropicalBackground")?.checked!==false;
  if(!backgroundEnabled){status("backgroundStatus","Sfondo originale della fotocamera attivo.");return;}
  if(!window.SelfieSegmentation){
    await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/selfie_segmentation.js";s.onload=resolve;s.onerror=()=>reject(new Error("Libreria di ritaglio non caricata."));document.head.append(s);});
  }
  if(!selfieSegmenter){
    selfieSegmenter=new SelfieSegmentation({locateFile:file=>"https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/"+file});
    // Il modello generalista segue meglio una persona in primo piano in formato verticale.
    selfieSegmenter.setOptions({modelSelection:0});
    selfieSegmenter.onResults(results=>{
      // Usa direttamente la maschera alpha nativa di MediaPipe.
      // Evita la conversione RGB->alpha che produceva trasparenze e bande sul soggetto.
      segmentationMask=results.segmentationMask||null;
    });
  }
  if(!personCanvas){personCanvas=document.createElement("canvas");personCanvas.width=720;personCanvas.height=1280;personContext=personCanvas.getContext("2d");}
  if(!maskCanvas){maskCanvas=document.createElement("canvas");maskCanvas.width=720;maskCanvas.height=1280;maskContext=maskCanvas.getContext("2d",{willReadFrequently:true});}
  backgroundSceneStart=performance.now();backgroundSceneIndex=0;
  status("backgroundStatus","Ritaglio persona pronto. Quattro scene tropicali animate si alterneranno ogni 18 secondi.");
}
$("tropicalBackground")?.addEventListener("change",async event=>{
  backgroundEnabled=event.target.checked;
  if(backgroundEnabled&&cameraStream){try{await prepareTropicalBackground();}catch(error){status("backgroundStatus","Sfondo animato con ritaglio non disponibile: "+error.message);}}
  else status("backgroundStatus",backgroundEnabled?"Sfondo tropicale attivo al prossimo avvio camera.":"Sfondo originale della fotocamera attivo.");
});

async function startCamera() {
  if (cameraStream) {
    status("cameraStatus", "Kamera ist bereits aktiv.");
    return true;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    status("cameraStatus", "Kamerazugriff benötigt HTTPS und Safari.");
    return false;
  }

  try {
    status("cameraStatus", "Kamera und Mikrofon werden angefragt …");
    // Acquisizione audio/video in un'unica sessione: su iPhone Safari
    // mantiene la traccia microfono associata alla sessione della fotocamera.
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true
      },
      video: {
        facingMode: { ideal: "user" },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    });
    micStream = cameraStream;
    const liveMic = micStream.getAudioTracks().find(track => track.readyState === "live");
    if (!liveMic) throw new Error("iPhone ha avviato la fotocamera ma non ha fornito l'audio del microfono.");
    liveMic.enabled = true;
    const preview = $("cameraPreview");
    preview.srcObject = cameraStream;
    preview.hidden = false;
    await preview.play();

    ensureCanvas();
    try {
      await prepareTropicalBackground();
    } catch (backgroundError) {
      backgroundEnabled=false;
      if ($("tropicalBackground")) $("tropicalBackground").checked=false;
      status("backgroundStatus","Sfondo tropicale non inizializzato: "+backgroundError.message+". La videocamera normale resta disponibile.");
    }
    if (animationFrame) cancelAnimationFrame(animationFrame);
    drawKaraokeFrame();

    status("cameraStatus",
      "Frontkamera und Mikrofon bereit. Du kannst jetzt START drücken.");
    return true;
  } catch (error) {
    if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
    status("cameraStatus", "Zugriff nicht möglich: " + error.message);
    return false;
  }
}
click("startCamera", startCamera);

function songSyncKey() {
  return "green-karaoke-sync:" + (videoId || songQuery() || $("audioName")?.textContent || "default");
}

function loadSavedLineTimes() {
  try {
    const parsed = JSON.parse(localStorage.getItem(songSyncKey()) || "null");
    return Array.isArray(parsed) && parsed.every(Number.isFinite) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function updateSyncControls() {
  const mark = $("syncMarkLine");
  const save = $("syncSave");
  const start = $("syncLearnStart");
  if (mark) mark.disabled = !learningSync;
  if (save) save.disabled = !learningSync || learnedTimes.length !== plainLines.length;
  if (start) start.disabled = !(plainLines.length || lyrics.length);
  if (mark) mark.textContent = learningSync
    ? "Segna riga " + Math.min(learnedTimes.length + 1, plainLines.length) + " di " + plainLines.length
    : "Segna prossima riga";
}

click("syncLearnStart", () => {
  // Per la versione karaoke specifica, consenti di sostituire i tempi LRC
  // della registrazione originale con tempi rilevati direttamente sul player scelto.
  if (lyrics.length) {
    plainLines = lyrics.map(line => line.text).filter(Boolean);
    lyrics = [];
    $("lyricsText").value = plainLines.join("\n");
    renderLyrics();
  }
  if (!plainLines.length) {
    status("syncStatus", "Inserisci o carica prima il testo del brano.");
    return;
  }
  learnedTimes = [];
  learningSync = true;
  lineTimes = [];
  activeLyricIndex = -1;
  if (!startMusic()) {
    learningSync = false;
    updateSyncControls();
    status("syncStatus", "Prima carica e riconosci un brano YouTube oppure scegli una traccia locale.");
    return;
  }
  updateSyncControls();
  status("syncStatus", "Sincronizzazione personalizzata avviata. Tocca «Segna prossima riga» esattamente quando senti iniziare ogni frase.");
});

click("syncMarkLine", () => {
  if (!learningSync) return;
  const now = currentMusicTime();
  if (learnedTimes.length && now <= learnedTimes[learnedTimes.length - 1]) {
    status("syncStatus", "Il tempo deve essere successivo alla riga precedente.");
    return;
  }
  learnedTimes.push(now);
  updateSyncControls();
  status("syncStatus", "Segnata riga " + learnedTimes.length + " di " + plainLines.length + ".");
  if (learnedTimes.length === plainLines.length) {
    status("syncStatus", "Tutte le righe segnate. Premi «Salva sincronizzazione».");
  }
});

click("syncSave", () => {
  if (!learningSync || learnedTimes.length !== plainLines.length) return;
  try {
    localStorage.setItem(songSyncKey(), JSON.stringify(learnedTimes));
    lineTimes = [...learnedTimes];
    learningSync = false;
    activeLyricIndex = -1;
    updateSyncControls();
    syncLyrics();
    status("syncStatus", "Sincronizzazione salvata su questo iPhone. Ora puoi riavviare il brano e cantare seguendo il testo.");
    status("karaokeStatus", "Sincronizzazione personalizzata pronta.");
  } catch (error) {
    status("syncStatus", "Non è stato possibile salvare la sincronizzazione su questo dispositivo.");
  }
});

function startMusic() {
  const audio = $("audioPlayer");
  const video = $("videoPlayer");

  if (audio && !audio.hidden && audio.src) {
    audio.play();
    return true;
  }
  if (video && !video.hidden && video.src) {
    video.play();
    return true;
  }
  if (ytReady && yt) {
    yt.playVideo();
    return true;
  }
  return false;
}

function pauseMusic() {
  $("audioPlayer")?.pause();
  $("videoPlayer")?.pause();
  if (ytReady && yt) yt.pauseVideo();
}

function stopRecorder() {
  if (recorder && recorder.state !== "inactive") recorder.stop();
  const startButton = $("recordStart");
  const stopButton = $("recordStop");
  if (startButton) startButton.disabled = false;
  if (stopButton) stopButton.disabled = true;
}

async function ensureMicrophone() {
  if (micStream?.getAudioTracks().some(track => track.readyState === "live" && track.enabled)) return true;
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Mikrofonzugriff wird von diesem Browser nicht unterstützt. Bitte Safari über HTTPS verwenden.");
  }
  status("recordStatus", "Bitte den Mikrofonzugriff erlauben …");
  micStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    video: false
  });
  const track = micStream.getAudioTracks()[0];
  if (!track) throw new Error("Es wurde keine Mikrofonspur bereitgestellt.");
  track.enabled = true;
  status("recordStatus", "Mikrofon freigegeben: " + (track.label || "Audioeingang") + ".");
  return true;
}

function makeRecordingStream() {
  const canvas = $("karaokeCanvas");
  if (!canvas?.captureStream) throw new Error("Canvas-Aufnahme wird von diesem Browser nicht unterstützt.");
  if (!cameraStream) throw new Error("Bitte zuerst die Frontkamera starten.");
  const audioTracks = micStream?.getAudioTracks().filter(track => track.readyState === "live" && track.enabled) || [];
  if (!audioTracks.length) throw new Error("Mikrofonspur fehlt. Bitte Aufnahme erneut starten und Mikrofon erlauben.");

  const canvasStream = canvas.captureStream(30);
  const videoTracks = canvasStream.getVideoTracks();
  if (!videoTracks.length) throw new Error("Kameravideo fehlt.");
  return new MediaStream([...videoTracks, ...audioTracks]);
}

function startRecording() {
  if (!window.MediaRecorder) {
    throw new Error("Videoaufnahme wird von diesem Browser nicht unterstützt.");
  }
  if (recorder && recorder.state !== "inactive") {
    throw new Error("Eine Aufnahme läuft bereits.");
  }
  // YouTube resta la sorgente musicale. Il canvas registra il palco e il
  // microfono cattura voce e musica riprodotta dall'altoparlante dell'iPhone.
  recordingStream = makeRecordingStream();
  recordingChunks = [];

  const supportedTypes = [
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm"
  ];
  const mimeType = supportedTypes.find(type =>
    typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(type));
  const options = mimeType
    ? { mimeType, videoBitsPerSecond: 1400000, audioBitsPerSecond: 128000 }
    : { videoBitsPerSecond: 1400000, audioBitsPerSecond: 128000 };

  recorder = new MediaRecorder(recordingStream, options);

  recorder.ondataavailable = event => {
    if (event.data && event.data.size > 0) recordingChunks.push(event.data);
  };

  recorder.onerror = event => {
    status("recordStatus", "Aufnahmefehler: " + (event.error?.message || "Unbekannt"));
  };

  recorder.onstop = () => {
    const type = recorder.mimeType || recordingChunks[0]?.type || "video/mp4";
    const blob = new Blob(recordingChunks, { type });

    if (!blob.size) {
      status("recordStatus", "Die Aufnahme ist leer. Bitte erneut versuchen.");
      return;
    }

    if (recordingUrl) URL.revokeObjectURL(recordingUrl);
    recordingUrl = URL.createObjectURL(blob);

    const download = $("recordDownload");
    download.href = recordingUrl;
    download.download = type.includes("mp4")
      ? "green-karaoke.mp4"
      : "green-karaoke.webm";
    download.hidden = false;
    const exportButton = $("recordExport");
    if (exportButton) exportButton.hidden = false;
    const stageExportButton = $("stageRecordExport");
    if (stageExportButton) stageExportButton.hidden = false;

    status("recordStatus",
      "Aufnahme fertig. Tippe auf „In Fotos auf dem iPhone speichern“ und wähle im iOS-Menü „Video sichern“ oder „In Fotos sichern“, falls angeboten.");

    if (recordingStream) {
      recordingStream.getVideoTracks().forEach(track => track.stop());
      recordingStream = null;
    }
    const startButton = $("recordStart");
    const stopButton = $("recordStop");
    if (startButton) startButton.disabled = false;
    if (stopButton) stopButton.disabled = true;
  };

  recorder.start(1000);
  if ($("recordStart")) $("recordStart").disabled = true;
  if ($("recordStop")) $("recordStop").disabled = false;
  status("recordStatus", "Aufnahme läuft: Kameravideo und Mikrofon. Audio-Track: " + (recordingStream.getAudioTracks()[0]?.label || "Mikrofon aktiv") + ".");
}

async function focusLyricsForSinging() {
  const lyricsBox = $("lyricsDisplay");
  if (!lyricsBox) return;
  if (!$("lyricsText")?.value.trim()) {
    status("karaokeStatus", "Prima inserisci o carica il testo del brano: poi premi START per cantare seguendo la riga verde.");
  }
  lyricsBox.scrollIntoView({ behavior: "smooth", block: "start" });
  lyricsBox.classList.add("singing-focus");
  window.setTimeout(() => lyricsBox.classList.remove("singing-focus"), 1800);
}

function startKaraokeRecording() {
  if (isStarting) return;
  isStarting = true;

  try {
    if (!cameraStream) {
      status("recordStatus", "Bitte zuerst Frontkamera starten.");
      return;
    }

    if (!micStream?.getAudioTracks().some(track => track.readyState === "live" && track.enabled)) {
      throw new Error("Bitte zuerst Frontkamera starten und den Mikrofonzugriff erlauben.");
    }
    if (ytReady) focusLyricsForSinging();

    // Registra il palco (persona, sfondo tropicale e testo) e il microfono.
    // Con YouTube, la musica viene acquisita acusticamente dall'altoparlante.
    startRecording();
    if (!startMusic()) {
      stopRecorder();
      status("karaokeStatus", ytReady
        ? "YouTube non è ancora pronto. Attendi il caricamento del brano e riprova."
        : "Bitte zuerst eine Audiodatei auswählen.");
      return;
    }
    status("karaokeStatus", ytReady
      ? "Registrazione videoclip avviata: immagine, sfondo tropicale, testo sincronizzato, musica dall'altoparlante e voce."
      : "Karaoke und Videoaufnahme laufen zusammen.");
  } catch (error) {
    stopRecorder();
    status("recordStatus", "Aufnahme nicht möglich: " + error.message);
  } finally {
    isStarting = false;
  }
}

click("karaokeStart", startKaraokeRecording);
click("recordStart", () => {
  try {
    if (!micStream?.getAudioTracks().some(track => track.readyState === "live" && track.enabled)) {
      throw new Error("Bitte zuerst Frontkamera starten und den Mikrofonzugriff erlauben.");
    }
    if (ytReady) focusLyricsForSinging();
    startRecording();
    if (!startMusic()) status("karaokeStatus", "Aufnahme läuft. Musik noch nicht gestartet.");
    else status("recordStatus", ytReady
      ? "Videoclip in registrazione: lascia il volume dell'iPhone udibile dal microfono per includere la musica."
      : "Registrazione video e audio avviata.");
  } catch (error) {
    status("recordStatus", "Aufnahme nicht möglich: " + error.message);
  }
});
click("stagePauseMusic", () => {
  pauseMusic();
  status("karaokeStatus", "Musica in pausa. Il testo riprende seguendo il tempo quando premi START.");
});
click("stageRecordHelp", () => {
  status("recordStatus", "Premi REGISTRA o START per registrare il palco, lo sfondo tropicale, il testo sincronizzato e il microfono. Con YouTube, usa l'altoparlante dell'iPhone e tieni il volume udibile dal microfono; evita cuffie o Bluetooth se vuoi registrare anche la musica.");
});
async function exportRecordingToPhotos() {
  if (!recordingUrl || !recordingChunks.length) {
    status("recordStatus", "Nessuna registrazione pronta. Prima termina la registrazione del video.");
    return;
  }
  const type = recorder?.mimeType || recordingChunks[0]?.type || "video/mp4";
  const extension = type.includes("mp4") ? "mp4" : type.includes("quicktime") ? "mov" : "webm";
  const blob = new Blob(recordingChunks, { type });
  const file = new File([blob], "green-karaoke." + extension, { type, lastModified: Date.now() });
  try {
    if (typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "GREEN KARAOKE" });
      status("recordStatus", "Condivisione aperta. Nel menu iPhone scegli «Salva video» per inserirlo in Foto.");
      return;
    }
    const link = $("recordDownload");
    if (link) {
      link.href = recordingUrl;
      link.download = "green-karaoke." + extension;
      link.hidden = false;
      status("recordStatus", "Condivisione diretta non disponibile. Apri il file scaricato e usa Condividi > Salva video.");
      link.click();
    } else {
      status("recordStatus", "Esportazione non disponibile in questo browser. Il video resta pronto: riprova con Safari.");
    }
  } catch (error) {
    if (error?.name === "AbortError") {
      status("recordStatus", "Condivisione annullata. Il video è ancora pronto: premi di nuovo SALVA IN FOTO.");
    } else {
      status("recordStatus", "Esportazione non riuscita: " + (error?.message || "errore iOS") + ". Il video resta pronto per un nuovo tentativo.");
    }
  }
}
click("stageRecordExport", exportRecordingToPhotos);
click("recordExport", exportRecordingToPhotos);
click("recordStop", stopRecorder);
click("stageStartMusic",()=>{
  if(!startMusic()){status("karaokeStatus","Il videoclip non è pronto: attendi il caricamento di YouTube.");return;}
  $("stageStartMusic").hidden=true;
  status("karaokeStatus","Videoclip in riproduzione. La tua voce e la scena tropicale sono visibili sul palco.");
});
click("enterStageMode",()=>{
  if(!ytReady){status("karaokeStatus","Prima riconosci e carica il videoclip YouTube.");return;}
  if(!cameraStream){status("cameraStatus","Prima avvia la fotocamera e il microfono.");return;}
  document.body.classList.add("stage-fullscreen");
  $("exitStageMode").hidden=false;
  $("enterStageMode").hidden=true;
  $("stageStartMusic").hidden=false;
  status("karaokeStatus","Modalità palco attiva. Avvia il videoclip e la registrazione schermo iPhone.");
});
click("exitStageMode",()=>{
  document.body.classList.remove("stage-fullscreen");
  $("exitStageMode").hidden=true;
  $("enterStageMode").hidden=false;
  $("stageStartMusic").hidden=true;
});

click("karaokePause", () => {
  pauseMusic();
  if (recorder && recorder.state === "recording") recorder.pause();
  status("karaokeStatus", "Wiedergabe pausiert.");
});
click("stopCamera", () => {
  stopRecorder();
  pauseMusic();

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  if (micStream) {
    micStream.getTracks().forEach(track => track.stop());
    micStream = null;
  }
  if (recordingStream) {
    recordingStream.getTracks().forEach(track => track.stop());
    recordingStream = null;
  }
  if (animationFrame) cancelAnimationFrame(animationFrame);
  segmentationMask=null;

  const preview = $("cameraPreview");
  if (preview) {
    preview.pause();
    preview.srcObject = null;
    preview.hidden = false;
  }

  $("karaokeCanvas")?.remove();
  status("cameraStatus", "Kamera gestoppt.");
});

window.addEventListener("beforeunload", () => {
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  if (micStream) micStream.getTracks().forEach(track => track.stop());
  if (recordingStream) recordingStream.getTracks().forEach(track => track.stop());
  if (mediaUrl) URL.revokeObjectURL(mediaUrl);
  if (recordingUrl) URL.revokeObjectURL(recordingUrl);
  if (animationFrame) cancelAnimationFrame(animationFrame);
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.warn("Service Worker:", error);
    });
  });
}
})();
