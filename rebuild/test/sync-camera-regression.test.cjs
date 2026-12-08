const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("rebuild/app.js", "utf8");
const html = fs.readFileSync("rebuild/index.html", "utf8");
const css = fs.readFileSync("rebuild/style.css", "utf8");

test("YouTube lyric clock updates on player state changes and during stage rendering", () => {
  assert.match(app, /onStateChange:\s*\(\)=>updateLyrics\(\)/);
  assert.match(app, /performance\.now\(\)-lastLyricsUiUpdate>=120/);
  assert.match(app, /getCurrentTime\(\)/);
  assert.match(app, /return lastYTTime/);
});

test("synced lyric search prefers timestamped results and ranks track matches", () => {
  assert.match(app, /data\.filter\(x=>x\.syncedLyrics\)/);
  assert.match(app, /x\.trackName/);
  assert.match(app, /x\.artistName/);
  assert.match(app, /getDuration\?\.\(\)/);
  assert.match(app, /parseLrc\(\$\("lyricsText"\)\.value\)/);
  assert.match(app, /time-t<=\.8/);
});

test("camera preview is drawn continuously without an RVFC freshness gate",()=>{
  assert.match(app,/lastCameraFrameAt=performance\.now\(\)/);
  assert.match(app,/x\.drawImage\(cam,0,0,cw,ch\)/);
  assert.doesNotMatch(app,/frameFresh=performance\.now\(\)-lastCameraFrameAt<2500/);
  assert.doesNotMatch(app,/cam\.requestVideoFrameCallback/);
  assert.match(app,/cameraWatchdog=setInterval/);
  assert.match(app,/canvas\.captureStream\(30\)/);
  assert.doesNotMatch(app,/visualTrack\.requestFrame\(\)/);
});

test("microphone noise reduction is enabled without echo cancellation that could suppress YouTube music", () => {
  assert.match(app, /audio:\{echoCancellation:false,noiseSuppression:true,autoGainControl:true\}/);
  assert.match(html, /id="searchLyrics"/);
  assert.match(html, /id="lyricsText"/);
  assert.match(html, /id="stageRecord"/);
});

test("iPhone capture uses historical continuous 30fps rendering and preserves 0.8s lyric lead", () => {
  assert.match(app, /canvas\.captureStream\(30\)/);
  assert.doesNotMatch(app, /activeCanvasTrack\.requestFrame\(\)/);
  assert.match(app, /videoBitsPerSecond:1100000/);
  assert.match(app, /function lyricClock\(\)\{return Math\.max\(0,currentMusicTime\(\)-lyricsSyncOffset\)\}/);
  assert.match(app, /time-t<=\.8/);
  assert.match(html, /id="lyricsSync"/);
  assert.match(html, /id="lyricsSyncValue"/);
});


test("canvas compositor runs at 30 visual updates per second to match historical capture", () => {
  assert.match(app, /lastCanvasDrawAt=0/);
  assert.ok(app.includes("frameNow-lastCanvasDrawAt<1000/30"));
  assert.match(app, /canvas\.captureStream\(30\)/);
  assert.doesNotMatch(app, /activeCanvasTrack\.requestFrame\(\)/);
});

test("artist or title input automatically searches and loads synchronized lyrics without requiring the manual search button",()=>{
  assert.match(app,/function searchLyricsForQuery\(\)/);
  assert.match(app,/scheduleAutomaticLyricsSearch/);
  assert.match(app,/songQuery.*addEventListener\("input"/);
  assert.match(app,/lyricsQuery.*addEventListener\("input"/);
  assert.match(app,/lastAutoLyricsQuery=current;searchLyricsForQuery\(\)/);
  assert.match(app,/data\.filter\(x=>x\.syncedLyrics\)/);
});

test("plain lyrics never collapse to the final line; fallback rows receive estimated timestamps",()=>{
  assert.match(app,/Number\.isFinite\(lyricRows\[i\]\.time\)/);
  assert.match(app,/duration>0\?duration\/plain\.length:4/);
  assert.match(app,/estimated:true/);
  assert.match(app,/scorrimento temporizzato stimato/);
});


test("artist-only automatic lyric search presents matching tracks instead of loading an arbitrary song",()=>{
  assert.match(app,/function normalizeLyricsQuery/);
  assert.match(app,/artistMatches=data\.filter/);
  assert.match(app,/const artistOnly=artistMatches\.length>0&&titleMatches\.length===0/);
  assert.match(app,/showArtistTrackChoices\(unique,q\)/);
  assert.match(app,/loadLyricsEntry\(item\)/);
  assert.match(html,/id="lyricsResults"/);
});

test("YouTube player title automatically triggers lyric lookup without manual copy and paste",()=>{
  assert.match(app,/onReady:\(\)=>\{say\("musicStatus"/);
  assert.match(app,/getVideoData\?\.\(\)\?\.title/);
  assert.match(app,/searchLyricsForQuery\(\)\}updateLyrics\(\)/);
});


test("iPhone recorder relies on continuous 30fps canvas capture, not manual frame requests",()=>{
  assert.match(app,/canvas\.captureStream\(30\)/);
  assert.doesNotMatch(app,/canvas\.captureStream\(0\)/);
  assert.doesNotMatch(app,/visualTrack\.requestFrame\(\)/);
  assert.doesNotMatch(app,/activeCanvasTrack\.requestFrame\(\)/);
  assert.match(app,/Acquisizione continua canvas attiva/);
});

test("recording exposes camera, canvas and capture counters to diagnose a frozen face",()=>{
  assert.match(app,/cameraFramesReceived\+\+/);
  assert.match(app,/canvasFramesDrawn\+\+/);
  assert.match(app,/camera \+.*frame · canvas \+.*frame canvas attivi \+.*traccia/);
  assert.match(app,/cam\.videoWidth/);
  assert.match(app,/cam\.readyState/);
});

test("camera frame drawing never depends on requestVideoFrameCallback freshness timeout",()=>{
  assert.match(app,/x\.drawImage\(cam,0,0,cw,ch\)/);
  assert.doesNotMatch(app,/frameFresh=performance\.now\(\)-lastCameraFrameAt<2500/);
  assert.doesNotMatch(app,/cam\.requestVideoFrameCallback/);
});


test("LRC ignores timestamp-only blank rows and starts with the proven +8s user calibration",()=>{
  assert.match(app,/lyricsSyncOffset=8/);
  assert.match(app,/if\(!txt\)continue/);
  assert.match(html,/id="lyricsSync" type="range" min="-8" max="8" step="0.1" value="8"/);
  assert.match(html,/id="lyricsSyncValue">\+8\.0 s/);
});


test("iPhone recorder uses native continuous canvas capture instead of manual zero-fps frame requests",()=>{
 assert.match(app,/canvas\.captureStream\(30\)/);
 assert.doesNotMatch(app,/canvas\.captureStream\(0\)/);
 assert.doesNotMatch(app,/activeCanvasTrack\.requestFrame\(\)/);
 assert.match(app,/Acquisizione continua canvas attiva/);
});


test("iPhone camera source stays composited and decodable while the stage canvas is recorded",()=>{
  assert.match(css,/\.stage video\{z-index:1;opacity:\.02;pointer-events:none;transform:scaleX\(-1\)\}/);
  assert.doesNotMatch(css,/\.stage video\{z-index:-1;opacity:0;/);
  assert.match(html,/app\.js\?v=20261208-visible-source1/);
});
