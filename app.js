
(()=>{
"use strict";

/*
 * GREEN KARAOKE – Test 0.2.8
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
let recorder = null;
let recordingStream = null;
let recordingChunks = [];
let recordingUrl = null;
let lyrics = [];
let mediaUrl = null;
let animationFrame = null;
let activeLyricIndex = -1;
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
        status("karaokeStatus", "YouTube bereit. Kamera starten und START drücken.");
      },
      onStateChange: () => syncLyrics(),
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

function renderLyrics() {
  const box = $("lyricsDisplay");
  if (!box) return;

  const raw = value("lyricsText");
  lyrics = parseLrc(raw);
  box.replaceChildren();
  activeLyricIndex = -1;

  if (!raw) {
    box.textContent = "Bitte zuerst einen Liedtext eingeben.";
    status("karaokeStatus", "Bitte Liedtext einfügen.");
    return;
  }

  if (lyrics.length) {
    lyrics.forEach((line, index) => {
      const row = document.createElement("div");
      row.dataset.index = String(index);
      row.textContent = line.text || "…";
      box.append(row);
    });
    status("karaokeStatus", "LRC-Text geladen. Die Zeilen werden mit der Musik synchronisiert.");
    syncLyrics();
    return;
  }

  raw.split(/\r?\n/).forEach(line => {
    const row = document.createElement("div");
    row.textContent = line;
    box.append(row);
  });
  status("karaokeStatus", "Text angezeigt. Für automatische Synchronisierung benötigst du eine LRC-Datei mit Zeitangaben.");
}

click("showLyrics", renderLyrics);

function syncLyrics() {
  if (!lyrics.length) return;

  const time = currentMusicTime();
  let index = -1;
  lyrics.forEach((line, i) => {
    if (line.time <= time) index = i;
  });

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

  context.save();
  context.translate(width, 0);
  context.scale(-1, 1);
  try {
    context.drawImage(preview, 0, 0, width, height);
  } catch (error) {}
  context.restore();

  const rawLines = value("lyricsText").split(/\r?\n/).filter(Boolean);
  let visibleLines = [];

  if (lyrics.length) {
    const start = Math.max(0, activeLyricIndex < 0 ? 0 : activeLyricIndex - 1);
    visibleLines = lyrics.slice(start, start + 3).map(line => line.text);
  } else {
    visibleLines = rawLines.slice(0, 3);
  }

  context.fillStyle = "rgba(0,0,0,0.72)";
  context.fillRect(14, height - 270, width - 28, 250);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "bold 30px -apple-system, BlinkMacSystemFont, Arial, sans-serif";

  visibleLines.forEach((line, index) => {
    const isCurrent = lyrics.length
      ? index === (activeLyricIndex < 0 ? 0 : 1)
      : index === 0;
    context.fillStyle = isCurrent ? "#35e69a" : "#ffffff";
    const text = String(line || "").slice(0, 44);
    context.fillText(text, width / 2, height - 220 + index * 72, width - 56);
  });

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
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      },
      video: {
        facingMode: { ideal: "user" },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    });

    const preview = $("cameraPreview");
    preview.srcObject = cameraStream;
    preview.hidden = false;
    await preview.play();

    ensureCanvas();
    if (animationFrame) cancelAnimationFrame(animationFrame);
    drawKaraokeFrame();

    status("cameraStatus",
      "Frontkamera und Mikrofon bereit. Musik über den iPhone-Lautsprecher abspielen.");
    return true;
  } catch (error) {
    if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
    status("cameraStatus", "Zugriff nicht möglich: " + error.message);
    return false;
  }
}
click("startCamera", startCamera);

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

function makeRecordingStream() {
  const canvas = $("karaokeCanvas");
  if (!canvas?.captureStream) {
    throw new Error("Canvas-Aufnahme wird von diesem Browser nicht unterstützt.");
  }
  if (!cameraStream) throw new Error("Bitte zuerst die Frontkamera starten.");

  const canvasStream = canvas.captureStream(30);
  const videoTracks = canvasStream.getVideoTracks();
  const audioTracks = cameraStream.getAudioTracks();

  if (!videoTracks.length || !audioTracks.length) {
    canvasStream.getTracks().forEach(track => track.stop());
    throw new Error("Video- oder Mikrofonspur fehlt.");
  }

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
    MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(type));

  recorder = new MediaRecorder(
    recordingStream,
    mimeType ? { mimeType, videoBitsPerSecond: 1800000 } : undefined
  );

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
      recordingStream.getTracks().forEach(track => track.stop());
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
  status("recordStatus", "Aufnahme läuft: Video, Liedtext und Mikrofon.");
}

async function startKaraokeRecording() {
  if (isStarting) return;
  isStarting = true;

  try {
    if (!cameraStream) {
      status("recordStatus", "Bitte zuerst Frontkamera starten.");
      return;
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
    startRecording();
    if (!startMusic()) {
      status("karaokeStatus", "Aufnahme läuft. Musik noch nicht gestartet.");
    }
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
