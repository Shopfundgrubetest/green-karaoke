
(()=>{
"use strict";

/*
 * GREEN KARAOKE – Test 0.5.3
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
        autoLoadSyncedLyrics();
      },
      onStateChange: event => { syncLyrics(); if (event.data === 1 && !lyrics.length) autoLoadSyncedLyrics(); },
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
  const query = trackSearchQuery();
  if (!query || autoSyncLookupInProgress) return false;
  const key = (videoId || query).toLowerCase();
  if (autoSyncedTrackKey === key && lyrics.length) return true;
  autoSyncLookupInProgress = true;
  status("karaokeStatus", "Cerco automaticamente un testo sincronizzato …");
  try {
    const response = await fetch("https://lrclib.net/api/search?q=" + encodeURIComponent(query), {
      headers: { "X-User-Agent": "GREEN-KARAOKE/0.5.2 (https://github.com/Shopfundgrubetest/green-karaoke)" }
    });
    if (!response.ok) throw new Error(response.status === 429 ? "Servizio testi temporaneamente limitato. Riprova più tardi." : "Nessun risultato sincronizzato disponibile al momento.");
    const results = await response.json();
    if (!Array.isArray(results) || !results.length) throw new Error("Non ho trovato una versione con tempi di sincronizzazione per questo brano.");
    const tokens = normalizeTrackText(query).split(/\s+/).filter(token => token.length > 1);
    const duration = currentMusicDuration();
    const candidates = results.filter(item => typeof item.syncedLyrics === "string" && parseLrc(item.syncedLyrics).length > 0).map(item => {
      const track = normalizeTrackText(item.trackName);
      const combined = track + " " + normalizeTrackText(item.artistName);
      const overlap = tokens.length ? tokens.filter(token => combined.includes(token)).length / tokens.length : 0;
      const exact = track && normalizeTrackText(query).includes(track) ? 0.35 : 0;
      const durationScore = duration > 0 && Number.isFinite(item.duration) ? Math.max(0, 0.25 - Math.abs(item.duration - duration) * 0.04) : 0;
      return { item, score: overlap + exact + durationScore };
    }).sort((x, y) => y.score - x.score);
    if (!candidates.length || candidates[0].score < 0.25) throw new Error("Nessuna corrispondenza affidabile con testi sincronizzati trovata.");
    const chosen = candidates[0].item;
    const timed = parseLrc(chosen.syncedLyrics);
    if (!timed.length) throw new Error("Il testo trovato non contiene tempi utilizzabili.");
    $("lyricsText").value = chosen.syncedLyrics;
    if ($("lyricsName")) $("lyricsName").textContent = "Testo sincronizzato: " + chosen.artistName + " – " + chosen.trackName;
    autoSyncedTrackKey = key;
    renderLyrics();
    status("karaokeStatus", "Testo sincronizzato trovato automaticamente: " + chosen.artistName + " – " + chosen.trackName + ".");
    return true;
  } catch (error) {
    status("karaokeStatus", error.message + " Il testo normale può essere visualizzato, ma non avrà tempi precisi.");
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

click("showLyrics", () => { renderLyrics(); updateSyncControls(); autoLoadSyncedLyrics(); });

function syncLyrics() {
  const total = lyrics.length || plainLines.length;
  if (!total) return;

  const playbackTime = currentMusicTime();
  // Le righe LRC risultavano circa un secondo in anticipo rispetto all'audio.
  // Ritardiamo la comparsa del testo di 2,0 s: un secondo aggiuntivo dopo il feedback di prova.
  const LYRICS_SYNC_DELAY_SECONDS = 2.0;
  const time = Math.max(0, playbackTime - LYRICS_SYNC_DELAY_SECONDS);
  let index = -1;

  if (lyrics.length) {
    for (let i = 0; i < lyrics.length; i++) {
      if (lyrics[i].time <= time) index = i;
      else break;
    }
  } else if (plainLines.length && lineTimes.length === plainLines.length) {
    // Tempi appresi: sincronizzazione personalizzata per questo brano.
    for (let i = 0; i < lineTimes.length; i++) {
      if (lineTimes[i] <= time) index = i;
      else break;
    }
  } else if (plainLines.length) {
    // Fallback karaoke sempre attivo: evidenziazione verde e scorrimento
    // proporzionati alla durata reale del brano, anche prima dell'apprendimento.
    const duration = currentMusicDuration();
    const secondsPerLine = duration > 0 ? duration / plainLines.length : 4;
    index = Math.min(plainLines.length - 1,
      Math.floor(time / Math.max(secondsPerLine, 1)));
  }

  if (index === activeLyricIndex) return;
  activeLyricIndex = index;

  const box = $("lyricsDisplay");
  if (!box) return;
  box.querySelectorAll("[data-index]").forEach((row, i) => {
    row.classList.toggle("active", i === index);
  });

  const active = box.querySelector(".active");
  if (active) active.scrollIntoView({ block: "center", behavior: "smooth" });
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

function drawKaraokeFrame() {
  const canvas = $("karaokeCanvas");
  const preview = $("cameraPreview");
  if (!canvas || !preview || !cameraStream) return;

  const context = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;

  // Solo immagine della fotocamera: il testo resta in un'unica area,
  // lyricsDisplay. Il player YouTube incorporato rimane invariato.
  context.save();
  context.translate(width, 0);
  context.scale(-1, 1);
  try {
    context.drawImage(preview, 0, 0, width, height);
  } catch (error) {}
  context.restore();

  animationFrame = requestAnimationFrame(drawKaraokeFrame);
}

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
  if (start) start.disabled = !plainLines.length || lyrics.length > 0;
  if (mark) mark.textContent = learningSync
    ? "Segna riga " + Math.min(learnedTimes.length + 1, plainLines.length) + " di " + plainLines.length
    : "Segna prossima riga";
}

click("syncLearnStart", () => {
  if (!plainLines.length || lyrics.length) {
    status("syncStatus", "Inserisci prima un testo normale, non un file LRC.");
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
  status("syncStatus", "Brano in riproduzione. Tocca «Segna prossima riga» all'inizio di ogni frase cantata.");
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

    status("recordStatus",
      "Aufnahme fertig. Tippe auf „Aufnahme speichern“ und wähle „In Fotos sichern“, falls angeboten.");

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

async function startKaraokeRecording() {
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
    startRecording();

    if (!startMusic()) {
      stopRecorder();
      status("karaokeStatus",
        "Bitte zuerst einen YouTube-Link erkennen oder eine Audiodatei auswählen.");
      return;
    }

    status("karaokeStatus", "Karaoke und Videoaufnahme laufen zusammen.");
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
    startRecording();
    if (!startMusic()) status("karaokeStatus", "Aufnahme läuft. Musik noch nicht gestartet.");
  } catch (error) {
    status("recordStatus", "Aufnahme nicht möglich: " + error.message);
  }
});
click("recordStop", stopRecorder);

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
